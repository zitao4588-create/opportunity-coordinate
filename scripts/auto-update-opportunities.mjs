import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const siteRoot = path.resolve(scriptDir, '..');
const publicRoot = path.join(siteRoot, 'public/data');
const appDataRoot = path.join(siteRoot, 'app/data');
const reportRoot = path.join(siteRoot, 'reports/weekly-review');

const CONCURRENCY = 12;
const MAX_BODY_BYTES = 262144;
const PRIMARY_TIMEOUT_MS = 12000;
const RETRY_TIMEOUT_MS = 15000;
const MAX_READ_ERROR_RATIO = 0.35;
const MAX_NEWLY_DEAD_FOR_AUTO = 10;

const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const WAF_PATTERNS = [
  /just a moment/i,
  /attention required!\s*\|\s*cloudflare/i,
  /verify you are human/i,
  /cf-challenge/i,
  /datadome/i,
  /enable javascript and cookies to continue/i,
  /bot verification/i,
  /checking your browser before accessing/i,
  /access denied\s*\|\s*cloudflare/i,
  /^client challenge$/i,
  /vercel security checkpoint/i,
  /it needs a human touch/i,
  /just a quick check/i,
  /access to this page has been denied/i,
];

const PARKED_PATTERNS = [
  /domain is for sale/i,
  /buy this domain/i,
  /this domain has expired/i,
  /\bsedo\b/i,
  /\bdan\.com\b/i,
  /\bafternic\b/i,
  /domain parking/i,
  /is parked free/i,
  /squarespace\s*-\s*website expired/i,
  /deployment paused/i,
];

const SHUTDOWN_PATTERNS = [
  /has been discontinued/i,
  /shutting down/i,
  /is shutting down/i,
  /permanently closed/i,
  /no longer operating/i,
  /已停止服务/,
  /已停服/,
  /页面不存在/,
  /404\s*not\s*found/i,
  /404:\s*not_found/i,
];

function readJson(fullPath) {
  return JSON.parse(fs.readFileSync(fullPath, 'utf8'));
}

function readOptionalJson(fullPath, fallback) {
  if (!fs.existsSync(fullPath)) return fallback;
  return JSON.parse(fs.readFileSync(fullPath, 'utf8'));
}

function decodeHtmlEntities(text) {
  return text
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTitle(html) {
  const match = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  return match ? decodeHtmlEntities(match[1]).slice(0, 180) : '';
}

function extractSnippet(html) {
  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');
  return decodeHtmlEntities(stripped).slice(0, 400);
}

async function readBodyCapped(response, maxBytes) {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (total < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = Buffer.from(value);
      const remaining = maxBytes - total;
      if (chunk.length > remaining) {
        chunks.push(chunk.subarray(0, remaining));
        total += remaining;
        await reader.cancel();
        break;
      }
      chunks.push(chunk);
      total += chunk.length;
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks).toString('utf8');
}

function formatError(err) {
  if (!err) return null;
  const cause = err.cause ? ` (${err.cause.code || err.cause.message || err.cause})` : '';
  return `${err.name || 'Error'}: ${err.message || String(err)}${cause}`;
}

function isDeadErrorText(errText) {
  if (!errText) return false;
  return /(ENOTFOUND|EAI_AGAIN|ERR_NAME_NOT_RESOLVED|CERT_HAS_EXPIRED|ERR_TLS_CERT_ALTNAME_INVALID|UNABLE_TO_VERIFY_LEAF_SIGNATURE|ERR_SSL_)/i.test(
    errText,
  );
}

export function classifyResponse({ http_status: status, title = '', snippet = '', errText = null }) {
  if (errText) {
    return isDeadErrorText(errText) ? 'dead_or_closed' : 'read_error';
  }
  if (status === 401 || status === 403 || status === 429) {
    return 'access_restricted';
  }
  if (status === 404 || status === 410) {
    return 'dead_or_closed';
  }
  if (status === 402 && /deployment paused/i.test(`${title}\n${snippet}`)) {
    return 'dead_or_closed';
  }
  if (status === 400 && title === 'Error') {
    return 'access_restricted';
  }
  if (status >= 500 || status < 200) {
    return 'read_error';
  }
  const combined = `${title}\n${snippet}`;
  if (WAF_PATTERNS.some((re) => re.test(title) || re.test(snippet))) {
    return 'access_restricted';
  }
  if (PARKED_PATTERNS.some((re) => re.test(combined)) || SHUTDOWN_PATTERNS.some((re) => re.test(combined))) {
    return 'dead_or_closed';
  }
  if (!combined.trim()) {
    return 'read_error';
  }
  return 'verified_online';
}

function getIsoWeekBucket(dateText) {
  const dt = new Date(`${dateText}T00:00:00+08:00`);
  const utcDate = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate()));
  const day = utcDate.getUTCDay() || 7;
  utcDate.setUTCDate(utcDate.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(utcDate.getUTCFullYear(), 0, 1));
  const isoWeek = Math.ceil((((utcDate.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return isoWeek % 4;
}

function stableBucket(id) {
  const digest = crypto.createHash('sha256').update(String(id)).digest();
  return digest.readUInt32BE(0) % 4;
}

export function selectTierItems({
  tier,
  dateText,
  agentRadar,
  humanCn,
  humanGlobal,
  watchlist,
  coreHumanGlobalIds = new Set(),
  featuredIds = new Set(),
}) {
  if (!['fast', 'weekly', 'monthly'].includes(tier)) {
    throw new Error(`Invalid --tier: ${tier}. Must be fast, weekly, or monthly.`);
  }

  const byId = new Map();
  const add = (item, collection) => {
    if (!item?.id || !item?.url || byId.has(item.id)) return;
    byId.set(item.id, {
      ...item,
      _collection: collection,
      _isS1: Boolean(item.is_agent_radar && item.lifecycle_stage === 'S1' && item.money_direction === 'income'),
    });
  };

  if (tier === 'fast') {
    for (const item of agentRadar) {
      if (['S1', 'S2', 'S3', 'pending_review'].includes(item.lifecycle_stage)) {
        add(item, 'agent');
      }
    }
    return [...byId.values()];
  }

  if (tier === 'weekly') {
    for (const item of agentRadar) {
      if (['S1', 'S2', 'S3', 'pending_review'].includes(item.lifecycle_stage)) {
        add(item, 'agent');
      }
    }
    for (const item of humanCn) {
      add(item, 'human-cn');
    }
    const bucket = getIsoWeekBucket(dateText);
    for (const item of humanGlobal) {
      if (coreHumanGlobalIds.has(item.id) || featuredIds.has(item.id) || stableBucket(item.id) === bucket) {
        add(item, 'human-global');
      }
    }
    return [...byId.values()];
  }

  for (const item of agentRadar) add(item, 'agent');
  for (const item of humanCn) add(item, 'human-cn');
  for (const item of humanGlobal) add(item, 'human-global');
  for (const item of watchlist) add(item, 'watchlist');
  return [...byId.values()];
}

export function evaluateAutoUpdateDecision({
  results,
  existingOverrides = {},
  manualOverrideIds = new Set(),
}) {
  const total = results.length;
  const counts = {
    total,
    verified_online: 0,
    dead_or_closed: 0,
    access_restricted: 0,
    read_error: 0,
  };
  const s1Issues = [];
  const deadItems = [];
  const newlyDeadItems = [];
  const recoveredItems = [];

  for (const r of results) {
    counts[r.classification] = (counts[r.classification] ?? 0) + 1;
    if (r.is_s1 && r.classification !== 'verified_online') {
      s1Issues.push({
        id: r.id,
        name: r.name,
        url: r.url,
        classification: r.classification,
        http_status: r.http_status,
        error: r.error,
      });
    }
    if (r.classification === 'dead_or_closed') {
      deadItems.push(r);
      const prev = existingOverrides[r.id];
      const alreadyClosed = r.old_status === 'closed' || prev?.status === 'closed';
      if (!alreadyClosed && !manualOverrideIds.has(r.id)) {
        newlyDeadItems.push(r);
      }
    } else if (r.classification === 'verified_online') {
      const prev = existingOverrides[r.id];
      const wasReachabilityClosed =
        prev?.status === 'closed' || (r.old_status === 'closed' && r.old_reachable === 'no');
      if (wasReachabilityClosed && r.collection !== 'watchlist' && !manualOverrideIds.has(r.id)) {
        recoveredItems.push(r);
      }
    }
  }

  const readErrorRatio = total > 0 ? counts.read_error / total : 1;
  const abortReasons = [];
  if (total === 0) abortReasons.push('巡检队列为空');
  if (total > 0 && counts.verified_online === 0) abortReasons.push(`全部 ${total} 条均未在线可读（verified_online=0）`);
  if (total > 0 && readErrorRatio > MAX_READ_ERROR_RATIO) {
    abortReasons.push(`网络读取异常占比 ${(readErrorRatio * 100).toFixed(1)}% 超过阈值 ${(MAX_READ_ERROR_RATIO * 100).toFixed(0)}%`);
  }

  const abort = abortReasons.length > 0;
  const prReasons = [];
  if (s1Issues.length > 0) {
    prReasons.push(`${s1Issues.length} 个 Top S1 渠道未能确认在线（${s1Issues.map((x) => x.id).join(', ')}）`);
  }
  if (newlyDeadItems.length > MAX_NEWLY_DEAD_FOR_AUTO) {
    prReasons.push(`单次新发现失效/停服渠道 ${newlyDeadItems.length} 条（超过自动合入阈值 ${MAX_NEWLY_DEAD_FOR_AUTO}）`);
  }
  if (recoveredItems.length > 0) {
    prReasons.push(`${recoveredItems.length} 个原标记已关闭渠道重新返回在线，需人工确认是否恢复（${recoveredItems.map((x) => x.id).join(', ')}）`);
  }

  return {
    abort,
    abort_reasons: abortReasons,
    needs_pr_review: !abort && prReasons.length > 0,
    pr_reasons: prReasons,
    counts,
    read_error_ratio: Number(readErrorRatio.toFixed(4)),
    s1_issues: s1Issues,
    dead_items: deadItems,
    newly_dead_items: newlyDeadItems,
    recovered_items: recoveredItems,
  };
}

async function fetchOnce(url, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
        'User-Agent': USER_AGENT,
      },
    });
    const body = await readBodyCapped(res, MAX_BODY_BYTES);
    return {
      http_status: res.status,
      final_url: res.url,
      title: extractTitle(body),
      snippet: extractSnippet(body),
      errText: null,
    };
  } catch (err) {
    return {
      http_status: null,
      final_url: null,
      title: '',
      snippet: '',
      errText: formatError(err),
    };
  } finally {
    clearTimeout(timer);
  }
}

async function auditItem(item) {
  let attempt = await fetchOnce(item.url, PRIMARY_TIMEOUT_MS);
  let classification = classifyResponse(attempt);
  if (classification === 'read_error') {
    attempt = await fetchOnce(item.url, RETRY_TIMEOUT_MS);
    classification = classifyResponse(attempt);
  }

  return {
    id: item.id,
    name: item.name,
    url: item.url,
    category: item.category,
    collection: item._collection,
    is_s1: item._isS1,
    old_status: item.status ?? item.observation_status ?? null,
    old_reachable: item.reachable ?? null,
    old_last_checked: item.last_checked ?? null,
    http_status: attempt.http_status,
    final_url: attempt.final_url,
    title: attempt.title,
    error: attempt.errText,
    classification,
  };
}

async function mapConcurrent(items, concurrency, mapper) {
  const results = new Array(items.length);
  let idx = 0;
  async function worker() {
    while (idx < items.length) {
      const current = idx;
      idx += 1;
      results[current] = await mapper(items[current]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return results;
}

function buildDeadNote(dateText, result) {
  if (result.error) {
    return `${dateText} 自动巡检：连接失败（${result.error.slice(0, 120)}），当前无法正常打开。`;
  }
  if (result.http_status === 410) {
    return `${dateText} 自动巡检：官网返回 HTTP 410 Gone，页面已永久下线。`;
  }
  if (result.http_status === 404) {
    return `${dateText} 自动巡检：官网入口返回 HTTP 404，页面不存在或已下线。`;
  }
  if (result.http_status === 402) {
    return `${dateText} 自动巡检：官网返回 HTTP 402（${result.title || '托管已暂停服务'}）。`;
  }
  return `${dateText} 自动巡检：页面出现停服/过期特征（${result.title || result.http_status || 'unknown'}）。`;
}

function applyOverrides({ results, decision, dateText, existingPayload, manualOverrideIds, agentOverrideIds }) {
  const existing = { ...(existingPayload?.overrides ?? {}) };
  const updated = { ...existing };
  let updatedOnlineCount = 0;
  let updatedDeadCount = 0;

  for (const r of results) {
    if (manualOverrideIds.has(r.id)) continue;
    if (r.is_s1 && decision.needs_pr_review) continue;
    const prev = existing[r.id] ? { ...existing[r.id] } : {};

    if (r.classification === 'verified_online') {
      const wasReachabilityClosed =
        prev.status === 'closed' || (r.old_status === 'closed' && r.old_reachable === 'no');
      if (wasReachabilityClosed) {
        // Require manual review before reviving a reachability-closed entry.
        continue;
      }
      if (prev.last_checked !== dateText) updatedOnlineCount += 1;
      updated[r.id] = {
        ...prev,
        last_checked: dateText,
      };
      continue;
    }

    if (r.classification === 'dead_or_closed' && !r.is_s1 && !agentOverrideIds.has(r.id)) {
      if (r.collection === 'watchlist') {
        updated[r.id] = {
          ...prev,
          last_checked: dateText,
          notes: buildDeadNote(dateText, r),
        };
      } else {
        updated[r.id] = {
          ...prev,
          reachable: 'no',
          status: 'closed',
          recommendation: 'avoid',
          last_checked: dateText,
          notes: buildDeadNote(dateText, r),
        };
      }
      updatedDeadCount += 1;
    }
  }

  return {
    payload: {
      schema_version: '1.0',
      reference_date: dateText,
      description: 'Automated live-check reachability and shutdown overrides (WAF 403/429 and timeouts omitted honestly).',
      overrides: Object.fromEntries(Object.entries(updated).sort(([a], [b]) => a.localeCompare(b, 'en'))),
    },
    updatedOnlineCount,
    updatedDeadCount,
  };
}

function renderMarkdownSummary({ tier, dateText, applyMode, decision, appliedStats }) {
  const c = decision.counts;
  const lines = [
    `## 机会坐标自动巡检摘要（${dateText} · \`${tier}\`）`,
    '',
    `- **执行模式**：${applyMode ? '应用更新 (`--apply`)' : '只读预演 (`dry-run`)'}`,
    `- **扫描总计**：\`${c.total}\` 条（在线 \`${c.verified_online}\` / 失效或停服 \`${c.dead_or_closed}\` / 反爬受限 \`${c.access_restricted}\` / 超时异常 \`${c.read_error}\`）`,
    `- **安全门状态**：${decision.abort ? `🛑 阻断（${decision.abort_reasons.join('；')}）` : decision.needs_pr_review ? `⚠️ 需人工审批 PR（${decision.pr_reasons.join('；')}）` : '✅ 通过（允许自动更新并发布）'}`,
  ];

  if (applyMode && !decision.abort) {
    lines.push(`- **覆盖层变更**：刷新在线日期 \`${appliedStats.updatedOnlineCount}\` 条，新增/更新失效标注 \`${appliedStats.updatedDeadCount}\` 条`);
  }
  if (decision.s1_issues.length > 0) {
    lines.push('', '### ⚠️ Top S1 渠道异常（需人工复核）');
    for (const s1 of decision.s1_issues) {
      lines.push(`- \`${s1.id}\` ${s1.name} — \`${s1.classification}\`（HTTP ${s1.http_status ?? 'err'} ${s1.error ?? ''}）`);
    }
  }
  if (decision.newly_dead_items.length > 0) {
    lines.push('', '### 🔴 本轮新检出失效/停服渠道');
    for (const item of decision.newly_dead_items.slice(0, 30)) {
      lines.push(`- \`${item.id}\` ${item.name}（${item.collection}）— HTTP ${item.http_status ?? 'err'} ${item.error ?? item.title ?? ''}`);
    }
  }
  if (decision.recovered_items.length > 0) {
    lines.push('', '### 🟡 原关闭渠道重新响应（需人工确认恢复）');
    for (const item of decision.recovered_items) {
      lines.push(`- \`${item.id}\` ${item.name} — HTTP ${item.http_status} ${item.title}`);
    }
  }
  return `${lines.join('\n')}\n`;
}

async function main() {
  const tierArg = process.argv.find((a) => a.startsWith('--tier='));
  const dateArg = process.argv.find((a) => a.startsWith('--date='));
  const applyMode = process.argv.includes('--apply');

  const tier = tierArg ? tierArg.split('=')[1] : 'fast';
  const dateText = dateArg
    ? dateArg.split('=')[1]
    : new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date());

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateText)) {
    throw new Error(`Invalid --date: ${dateText}`);
  }

  const coreHumanGlobalIds = new Set(readJson(path.join(appDataRoot, 'human-global.json')).map((x) => x.id));
  const featuredIds = new Set(readJson(path.join(appDataRoot, 'audit-featured.json')).map((x) => x.id));
  const agentRadar = readJson(path.join(publicRoot, 'agent-radar.json'));
  const humanCn = readJson(path.join(publicRoot, 'library/human-cn.json'));
  const humanGlobal = readJson(path.join(publicRoot, 'library/human-global.json'));
  const watchlist = [
    ...readJson(path.join(publicRoot, 'watchlist/human-cn.json')),
    ...readJson(path.join(publicRoot, 'watchlist/human-global.json')),
  ];

  const existingLivePayload = readOptionalJson(path.join(appDataRoot, 'live-check-overrides.json'), {
    schema_version: '1.0',
    overrides: {},
  });
  const manualOverridesPayload = readOptionalJson(path.join(appDataRoot, 'manual-overrides.json'), { overrides: {} });
  const agentOverridesPayload = readOptionalJson(path.join(appDataRoot, 'agent-lifecycle-overrides.json'), { overrides: {} });

  const manualOverrideIds = new Set(Object.keys(manualOverridesPayload.overrides ?? {}));
  const agentOverrideIds = new Set(Object.keys(agentOverridesPayload.overrides ?? {}));

  const targets = selectTierItems({
    tier,
    dateText,
    agentRadar,
    humanCn,
    humanGlobal,
    watchlist,
    coreHumanGlobalIds,
    featuredIds,
  });

  const results = await mapConcurrent(targets, CONCURRENCY, auditItem);
  const decision = evaluateAutoUpdateDecision({
    results,
    existingOverrides: existingLivePayload.overrides ?? {},
    manualOverrideIds,
  });

  let appliedStats = { updatedOnlineCount: 0, updatedDeadCount: 0 };
  if (applyMode && !decision.abort) {
    const applied = applyOverrides({
      results,
      decision,
      dateText,
      existingPayload: existingLivePayload,
      manualOverrideIds,
      agentOverrideIds,
    });
    appliedStats = {
      updatedOnlineCount: applied.updatedOnlineCount,
      updatedDeadCount: applied.updatedDeadCount,
    };
    fs.writeFileSync(
      path.join(appDataRoot, 'live-check-overrides.json'),
      `${JSON.stringify(applied.payload, null, 2)}\n`,
    );
  }

  const summary = {
    schema_version: '1.0',
    audited_at: new Date().toISOString(),
    date: dateText,
    tier,
    apply_mode: applyMode,
    abort: decision.abort,
    abort_reasons: decision.abort_reasons,
    needs_pr_review: decision.needs_pr_review,
    pr_reasons: decision.pr_reasons,
    counts: decision.counts,
    read_error_ratio: decision.read_error_ratio,
    applied: appliedStats,
    s1_issues: decision.s1_issues,
    newly_dead_items: decision.newly_dead_items.map((x) => ({
      id: x.id,
      name: x.name,
      collection: x.collection,
      http_status: x.http_status,
      error: x.error,
      title: x.title,
    })),
    recovered_items: decision.recovered_items.map((x) => ({
      id: x.id,
      name: x.name,
      http_status: x.http_status,
      title: x.title,
    })),
  };

  const md = renderMarkdownSummary({ tier, dateText, applyMode, decision, appliedStats });
  fs.mkdirSync(reportRoot, { recursive: true });
  fs.writeFileSync(path.join(reportRoot, 'latest-auto-summary.json'), `${JSON.stringify(summary, null, 2)}\n`);
  fs.writeFileSync(path.join(reportRoot, 'latest-auto-summary.md'), md);

  console.log(JSON.stringify(summary, null, 2));
  if (decision.abort) {
    process.exit(2);
  }
}

const isEntry = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntry) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

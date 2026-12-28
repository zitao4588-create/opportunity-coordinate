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
const MAX_NETWORK_BUDGET_MS = 12 * 60 * 1000;
const MAX_READ_ERROR_RATIO = 0.35;
const MAX_UNREADABLE_RATIO_FOR_AUTO = 0.6;
const MAX_UNREADABLE_RATIO_ABORT = 0.85;
const MAX_NEWLY_DEAD_FOR_AUTO = 0;
const POLICY_FRESHNESS_MAX_DAYS = 30;
const POLICY_EXPIRY_WARNING_WINDOW_DAYS = 7;

const MULTI_PART_PUBLIC_SUFFIXES = new Set([
  'com.cn', 'org.cn', 'net.cn', 'gov.cn', 'edu.cn',
  'co.uk', 'org.uk', 'gov.uk', 'ac.uk',
  'co.jp', 'or.jp', 'ne.jp',
  'com.au', 'org.au', 'com.hk', 'com.tw', 'com.sg',
]);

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
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(?:script|style|noscript|!--)[\s\S]*$/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/<[^>]*$/g, ' ');
  return decodeHtmlEntities(stripped).slice(0, 400);
}

export function hashNormalizedContent(html) {
  if (typeof html !== 'string' || !html.trim()) return null;
  const stripped = decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(?:script|style|noscript|!--)[\s\S]*$/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/<[^>]*$/g, ' '),
  ).slice(0, 65536);
  if (!stripped) return null;
  return crypto.createHash('sha256').update(stripped).digest('hex').slice(0, 16);
}

export function extractRegistrableDomain(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
  try {
    const hostname = new URL(rawUrl).hostname.toLowerCase().replace(/\.$/, '');
    if (!hostname) return null;
    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname) || hostname.includes(':')) return hostname;
    const parts = hostname.split('.').filter(Boolean);
    if (parts.length <= 2) return hostname;
    const lastTwo = parts.slice(-2).join('.');
    if (MULTI_PART_PUBLIC_SUFFIXES.has(lastTwo) && parts.length >= 3) {
      return parts.slice(-3).join('.');
    }
    return lastTwo;
  } catch {
    return null;
  }
}

function diffIsoDays(dateText, olderDateText) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateText ?? '')) || !/^\d{4}-\d{2}-\d{2}$/.test(String(olderDateText ?? ''))) {
    return null;
  }
  const current = new Date(`${dateText}T00:00:00+08:00`);
  const older = new Date(`${olderDateText}T00:00:00+08:00`);
  return Math.floor((current.getTime() - older.getTime()) / 86400000);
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
  // Treat transient DNS lookup timeouts (EAI_AGAIN) as retryable read_error rather than dead_or_closed.
  return /(ENOTFOUND|ERR_NAME_NOT_RESOLVED|CERT_HAS_EXPIRED|ERR_TLS_CERT_ALTNAME_INVALID|UNABLE_TO_VERIFY_LEAF_SIGNATURE|ERR_SSL_)/i.test(
    errText,
  );
}

export function classifyResponse({ http_status: status, title = '', snippet = '', errText = null }) {
  if (errText) {
    return isDeadErrorText(errText) ? 'dead_or_closed' : 'read_error';
  }
  if (status === 401 || status === 403 || status === 429 || status === 451) {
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
  if (status >= 400 || status < 200) {
    return 'read_error';
  }
  const combined = `${title}\n${snippet}`;
  if (WAF_PATTERNS.some((re) => re.test(title) || re.test(snippet))) {
    return 'access_restricted';
  }
  if (/停服公告|将于.{0,60}停止(?:运营|服务)|will (?:shut down|discontinue)/is.test(combined)) {
    return 'sunset_notice';
  }
  if (PARKED_PATTERNS.some((re) => re.test(combined)) || SHUTDOWN_PATTERNS.some((re) => re.test(combined))) {
    return 'dead_or_closed';
  }
  if (!combined.trim()) {
    return 'read_error';
  }
  return 'verified_online';
}

export function selectTierItems({
  tier,
  agentRadar,
  humanCn,
  humanGlobal,
  watchlist = [],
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

  // The complete screened set is small enough to review every week.
  for (const item of agentRadar) add(item, 'agent');
  for (const item of humanCn) add(item, 'human-cn');
  for (const item of humanGlobal) add(item, 'human-global');
  if (tier === 'monthly') for (const item of watchlist) add(item, 'watchlist');
  return [...byId.values()];
}

function hasManualClosedLock(id, manualOverrides, manualOverrideIds) {
  if (manualOverrides && Object.hasOwn(manualOverrides, id)) {
    const patch = manualOverrides[id] ?? {};
    return patch.status === 'closed' || patch.reachable === 'no' || patch.lifecycle_stage === 'S5';
  }
  if (!manualOverrides && manualOverrideIds instanceof Set) {
    return manualOverrideIds.has(id);
  }
  return false;
}

function isApprovedRedirect(id, targetDomain, prev, manualOverrides) {
  if (!targetDomain) return false;
  if (prev?.redirected_domain === targetDomain) return true;
  if (manualOverrides?.[id]?.approved_redirect_domain === targetDomain) return true;
  return false;
}

function getPolicyStateKey(r) {
  if (!r.policy_url) return null;
  if (r.policy_redirected_domain) return `redirected:${r.policy_redirected_domain}`;
  return r.policy_classification ?? null;
}

export function evaluateAutoUpdateDecision({
  results,
  existingOverrides = {},
  manualOverrideIds = new Set(),
  manualOverrides = null,
  dateText = null,
  budgetExceeded = false,
}) {
  const total = results.length;
  const counts = {
    total,
    verified_online: 0,
    dead_or_closed: 0,
    sunset_notice: 0,
    access_restricted: 0,
    read_error: 0,
  };
  const s1Issues = [];
  const deadItems = [];
  const newlyDeadItems = [];
  const newSunsetNotices = [];
  const screenedIssues = [];
  const recoveredItems = [];
  const redirectedItems = [];
  const policyChangedItems = [];
  const policyIssueItems = [];
  const expiringPolicyItems = [];
  let policyTotal = 0;
  let policyUnreadable = 0;

  for (const r of results) {
    counts[r.classification] = (counts[r.classification] ?? 0) + 1;
    const prev = existingOverrides[r.id];
    const manualClosedLocked = hasManualClosedLock(r.id, manualOverrides, manualOverrideIds);

    const unapprovedRedirect = Boolean(
      r.redirected_domain && !isApprovedRedirect(r.id, r.redirected_domain, prev, manualOverrides),
    );
    if (r.screened_at && (r.classification !== 'verified_online' || unapprovedRedirect ||
        r.policy_redirected_domain || (r.policy_url && r.policy_classification !== 'verified_online') ||
        (prev?.review_hold?.day >= r.screened_at && prev.review_hold.url === r.url && prev.review_hold.policy_url === r.policy_url))) {
      screenedIssues.push(r.id);
    }
    if (r.is_s1 && (r.classification !== 'verified_online' || unapprovedRedirect)) {
      s1Issues.push({
        id: r.id,
        name: r.name,
        url: r.url,
        classification: unapprovedRedirect ? 'redirected' : r.classification,
        http_status: r.http_status,
        error: r.error,
      });
    }
    if (r.classification === 'sunset_notice') {
      if (prev?.access_result !== 'sunset_notice' && !manualClosedLocked) {
        newSunsetNotices.push(r);
      }
    } else if (r.classification === 'dead_or_closed') {
      deadItems.push(r);
      const alreadyDead =
        r.old_status === 'closed'
        || prev?.status === 'closed'
        || prev?.access_result === 'dead_or_closed'
        || prev?.access_result === 'sunset_notice';
      if (!alreadyDead && !manualClosedLocked) {
        newlyDeadItems.push(r);
      }
    } else if (r.classification === 'verified_online') {
      const hasModernAccessResult = typeof prev?.access_result === 'string' && prev.access_result.length > 0;
      const wasReachabilityClosed = hasModernAccessResult
        ? (prev.access_result === 'dead_or_closed' || prev.access_result === 'sunset_notice')
        : (prev?.status === 'closed' || (r.old_status === 'closed' && r.old_reachable === 'no'));
      if (wasReachabilityClosed && r.collection !== 'watchlist' && !manualClosedLocked) {
        recoveredItems.push(r);
      }
      if (
        r.redirected_domain
        && r.collection !== 'watchlist'
        && !manualClosedLocked
        && !isApprovedRedirect(r.id, r.redirected_domain, prev, manualOverrides)
      ) {
        redirectedItems.push({
          id: r.id,
          name: r.name,
          from_domain: r.expected_domain,
          to_domain: r.redirected_domain,
          final_url: r.final_url,
        });
      }
    }

    if (r.policy_url) {
      policyTotal += 1;
      const policyStateKey = getPolicyStateKey(r);
      const sameUrlAlreadyDead =
        r.policy_url === r.url
        && (prev?.access_result === 'dead_or_closed' || prev?.access_result === 'sunset_notice' || r.old_status === 'closed');
      if (r.policy_classification === 'access_restricted' || r.policy_classification === 'read_error') {
        policyUnreadable += 1;
        if (r.is_s1 && prev?.policy_access_result !== r.policy_classification) {
          policyIssueItems.push({
            id: r.id,
            name: r.name,
            policy_url: r.policy_url,
            classification: r.policy_classification,
            redirected_domain: null,
          });
        }
      } else if (
        r.policy_classification === 'dead_or_closed'
        || r.policy_classification === 'sunset_notice'
        || r.policy_redirected_domain
      ) {
        const alreadyRecordedPolicyIssue = prev?.policy_access_result === policyStateKey || sameUrlAlreadyDead;
        if (!alreadyRecordedPolicyIssue && !manualClosedLocked) {
          policyIssueItems.push({
            id: r.id,
            name: r.name,
            policy_url: r.policy_url,
            classification: r.policy_classification,
            redirected_domain: r.policy_redirected_domain ?? null,
          });
        }
      } else if (
        r.policy_classification === 'verified_online'
        && prev?.policy_content_hash
        && r.policy_content_hash
        && prev.policy_content_hash !== r.policy_content_hash
      ) {
        policyChangedItems.push({
          id: r.id,
          name: r.name,
          policy_url: r.policy_url,
          previous_hash: prev.policy_content_hash,
          current_hash: r.policy_content_hash,
        });
      }
    }

    if (dateText && r.is_s1 && r.policy_checked_at) {
      const ageDays = diffIsoDays(dateText, r.policy_checked_at);
      if (
        ageDays !== null
        && ageDays >= POLICY_FRESHNESS_MAX_DAYS - POLICY_EXPIRY_WARNING_WINDOW_DAYS
        && ageDays <= POLICY_FRESHNESS_MAX_DAYS
        && prev?.expiry_warned_for !== r.policy_checked_at
      ) {
        expiringPolicyItems.push({
          id: r.id,
          name: r.name,
          is_s1: true,
          policy_checked_at: r.policy_checked_at,
          age_days: ageDays,
          days_remaining: POLICY_FRESHNESS_MAX_DAYS - ageDays,
        });
      }
    }
  }

  const readErrorRatio = total > 0 ? counts.read_error / total : 1;
  const unreadableCount = counts.read_error + counts.access_restricted;
  const unreadableRatio = total > 0 ? unreadableCount / total : 1;
  const policyUnreadableRatio = policyTotal > 0 ? policyUnreadable / policyTotal : 0;
  const abortReasons = [];
  if (total === 0) abortReasons.push('巡检队列为空');
  if (budgetExceeded) abortReasons.push('网络巡检超出时间预算，为防止不完整快照已中止写入');
  if (total > 0 && counts.verified_online === 0) abortReasons.push(`全部 ${total} 条均未在线可读（verified_online=0）`);
  if (total > 0 && readErrorRatio > MAX_READ_ERROR_RATIO) {
    abortReasons.push(`网络读取异常占比 ${(readErrorRatio * 100).toFixed(1)}% 超过阈值 ${(MAX_READ_ERROR_RATIO * 100).toFixed(0)}%`);
  }
  if (total >= 5 && unreadableRatio > MAX_UNREADABLE_RATIO_ABORT) {
    abortReasons.push(`反爬受限与读取异常合计占比 ${(unreadableRatio * 100).toFixed(1)}% 超过阻断阈值 ${(MAX_UNREADABLE_RATIO_ABORT * 100).toFixed(0)}%（可读覆盖不足）`);
  }
  if (policyTotal >= 2 && policyUnreadable === policyTotal) {
    abortReasons.push(`全部 ${policyTotal} 个核心规则页均不可读（access_restricted/read_error），已阻断自动发布`);
  }

  const abort = abortReasons.length > 0;
  const prReasons = [];
  if (screenedIssues.length) prReasons.push('已收录项目的入口或规则须人工复核 ' + screenedIssues.join(', '));
  if (newSunsetNotices.length) prReasons.push('需核对停服公告 ' + newSunsetNotices.map((r) => r.id).join(', '));
  if (s1Issues.length > 0) {
    prReasons.push(`${s1Issues.length} 个 Top S1 渠道未能确认在线（${s1Issues.map((x) => x.id).join(', ')}）`);
  }
  if (newlyDeadItems.length > MAX_NEWLY_DEAD_FOR_AUTO) {
    prReasons.push(`单次新发现失效/停服渠道 ${newlyDeadItems.length} 条（超过自动合入阈值 ${MAX_NEWLY_DEAD_FOR_AUTO}）`);
  }
  if (recoveredItems.length > 0) {
    prReasons.push(`${recoveredItems.length} 个原关闭/失效渠道重新返回在线，需人工确认是否恢复（${recoveredItems.map((x) => x.id).join(', ')}）`);
  }
  if (redirectedItems.length > 0) {
    prReasons.push(`${redirectedItems.length} 个渠道发生跨主域跳转，需人工核对是否迁站或失效（${redirectedItems.map((x) => x.id).join(', ')}）`);
  }
  if (policyIssueItems.length > 0) {
    prReasons.push(`${policyIssueItems.length} 个核心规则页异常，需人工复核（${policyIssueItems.map((x) => x.id).join(', ')}）`);
  }
  if (policyChangedItems.length > 0) {
    prReasons.push(`${policyChangedItems.length} 个核心规则页正文发生变化，需人工核对条款（${policyChangedItems.map((x) => x.id).join(', ')}）`);
  }
  if (expiringPolicyItems.length > 0) {
    prReasons.push(`${expiringPolicyItems.length} 个在榜 S1 渠道将在 7 天内满 30 天，请人工复核续期（${expiringPolicyItems.map((x) => x.id).join(', ')}）`);
  }
  if (total > 0 && unreadableRatio > MAX_UNREADABLE_RATIO_FOR_AUTO && !abort) {
    prReasons.push(`反爬受限与读取异常合计占比 ${(unreadableRatio * 100).toFixed(1)}% 超过自动发布阈值 ${(MAX_UNREADABLE_RATIO_FOR_AUTO * 100).toFixed(0)}%，需人工审批`);
  }
  if (policyTotal > 0 && policyUnreadableRatio > MAX_UNREADABLE_RATIO_FOR_AUTO && !abort) {
    prReasons.push(`核心规则页不可读占比 ${(policyUnreadableRatio * 100).toFixed(1)}% 超过阈值 ${(MAX_UNREADABLE_RATIO_FOR_AUTO * 100).toFixed(0)}%，需人工审批`);
  }

  return {
    abort,
    abort_reasons: abortReasons,
    needs_pr_review: !abort && prReasons.length > 0,
    pr_reasons: prReasons,
    counts,
    read_error_ratio: Number(readErrorRatio.toFixed(4)),
    unreadable_ratio: Number(unreadableRatio.toFixed(4)),
    policy_total: policyTotal,
    policy_unreadable: policyUnreadable,
    policy_unreadable_ratio: Number(policyUnreadableRatio.toFixed(4)),
    s1_issues: s1Issues,
    dead_items: deadItems,
    newly_dead_items: newlyDeadItems,
    recovered_items: recoveredItems,
    redirected_items: redirectedItems,
    policy_issue_items: policyIssueItems,
    policy_changed_items: policyChangedItems,
    expiring_policy_items: expiringPolicyItems,
  };
}

export function evaluateReleaseDiffDecision({ beforeManifest, afterManifest, beforeTop10 = [], afterTop10 = [] }) {
  const reasons = [];
  const beforeTopCount = Array.isArray(beforeTop10) ? beforeTop10.length : Number(beforeManifest?.totals?.top10 ?? 0);
  const afterTopCount = Array.isArray(afterTop10) ? afterTop10.length : Number(afterManifest?.totals?.top10 ?? 0);
  const beforeS1 = Number(beforeManifest?.totals?.lifecycle?.S1 ?? beforeTopCount);
  const afterS1 = Number(afterManifest?.totals?.lifecycle?.S1 ?? afterTopCount);

  if (afterTopCount === 0 && beforeTopCount > 0) {
    reasons.push(`重建后规则精选（Top 10）数量由 ${beforeTopCount} 降至 0，禁止静默自动发布空榜`);
  } else if (afterTopCount < beforeTopCount) {
    reasons.push(`重建后规则精选数量由 ${beforeTopCount} 降至 ${afterTopCount}，需人工审批`);
  }
  if (afterS1 < beforeS1) {
    reasons.push(`重建后 S1 渠道数量由 ${beforeS1} 降至 ${afterS1}，需人工审批`);
  }
  return { forcePr: reasons.length > 0, reasons };
}

async function fetchOnce(url, timeoutMs, deadlineMs = Infinity) {
  const remainingMs = deadlineMs - Date.now();
  if (remainingMs <= 0) {
    return {
      http_status: null,
      final_url: null,
      title: '',
      snippet: '',
      content_hash: null,
      errText: 'BudgetError: network time budget exceeded',
    };
  }
  const effectiveTimeoutMs = Math.max(1, Math.min(timeoutMs, remainingMs));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), effectiveTimeoutMs);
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
      content_hash: hashNormalizedContent(body),
      errText: null,
    };
  } catch (err) {
    return {
      http_status: null,
      final_url: null,
      title: '',
      snippet: '',
      content_hash: null,
      errText: formatError(err),
    };
  } finally {
    clearTimeout(timer);
  }
}

async function auditItem(item, deadlineMs = Infinity) {
  let attempt = await fetchOnce(item.url, PRIMARY_TIMEOUT_MS, deadlineMs);
  let classification = classifyResponse(attempt);
  if (classification === 'read_error' && Date.now() < deadlineMs) {
    attempt = await fetchOnce(item.url, RETRY_TIMEOUT_MS, deadlineMs);
    classification = classifyResponse(attempt);
  }

  const expectedDomain = extractRegistrableDomain(item.url);
  const finalDomain = extractRegistrableDomain(attempt.final_url);
  const redirectedDomain =
    expectedDomain && finalDomain && expectedDomain !== finalDomain ? finalDomain : null;

  let policyClassification = null;
  let policyContentHash = null;
  let policyRedirectedDomain = null;
  if (item.policy_url && /^https?:\/\//i.test(item.policy_url)) {
    if (item.policy_url === item.url) {
      policyClassification = classification;
      policyContentHash = classification === 'verified_online' && !redirectedDomain ? attempt.content_hash : null;
      policyRedirectedDomain = redirectedDomain;
    } else {
      let policyAttempt = await fetchOnce(item.policy_url, PRIMARY_TIMEOUT_MS, deadlineMs);
      policyClassification = classifyResponse(policyAttempt);
      if (policyClassification === 'read_error' && Date.now() < deadlineMs) {
        policyAttempt = await fetchOnce(item.policy_url, RETRY_TIMEOUT_MS, deadlineMs);
        policyClassification = classifyResponse(policyAttempt);
      }
      const policyExpected = extractRegistrableDomain(item.policy_url);
      const policyFinal = extractRegistrableDomain(policyAttempt.final_url);
      if (policyExpected && policyFinal && policyExpected !== policyFinal) {
        policyRedirectedDomain = policyFinal;
      }
      if (policyClassification === 'verified_online' && !policyRedirectedDomain) {
        policyContentHash = policyAttempt.content_hash;
      }
    }
  }

  return {
    id: item.id,
    name: item.name,
    url: item.url,
    policy_url: item.policy_url ?? null,
    policy_checked_at: item.policy_checked_at ?? null,
    evidence_level: item.evidence_level ?? 0,
    category: item.category,
    collection: item._collection,
    is_s1: item._isS1,
    screened_at: item.field_review?.checked_at ?? null,
    old_status: item.status ?? item.observation_status ?? null,
    old_reachable: item.reachable ?? null,
    old_last_checked: item.last_checked ?? null,
    http_status: attempt.http_status,
    final_url: attempt.final_url,
    expected_domain: expectedDomain,
    redirected_domain: redirectedDomain,
    title: attempt.title,
    error: attempt.errText,
    classification,
    policy_classification: policyClassification,
    policy_content_hash: policyContentHash,
    policy_redirected_domain: policyRedirectedDomain,
  };
}

export async function mapConcurrent(items, concurrency, mapper, { deadlineMs = Infinity } = {}) {
  const results = [];
  let idx = 0;
  let budgetExceeded = false;
  async function worker() {
    while (idx < items.length) {
      if (Date.now() > deadlineMs) {
        budgetExceeded = true;
        return;
      }
      const current = idx;
      idx += 1;
      results[current] = await mapper(items[current], deadlineMs);
      if (Date.now() > deadlineMs) {
        budgetExceeded = true;
        return;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  if (Date.now() > deadlineMs) {
    budgetExceeded = true;
  }
  return { results: results.filter(Boolean), budgetExceeded };
}

export function applyOverrides({ results, decision, dateText, existingPayload, manualOverrides = null }) {
  const updated = { ...existingPayload?.overrides };
  const expiringIds = new Set((decision?.expiring_policy_items ?? []).map((x) => x.id));
  let updatedOnlineCount = 0;
  let updatedDeadCount = 0;
  for (const r of results) {
    if (decision.abort) continue;
    const prev = updated[r.id] ?? {};
    const hasMainUpdate = ['verified_online', 'dead_or_closed', 'sunset_notice'].includes(r.classification)
      && !(prev.access_checked_at > dateText);
    const hasPolicyUpdate = Boolean(
      r.policy_url && (
        (r.policy_classification === 'verified_online' && !r.policy_redirected_domain && r.policy_content_hash)
        || ['dead_or_closed', 'sunset_notice', 'access_restricted', 'read_error'].includes(r.policy_classification)
        || r.policy_redirected_domain
      ),
    );
    const hasExpiryUpdate = Boolean(expiringIds.has(r.id) && r.policy_checked_at);
    // A failed attempt is not a new verification. Keep the previous successful
    // check and the contractual status unchanged, with a URL-bound review hold.
    const track = Boolean(r.screened_at && r.url && r.policy_url && r.screened_at <= dateText);
    if (track && prev.last_attempt?.day > dateText) continue;
    if (!track && !hasMainUpdate && !hasPolicyUpdate && !hasExpiryUpdate) continue;

    const access = { ...prev };
    if (track) {
      const redirect = r.redirected_domain && manualOverrides?.[r.id]?.approved_redirect_domain !== r.redirected_domain;
      const result = redirect ? 'redirected' : r.classification;
      const policy = r.policy_redirected_domain ? 'redirected' : r.policy_classification;
      const attempt = { day: dateText, url: r.url, policy_url: r.policy_url, result, policy };
      access.last_attempt = attempt;
      if (result !== 'verified_online' || policy !== 'verified_online') {
        access.review_hold = attempt;
      } else if (prev.review_hold && (prev.review_hold.day < r.screened_at ||
          prev.review_hold.url !== r.url || prev.review_hold.policy_url !== r.policy_url)) {
        delete access.review_hold;
      }
    }
    if (hasMainUpdate) {
      const approvedRedirect = Boolean(
        r.redirected_domain && manualOverrides?.[r.id]?.approved_redirect_domain === r.redirected_domain,
      );
      const effectiveResult =
        r.classification === 'verified_online' && r.redirected_domain && !approvedRedirect
          ? 'redirected'
          : r.classification;

      access.access_checked_at = dateText;
      access.access_result = effectiveResult;
      if (effectiveResult === 'redirected') {
        access.redirected_domain = r.redirected_domain;
      } else if (effectiveResult === 'verified_online') {
        delete access.redirected_domain;
        // Clear legacy auto-closed fields so approved recoveries actually take effect and stop looping.
        if (prev.status === 'closed' || prev.reachable === 'no') {
          delete access.status;
          delete access.reachable;
          delete access.recommendation;
          if (typeof access.notes === 'string' && /自动巡检|已下线|无法正常打开/.test(access.notes)) {
            delete access.notes;
          }
        }
      }
      if (effectiveResult === 'verified_online') updatedOnlineCount++;
      else updatedDeadCount++;
    }

    if (hasPolicyUpdate) {
      const policyStateKey = getPolicyStateKey(r);
      if (r.policy_classification === 'verified_online' && !r.policy_redirected_domain && r.policy_content_hash) {
        access.policy_access_checked_at = dateText;
        access.policy_access_result = 'verified_online';
        access.policy_content_hash = r.policy_content_hash;
      } else if (
        r.policy_classification === 'dead_or_closed'
        || r.policy_classification === 'sunset_notice'
        || r.policy_redirected_domain
      ) {
        access.policy_access_checked_at = dateText;
        access.policy_access_result = policyStateKey;
      } else if (r.is_s1 && (r.policy_classification === 'access_restricted' || r.policy_classification === 'read_error')) {
        access.policy_access_result = r.policy_classification;
      }
    }

    if (hasExpiryUpdate) {
      access.expiry_warned_for = r.policy_checked_at;
    }

    updated[r.id] = access;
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
    lines.push(`- **覆盖层变更**：刷新在线日期 \`${appliedStats.updatedOnlineCount}\` 条，异常信号 \`${appliedStats.updatedDeadCount}\` 条`);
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
    lines.push('', '### 🟡 原关闭/失效渠道重新响应（需人工确认恢复）');
    for (const item of decision.recovered_items) {
      lines.push(`- \`${item.id}\` ${item.name} — HTTP ${item.http_status} ${item.title}`);
    }
  }
  if (decision.redirected_items?.length > 0) {
    lines.push('', '### 🔀 跨主域跳转异常（需人工核对）');
    for (const item of decision.redirected_items) {
      lines.push(`- \`${item.id}\` ${item.name} — \`${item.from_domain}\` → \`${item.to_domain}\``);
    }
  }
  if (decision.policy_issue_items?.length > 0 || decision.policy_changed_items?.length > 0) {
    lines.push('', '### 📜 核心规则页变化或异常（需人工复核）');
    for (const item of decision.policy_issue_items ?? []) {
      lines.push(`- \`${item.id}\` ${item.name} — 规则页异常 \`${item.classification}\`（${item.policy_url}）`);
    }
    for (const item of decision.policy_changed_items ?? []) {
      lines.push(`- \`${item.id}\` ${item.name} — 规则页正文变化 \`${item.previous_hash}\` → \`${item.current_hash}\`（${item.policy_url}）`);
    }
  }
  if (decision.expiring_policy_items?.length > 0) {
    lines.push('', '### ⏰ 规则即将过期预警（请人工复核续期）');
    for (const item of decision.expiring_policy_items) {
      lines.push(`- \`${item.id}\` ${item.name} — 规则复核于 \`${item.policy_checked_at}\`（已过 ${item.age_days} 天，距 30 天上限余 ${item.days_remaining} 天）`);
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


  const manualOverrideIds = new Set(Object.keys(manualOverridesPayload.overrides ?? {}));


  const targets = selectTierItems({
    tier,
    dateText,
    agentRadar,
    humanCn,
    humanGlobal,
    watchlist,
  });

  const { results, budgetExceeded } = await mapConcurrent(targets, CONCURRENCY, auditItem, {
    deadlineMs: Date.now() + MAX_NETWORK_BUDGET_MS,
  });
  const decision = evaluateAutoUpdateDecision({
    results,
    existingOverrides: existingLivePayload.overrides ?? {},
    manualOverrideIds,
    manualOverrides: manualOverridesPayload.overrides ?? {},
    dateText,
    budgetExceeded,
  });

  let appliedStats = { updatedOnlineCount: 0, updatedDeadCount: 0 };
  if (applyMode && !decision.abort) {
    const applied = applyOverrides({
      results,
      decision,
      dateText,
      existingPayload: existingLivePayload,
      manualOverrides: manualOverridesPayload.overrides ?? {},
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
    unreadable_ratio: decision.unreadable_ratio,
    applied: appliedStats,
    s1_issues: decision.s1_issues,
    redirected_items: decision.redirected_items,
    policy_issue_items: decision.policy_issue_items,
    policy_changed_items: decision.policy_changed_items,
    expiring_policy_items: decision.expiring_policy_items,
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

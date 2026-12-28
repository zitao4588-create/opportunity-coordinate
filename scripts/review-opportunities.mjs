import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { historyDirectory, latestCheck } from './review-history.mjs';

const siteRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicRoot = path.join(siteRoot, 'public/data');
const categorySlugs = ['human-cn', 'human-global', 'agent-cn', 'agent-global'];

const MAX_RESPONSE_BYTES = 524288;
const checkMode = process.argv.includes('--check');
const dryRun = !checkMode || process.argv.includes('--dry-run');
const limitArgument = process.argv.find((argument) => argument.startsWith('--limit='));
const bucketArgument = process.argv.find((argument) => argument.startsWith('--bucket='));
const scopeArgument = process.argv.find((argument) => argument.startsWith('--scope='));
const outputArgument = process.argv.find((argument) => argument.startsWith('--output='));
const requestedLimit = limitArgument ? Number(limitArgument.split('=')[1]) : Number.POSITIVE_INFINITY;
const scope = scopeArgument ? scopeArgument.split('=')[1] : 'agent';
const reportRoot = path.join(siteRoot, 'reports', historyDirectory(scope));
const now = new Date();
const dateText = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(now);
const isoWeekBucket = bucketArgument ? Number(bucketArgument.split('=')[1]) : getIsoWeek(now) % 4;

if (!['agent', 'weekly', 'all', 'full', 'references'].includes(scope)) {
  throw new Error('--scope 必须是 agent、weekly、all、full 或 references');
}
if (!Number.isInteger(isoWeekBucket) || isoWeekBucket < 0 || isoWeekBucket > 3) {
  throw new Error('--bucket 必须是 0、1、2 或 3');
}
if (!(requestedLimit > 0)) throw new Error('--limit 必须大于 0');

function readJson(targetPath) {
  return JSON.parse(fs.readFileSync(targetPath, 'utf8'));
}

function readView(view) {
  return categorySlugs.flatMap((slug) => readJson(path.join(publicRoot, view, `${slug}.json`)));
}

function getIsoWeek(date) {
  const utcDate = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = utcDate.getUTCDay() || 7;
  utcDate.setUTCDate(utcDate.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(utcDate.getUTCFullYear(), 0, 1));
  return Math.ceil((((utcDate.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
}

function stableBucket(id) {
  const digest = crypto.createHash('sha256').update(id).digest();
  return digest.readUInt32BE(0) % 4;
}

function buildQueue() {
  const agentRadar = readJson(path.join(publicRoot, 'agent-radar.json'));
  const queue = new Map();

  // Cover every record backed by terms as well as the pages cited in field notes.
  // Public X posts are reviewed via the read-only connector, outside this job.
  if (scope === 'references') {
    const records = readView('library').filter(row => row.evidence_level >= 2 || row.field_review || row.alert_order || row.spotlight_order);
    const posts = new Set();
    for (const row of records) {
      const sources = [row.url, ...row.evidence_urls, ...(row.field_review?.sources ?? []).map(s => s.url)];
      for (const link of sources) {
        const url = new URL(link);
        url.hash = '';
        if (['x.com', 'twitter.com'].includes(url.hostname)) {
          posts.add(url.href);
          continue;
        }
        if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Unexpected reference on ' + row.id);
        const key = url.href;
        if (!queue.has(key)) queue.set(key, {
          id: 'link-' + crypto.createHash('sha256').update(key).digest('hex').slice(0, 16),
          url: key, collection: 'references', channels: [],
        });
        const { channels } = queue.get(key);
        if (!channels.includes(row.id)) channels.push(row.id);
      }
    }
    return {population: {records: records.length, unique_total: queue.size, external_x_posts: posts.size}, items: [...queue.values()]};
  }

  function add(item, collection, reason) {
    const existing = queue.get(item.id);
    if (existing) {
      if (!existing.reasons.includes(reason)) existing.reasons.push(reason);
      return;
    }
    queue.set(item.id, {
      id: item.id,
      name: item.name,
      url: item.url,
      category: item.category,
      collection,
      lifecycle_stage: item.lifecycle_stage ?? null,
      confidence: item.confidence ?? null,
      opportunity_status: item.status ?? item.observation_status ?? null,
      last_checked: item.last_checked,
      freshness: item.freshness,
      reasons: [reason],
    });
  }

  if (scope === 'agent' || scope === 'weekly') {
    const highlighted = scope === 'weekly'
      ? readView('library') : [];
    for (const item of highlighted) {
      const risk = item.recommendation === 'avoid';
      add(item, risk ? 'risk' : item.is_agent_radar ? 'agent-hot' : 'human-hot',
        risk ? '公开避坑记录每周全量复核' : '在列机会每周全量复核');
    }
    for (const item of agentRadar) {
      if (item.lifecycle_stage === 'S1') {
        add(item, 'agent-hot', 'S1 实战渠道每周固定核验');
      } else if (['S2', 'S3', 'pending_review'].includes(item.lifecycle_stage)) {
        if (item.freshness !== 'fresh' || stableBucket(item.id) === isoWeekBucket) {
          add(item, 'agent-warm', `S2/S3/待核验轮换第 ${isoWeekBucket + 1} 组`);
        }
      } else if (item.lifecycle_stage === 'S5' && item.lifecycle_reason !== 'campaign_ended') {
        if (stableBucket(item.id) === isoWeekBucket) {
          add(item, 'agent-pitfall', '核心避坑平台状态抽检');
        }
      }
    }
    return {
      population: {
        agent_radar: agentRadar.length,
        unique_total: agentRadar.length + highlighted.filter(item => !item.is_agent_radar).length,
      },
      items: [...queue.values()].sort((a, b) => {
        const order = { 'agent-hot': 0, 'human-hot': 1, risk: 2, 'agent-warm': 3, 'agent-pitfall': 4 };
        const diff = (order[a.collection] ?? 9) - (order[b.collection] ?? 9);
        return diff || a.name.localeCompare(b.name, 'zh-CN');
      }),
    };
  }

  const library = readView('library');
  const watchlist = readView('watchlist');
  for (const item of agentRadar) {
    add(item, 'agent-radar', '全库复核：Agent 主舞台渠道');
  }
  for (const item of library) {
    if (item.category.startsWith('Agent')) continue;
    if (scope === 'full' || item.spotlight_order || item.alert_order || item.freshness !== 'fresh' || stableBucket(item.id) === isoWeekBucket) {
      add(item, 'human-archive', scope === 'full' ? '全库复核：真人' : `真人底库四周轮换第 ${isoWeekBucket + 1} 组`);
    }
  }
  for (const item of watchlist) {
    if (scope === 'full' || item.freshness !== 'fresh' || stableBucket(item.id) === isoWeekBucket) {
      add(item, 'watchlist', scope === 'full' ? '全库复核：线索' : `观察区四周轮换第 ${isoWeekBucket + 1} 组`);
    }
  }

  return {
    population: {
      agent_radar: agentRadar.length,
      library: library.length,
      watchlist: watchlist.length,
      unique_total: library.length + watchlist.length,
    },
    items: [...queue.values()].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN')),
  };
}

function classifyHttpStatus(status) {
  if (status >= 200 && status < 400) return 'reachable';
  if (status === 401 || status === 403) return 'access_restricted';
  if (status === 404 || status === 410) return 'missing';
  if (status === 429) return 'rate_limited';
  return 'http_error';
}

async function readBodyCapped(response, maxBytes) {
  if (!response.body) return Buffer.alloc(0);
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
  return Buffer.concat(chunks);
}

async function checkUrl(item, previousById) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(item.url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        Accept: 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.5',
        'User-Agent': 'OpportunityRadarReadOnlyReview/1.1 (+public-page-check; no-login; no-cookies)',
      },
    });
    const body = await readBodyCapped(response, MAX_RESPONSE_BYTES);
    const contentSha256 = crypto.createHash('sha256').update(body).digest('hex');
    const previous = previousById.get(item.id);
    return {
      ...item,
      review_status: classifyHttpStatus(response.status),
      http_status: response.status,
      final_url: response.url.split(/[?#]/, 1)[0],
      title: body.toString('utf8').match(/<title[^>]*>([\s\S]{1,400}?)<\/title>/i)?.[1].replace(/\s+/g,' ').trim().slice(0,140) ?? null,
      content_type: response.headers.get('content-type'),
      content_sha256: contentSha256,
      changed_since_previous_check: previous?.content_sha256 ? previous.content_sha256 !== contentSha256 : null,
      checked_at: new Date().toISOString(),
      error: null,
    };
  } catch (error) {
    return {
      ...item,
      review_status: 'read_error',
      http_status: null,
      final_url: null,
      content_type: null,
      content_sha256: null,
      changed_since_previous_check: null,
      checked_at: new Date().toISOString(),
      error: error instanceof Error ? [error.message, error.cause?.code].filter(Boolean).join(' · ') : String(error),
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function mapConcurrent(items, concurrency, mapper) {
  const results = new Array(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await mapper(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return results;
}

function summarize(results) {
  const statuses = {};
  let changed = 0;
  for (const item of results) {
    const key = item.review_status ?? 'queued';
    statuses[key] = (statuses[key] ?? 0) + 1;
    if (item.changed_since_previous_check) changed += 1;
  }
  return { queued: results.length, statuses, changed };
}

const manifest = readJson(path.join(publicRoot, 'manifest.json'));
const queue = buildQueue();
const selectedItems = queue.items.slice(0, requestedLimit);
const previous = latestCheck(reportRoot, scope, { baseline: true })?.report;
const previousById = new Map((previous?.items ?? []).map((item) => [item.id, item]));
const results = dryRun
  ? selectedItems.map((item) => ({ ...item, review_status: 'queued', note: 'dry-run 未发起网络请求' }))
  : await mapConcurrent(selectedItems, 4, (item) => checkUrl(item, previousById));
const stamp = new Date().toISOString().replaceAll(':', '').replaceAll('.', '');
const report = {
  schema_version: '1.1',
  generated_at: new Date().toISOString(),
  data_version: manifest.data_version,
  data_content_hash: manifest.content_hash ?? null,
  scope,
  mode: dryRun ? 'dry-run' : 'check',
  safety: {
    read_only: true,
    login: false,
    cookies: false,
    applications: false,
    submissions: false,
    deployment: false,
    rule: '读取失败仅记为 read_error，不自动修改机会开放状态。',
  },
  rotation: ['weekly','full','references'].includes(scope) ? { strategy: scope, bucket: null, bucket_label: '全部' } : { strategy: 'four-week-stable-hash', bucket: isoWeekBucket, bucket_label: `${isoWeekBucket + 1}/4` },
  population: queue.population,
  full_queue_size: queue.items.length,
  limited_to: Number.isFinite(requestedLimit) ? requestedLimit : null,
  summary: summarize(results),
  items: results,
};
const defaultName = `${dateText}-${stamp}-${dryRun ? 'dry-run' : 'check'}.json`;
const outputPath = outputArgument ? path.resolve(siteRoot, outputArgument.split('=').slice(1).join('=')) : path.join(reportRoot, defaultName);
fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, `${JSON.stringify(report, null, 2)}\n`);

console.log(JSON.stringify({
  report: path.relative(siteRoot, outputPath),
  scope: report.scope,
  mode: report.mode,
  data_content_hash: report.data_content_hash,
  population: report.population,
  rotation: report.rotation,
  full_queue_size: report.full_queue_size,
  executed_items: report.items.length,
  summary: report.summary,
}, null, 2));
// No further network work is pending. Some third-party keep-alive sockets
// outlive the response and otherwise leave this stand-alone CLI idle for minutes.
process.stdout.write('', () => process.exit(0));

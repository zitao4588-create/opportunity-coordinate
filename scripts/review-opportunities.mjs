import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const siteRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicRoot = path.join(siteRoot, 'public/data');
const reportRoot = path.join(siteRoot, 'reports/weekly-review');
const categorySlugs = ['human-cn', 'human-global', 'agent-cn', 'agent-global'];
const checkMode = process.argv.includes('--check');
const dryRun = !checkMode || process.argv.includes('--dry-run');
const limitArgument = process.argv.find((argument) => argument.startsWith('--limit='));
const bucketArgument = process.argv.find((argument) => argument.startsWith('--bucket='));
const outputArgument = process.argv.find((argument) => argument.startsWith('--output='));
const requestedLimit = limitArgument ? Number(limitArgument.split('=')[1]) : Number.POSITIVE_INFINITY;
const now = new Date();
const dateText = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(now);
const isoWeekBucket = bucketArgument ? Number(bucketArgument.split('=')[1]) : getIsoWeek(now) % 4;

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

function latestCheckedReport() {
  if (!fs.existsSync(reportRoot)) return null;
  const candidates = fs.readdirSync(reportRoot)
    .filter((name) => name.endsWith('-check.json'))
    .sort()
    .reverse();
  return candidates.length ? readJson(path.join(reportRoot, candidates[0])) : null;
}

function buildQueue() {
  const library = readView('library');
  const featured = readView('featured');
  const watchlist = readView('watchlist');
  const featuredIds = new Set(featured.map((item) => item.id));
  const queue = new Map();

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
      confidence: item.confidence ?? null,
      opportunity_status: item.status ?? item.observation_status ?? null,
      last_checked: item.last_checked,
      freshness: item.freshness,
      reasons: [reason],
    });
  }

  for (const item of featured) add(item, 'featured', '每周固定复核精选 18 条');
  for (const item of library) {
    if (item.freshness !== 'fresh') add(item, 'library', '已到复核阈值');
    if (!featuredIds.has(item.id) && stableBucket(item.id) === isoWeekBucket) add(item, 'library', `四周轮换第 ${isoWeekBucket + 1} 组`);
  }
  for (const item of watchlist) {
    if (item.freshness !== 'fresh') add(item, 'watchlist', '已到复核阈值');
    if (stableBucket(item.id) === isoWeekBucket) add(item, 'watchlist', `四周轮换第 ${isoWeekBucket + 1} 组`);
  }

  return {
    population: { library: library.length, featured: featured.length, watchlist: watchlist.length, unique_total: library.length + watchlist.length },
    items: [...queue.values()].sort((a, b) => {
      const aPriority = a.collection === 'featured' ? 0 : a.freshness === 'stale' ? 1 : a.freshness === 'due' ? 2 : 3;
      const bPriority = b.collection === 'featured' ? 0 : b.freshness === 'stale' ? 1 : b.freshness === 'due' ? 2 : 3;
      return aPriority - bPriority || a.name.localeCompare(b.name, 'zh-CN');
    }),
  };
}

function classifyHttpStatus(status) {
  if (status >= 200 && status < 400) return 'reachable';
  if (status === 401 || status === 403) return 'access_restricted';
  if (status === 404 || status === 410) return 'missing';
  if (status === 429) return 'rate_limited';
  return 'http_error';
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
        'User-Agent': 'OpportunityRadarReadOnlyReview/1.0 (+public-page-check; no-login; no-cookies)',
      },
    });
    const body = Buffer.from(await response.arrayBuffer()).subarray(0, 524288);
    const contentSha256 = crypto.createHash('sha256').update(body).digest('hex');
    const previous = previousById.get(item.id);
    return {
      ...item,
      review_status: classifyHttpStatus(response.status),
      http_status: response.status,
      final_url: response.url,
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
      error: error instanceof Error ? error.message : String(error),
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

const queue = buildQueue();
const selectedItems = queue.items.slice(0, requestedLimit);
const previous = latestCheckedReport();
const previousById = new Map((previous?.items ?? []).map((item) => [item.id, item]));
const results = dryRun
  ? selectedItems.map((item) => ({ ...item, review_status: 'queued', note: 'dry-run 未发起网络请求' }))
  : await mapConcurrent(selectedItems, 4, (item) => checkUrl(item, previousById));
const stamp = new Date().toISOString().replaceAll(':', '').replaceAll('.', '');
const report = {
  schema_version: '1.0',
  generated_at: new Date().toISOString(),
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
  rotation: { strategy: 'four-week-stable-hash', bucket: isoWeekBucket, bucket_label: `${isoWeekBucket + 1}/4` },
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
  mode: report.mode,
  population: report.population,
  rotation: report.rotation,
  full_queue_size: report.full_queue_size,
  executed_items: report.items.length,
  summary: report.summary,
}, null, 2));

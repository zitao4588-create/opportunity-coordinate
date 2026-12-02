import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const siteRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicRoot = path.join(siteRoot, 'public/data');
const weeklyReportRoot = path.join(siteRoot, 'reports/weekly-review');
const outputPath = path.join(siteRoot, 'reports/monitoring/source-snapshot.json');
const categorySlugs = ['human-cn', 'human-global', 'agent-cn', 'agent-global'];

function readJson(targetPath) {
  return JSON.parse(fs.readFileSync(targetPath, 'utf8'));
}

function readView(view) {
  return categorySlugs.flatMap((slug) => readJson(path.join(publicRoot, view, `${slug}.json`)));
}

function countBy(records, field) {
  return records.reduce((counts, item) => {
    const value = item[field] ?? '未说明';
    counts[value] = (counts[value] ?? 0) + 1;
    return counts;
  }, {});
}

function latestCheckedReport() {
  if (!fs.existsSync(weeklyReportRoot)) return null;
  const candidates = fs.readdirSync(weeklyReportRoot)
    .filter((name) => name.endsWith('-check.json'))
    .sort()
    .reverse();
  return candidates.length
    ? { name: candidates[0], report: readJson(path.join(weeklyReportRoot, candidates[0])) }
    : null;
}

const manifest = readJson(path.join(publicRoot, 'manifest.json'));
const library = readView('library');
const watchlist = readView('watchlist');
const agentRadar = readJson(path.join(publicRoot, 'agent-radar.json'));
const population = [...library, ...watchlist];
const latestReview = latestCheckedReport();
const review = latestReview?.report ?? null;
const reviewStatuses = review?.summary?.statuses ?? {};
const fullQueueSize = review?.full_queue_size ?? 0;
const reviewedCount = review?.summary?.queued ?? 0;
const reachableCount = reviewStatuses.reachable ?? 0;
const attemptedRate = fullQueueSize ? reviewedCount / fullQueueSize : 0;
const successfulReadRate = reviewedCount ? reachableCount / reviewedCount : 0;
const manifestHash = manifest.content_hash ?? null;
const reviewHash = review?.data_content_hash ?? null;

const snapshot = {
  schema_version: '1.1',
  snapshot_at: review?.generated_at ?? manifest.generated_at,
  published_data_at: manifest.generated_at,
  data_version: manifest.data_version,
  data_content_hash: manifestHash,
  status: review ? 'ready' : 'partial',
  population: {
    agent_radar: agentRadar.length,
    formal: library.length,
    watchlist: watchlist.length,
    unique_total: population.length,
    top10: manifest.totals.top10,
  },
  freshness: countBy(population, 'freshness_label'),
  quadrants: countBy(population, 'category'),
  evidence: countBy(library, 'confidence'),
  review: {
    schedule: '每周一 09:00（Asia/Shanghai）',
    scope: review?.scope ?? null,
    mode: review?.mode ?? null,
    data_content_hash: reviewHash,
    manifest_hash_matched: Boolean(manifestHash && reviewHash && manifestHash === reviewHash),
    rotation_bucket: review?.rotation?.bucket_label ?? null,
    full_queue_size: fullQueueSize,
    reviewed_count: reviewedCount,
    attempted_rate: attemptedRate,
    successful_read_rate: successfulReadRate,
    limited: Boolean(review?.limited_to || (fullQueueSize && reviewedCount < fullQueueSize)),
    statuses: reviewStatuses,
    changed: review?.summary?.changed ?? 0,
    safety: review?.safety ?? null,
    items: (review?.items ?? []).map((item) => ({
      id: item.id,
      name: item.name,
      category: item.category,
      collection: item.collection,
      review_status: item.review_status,
      http_status: item.http_status,
      checked_at: item.checked_at,
      changed_since_previous_check: item.changed_since_previous_check,
    })),
  },
  source: {
    manifest: 'public/data/manifest.json',
    monitoring_snapshot: 'reports/monitoring/source-snapshot.json',
    latest_review: latestReview ? `reports/weekly-review/${latestReview.name}` : null,
    note: '仅用于内部内容复核报告，不发布为网站路由或公开数据接口。',
  },
};

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, `${JSON.stringify(snapshot, null, 2)}\n`);

console.log(JSON.stringify({
  monitoring_snapshot: path.relative(siteRoot, outputPath),
  snapshot_at: snapshot.snapshot_at,
  data_content_hash: snapshot.data_content_hash,
  manifest_hash_matched: snapshot.review.manifest_hash_matched,
  population: snapshot.population,
  reviewed_count: snapshot.review.reviewed_count,
  successful_read_rate: snapshot.review.successful_read_rate,
  review_statuses: snapshot.review.statuses,
}, null, 2));

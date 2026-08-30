import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const siteRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicRoot = path.join(siteRoot, 'public/data');
const reportRoot = path.join(siteRoot, 'reports/weekly-review');
const outputPath = path.join(publicRoot, 'monitoring/latest.json');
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
  if (!fs.existsSync(reportRoot)) return null;
  const candidates = fs.readdirSync(reportRoot)
    .filter((name) => name.endsWith('-check.json'))
    .sort()
    .reverse();
  return candidates.length
    ? { name: candidates[0], report: readJson(path.join(reportRoot, candidates[0])) }
    : null;
}

const manifest = readJson(path.join(publicRoot, 'manifest.json'));
const library = readView('library');
const watchlist = readView('watchlist');
const population = [...library, ...watchlist];
const latestReview = latestCheckedReport();
const review = latestReview?.report ?? null;
const reviewStatuses = review?.summary?.statuses ?? {};
const fullQueueSize = review?.full_queue_size ?? 0;
const reviewedCount = review?.summary?.queued ?? 0;

const snapshot = {
  schema_version: '1.0',
  snapshot_at: review?.generated_at ?? manifest.generated_at,
  published_data_at: manifest.generated_at,
  data_version: manifest.data_version,
  status: review ? 'ready' : 'partial',
  population: {
    formal: library.length,
    watchlist: watchlist.length,
    unique_total: population.length,
    featured: manifest.totals.featured,
    top10: manifest.totals.top10,
  },
  freshness: countBy(population, 'freshness_label'),
  quadrants: countBy(population, 'category'),
  evidence: countBy(library, 'confidence'),
  review: {
    schedule: '每周一 09:00（Asia/Shanghai）',
    mode: review?.mode ?? null,
    rotation_bucket: review?.rotation?.bucket_label ?? null,
    full_queue_size: fullQueueSize,
    reviewed_count: reviewedCount,
    coverage_rate: fullQueueSize ? reviewedCount / fullQueueSize : 0,
    limited: Boolean(fullQueueSize && reviewedCount < fullQueueSize),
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
    monitoring_snapshot: 'public/data/monitoring/latest.json',
    latest_review: latestReview ? `reports/weekly-review/${latestReview.name}` : null,
    note: '公开页面展示已发布快照，不是实时连接；新复核结果需经验证并发布新版本后才会上线。',
  },
};

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, `${JSON.stringify(snapshot, null, 2)}\n`);

console.log(JSON.stringify({
  monitoring_snapshot: path.relative(siteRoot, outputPath),
  snapshot_at: snapshot.snapshot_at,
  population: snapshot.population,
  reviewed_count: snapshot.review.reviewed_count,
  review_statuses: snapshot.review.statuses,
}, null, 2));

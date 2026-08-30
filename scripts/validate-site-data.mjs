import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const siteRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicRoot = path.join(siteRoot, 'public/data');
const categories = {
  '真人国内': 'human-cn',
  '真人国外': 'human-global',
  'Agent 国内': 'agent-cn',
  'Agent 国外': 'agent-global',
};
const expected = { library: 369, featured: 18, index: 215, watchlist: 261 };

function readJson(targetPath) {
  return JSON.parse(fs.readFileSync(targetPath, 'utf8'));
}

const errors = [];
const manifest = readJson(path.join(publicRoot, 'manifest.json'));
const viewRecords = {};

for (const [view, expectedTotal] of Object.entries(expected)) {
  const records = Object.values(categories).flatMap((slug) => readJson(path.join(publicRoot, view, `${slug}.json`)));
  viewRecords[view] = records;
  if (records.length !== expectedTotal) errors.push(`${view}: expected ${expectedTotal}, got ${records.length}`);
  for (const item of records) {
    if (!item.id || !item.name || !item.url || !item.category) errors.push(`${view}: missing required identity field`);
    if (!item.last_checked || !item.freshness_label) errors.push(`${item.id}: missing freshness`);
    if (!Array.isArray(item.evidence_urls) || item.evidence_urls.length === 0) errors.push(`${item.id}: missing evidence URL`);
    if (view !== 'watchlist' && (!item.facet_type || !item.income_model || !item.china_access || !item.fee_model || !item.automation_level)) {
      errors.push(`${item.id}: missing decision facet`);
    }
  }
}

const libraryIds = new Set(viewRecords.library.map((item) => item.id));
if (libraryIds.size !== expected.library) errors.push(`library: duplicate ids (${libraryIds.size}/${expected.library})`);

const top10 = readJson(path.join(publicRoot, 'top10.json'));
if (top10.length !== 10) errors.push(`top10: expected 10, got ${top10.length}`);
if (top10.map((item) => item.top10_rank).join(',') !== '1,2,3,4,5,6,7,8,9,10') errors.push('top10: ranks are not 1-10');
if (top10.some((item) => !item.decision_score || !item.score_breakdown || !item.top10_reason)) errors.push('top10: missing score evidence');

const reviewDecisions = readJson(path.join(siteRoot, 'config/monitoring-review-decisions.json'));
const reviewDecisionIds = reviewDecisions.decisions?.map((decision) => decision.id) ?? [];
if (!reviewDecisions.review_snapshot_at || !reviewDecisions.reviewed_at) errors.push('monitoring decisions: missing review timestamps');
if (new Set(reviewDecisionIds).size !== reviewDecisionIds.length) errors.push('monitoring decisions: duplicate ids');
if (reviewDecisions.decisions?.some((decision) => decision.action !== 'source_updated')) errors.push('monitoring decisions: unsupported action');

for (const [view, total] of Object.entries(expected)) {
  if (manifest.totals[view] !== total) errors.push(`manifest ${view}: expected ${total}, got ${manifest.totals[view]}`);
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}

console.log(JSON.stringify({
  valid: true,
  totals: manifest.totals,
  unique_library_ids: libraryIds.size,
  records_with_freshness: Object.values(viewRecords).flat().length,
  top10_scores: top10.map((item) => item.decision_score),
}, null, 2));

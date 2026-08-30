import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const siteRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const snapshotPath = path.join(siteRoot, 'public/data/monitoring/latest.json');
const sourcesPath = path.join(siteRoot, 'config/monitoring-sources.json');
const decisionsPath = path.join(siteRoot, 'config/monitoring-review-decisions.json');
const reportRoot = path.join(siteRoot, 'reports/monitoring');

function readJson(targetPath) {
  return JSON.parse(fs.readFileSync(targetPath, 'utf8'));
}

function statusCount(review, key) {
  return review.statuses?.[key] ?? 0;
}

const snapshot = readJson(snapshotPath);
const sourceConfig = readJson(sourcesPath);
const decisionConfig = fs.existsSync(decisionsPath) ? readJson(decisionsPath) : null;
const review = snapshot.review;
const decisionsApply = decisionConfig?.review_snapshot_at === snapshot.snapshot_at;
const decisions = decisionsApply ? decisionConfig.decisions : [];
const decisionsById = new Map(decisions.map((decision) => [decision.id, decision]));
const reviewItems = review.items.map((item) => ({ ...item, resolution: decisionsById.get(item.id) ?? null }));
const blockingItems = reviewItems.filter((item) => item.changed_since_previous_check || ['missing', 'http_error'].includes(item.review_status));
const unresolvedBlockingItems = blockingItems.filter((item) => !item.resolution);
const coverageLimitationCount = statusCount(review, 'read_error') + statusCount(review, 'access_restricted') + statusCount(review, 'rate_limited');
const reviewRequired = unresolvedBlockingItems.length > 0;
const releaseState = review.reviewed_count === 0
  ? 'blocked'
  : reviewRequired
    ? 'needs_review'
    : 'candidate';
const generatedAt = new Date().toISOString();
const dateText = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date());

const report = {
  schema_version: '1.0',
  generated_at: generatedAt,
  snapshot_at: snapshot.snapshot_at,
  status: releaseState === 'blocked' ? 'partial' : 'ready',
  sources: sourceConfig.sources,
  population: snapshot.population,
  freshness: snapshot.freshness,
  review: {
    full_queue_size: review.full_queue_size,
    reviewed_count: review.reviewed_count,
    limited: review.limited,
    statuses: review.statuses,
    changed: review.changed,
    attention_items: reviewItems.filter((item) => item.review_status !== 'reachable' || item.changed_since_previous_check),
    decisions_applied: decisions.length,
    coverage_limitation_count: coverageLimitationCount,
    unresolved_blocking_items: unresolvedBlockingItems,
  },
  release_gate: {
    state: releaseState,
    public_deploy_requires_confirmation: true,
    reason: releaseState === 'blocked'
      ? '没有可用的联网复核结果。'
      : reviewRequired
        ? `仍有 ${unresolvedBlockingItems.length} 条页面缺失或内容变化未完成处置。`
        : `本轮 ${blockingItems.length} 条关键变化均已人工处置；${coverageLimitationCount} 条访问限制或读取失败仅作为覆盖局限保留。可作为发布候选，仍需人工确认生产部署。`,
  },
};

const statusRows = Object.entries(review.statuses)
  .map(([key, value]) => `| ${key} | ${value} |`)
  .join('\n') || '| 无结果 | 0 |';
const sourceRows = sourceConfig.sources
  .map((source) => `| ${source.label} | ${source.status_label} | ${source.note} |`)
  .join('\n');
const attentionRows = report.review.attention_items.length
  ? report.review.attention_items.map((item) => `- ${item.id} · ${item.name}：${item.review_status}${item.http_status ? ` / HTTP ${item.http_status}` : ''}${item.resolution ? ` · 已处置：${item.resolution.note}` : ''}`).join('\n')
  : '- 无';
const markdown = `# 机会坐标监控周报\n\n` +
  `生成时间：${generatedAt}\n\n` +
  `快照时间：${snapshot.snapshot_at}\n\n` +
  `## 执行摘要\n\n` +
  `- 公开范围：${snapshot.population.unique_total} 条（正式库 ${snapshot.population.formal}，观察区 ${snapshot.population.watchlist}）。\n` +
  `- 本轮队列：${review.full_queue_size} 条；实际复核 ${review.reviewed_count} 条。\n` +
  `- 内容变化：${review.changed} 条；需人工处置：${blockingItems.length} 条；已处置 ${decisions.length} 条；未处置 ${unresolvedBlockingItems.length} 条。\n` +
  `- 覆盖局限：${coverageLimitationCount} 条访问受限、限流或读取失败；这些状态不等于机会关闭。\n` +
  `- 发布门状态：${releaseState}。${report.release_gate.reason}\n\n` +
  `## 复核状态\n\n| 状态 | 数量 |\n|---|---:|\n${statusRows}\n\n` +
  `## 需要关注\n\n${attentionRows}\n\n` +
  `## 监控来源\n\n| 来源 | 状态 | 说明 |\n|---|---|---|\n${sourceRows}\n\n` +
  `## 安全与发布边界\n\n` +
  `本报告来自公开页面的只读复核。读取失败不等于机会关闭；报告不会修改机会记录，也不会自动提交 Git、保存 Sites 版本或部署生产站点。\n`;

fs.mkdirSync(reportRoot, { recursive: true });
const jsonPath = path.join(reportRoot, `${dateText}-monitoring-report.json`);
const markdownPath = path.join(reportRoot, `${dateText}-monitoring-report.md`);
fs.writeFileSync(jsonPath, `${JSON.stringify(report, null, 2)}\n`);
fs.writeFileSync(markdownPath, markdown);
fs.writeFileSync(path.join(reportRoot, 'latest.json'), `${JSON.stringify(report, null, 2)}\n`);
fs.writeFileSync(path.join(reportRoot, 'latest.md'), markdown);

console.log(JSON.stringify({
  report_json: path.relative(siteRoot, jsonPath),
  report_markdown: path.relative(siteRoot, markdownPath),
  release_gate: report.release_gate,
  reviewed_count: review.reviewed_count,
  attention_count: report.review.attention_items.length,
}, null, 2));

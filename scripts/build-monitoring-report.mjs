import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isWeeklyCheck } from './review-history.mjs';

const siteRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const snapshotPath = path.join(siteRoot, 'reports/monitoring/source-snapshot.json');
const decisionsPath = path.join(siteRoot, 'config/monitoring-review-decisions.json');
const reportRoot = path.join(siteRoot, 'reports/monitoring');

const MAX_LIMITATION_RATIO = 0.2;

function readJson(targetPath) {
  return JSON.parse(fs.readFileSync(targetPath, 'utf8'));
}

function statusCount(review, key) {
  return review.statuses?.[key] ?? 0;
}

export function evaluateReleaseGate(snapshot, decisionConfig = null) {
  const review = snapshot.review ?? { reviewed_count: 0, statuses: {}, items: [] };
  const decisionsApply = Boolean(decisionConfig?.review_snapshot_at && decisionConfig.review_snapshot_at === snapshot.snapshot_at);
  const decisions = decisionsApply && Array.isArray(decisionConfig.decisions) ? decisionConfig.decisions : [];
  const decisionsById = new Map(decisions.filter(d =>
    ['source_updated','source_rechecked'].includes(d.action) && typeof d.note === 'string' && d.note.trim()
  ).map(d => [d.id, d]));
  const reviewItems = (review.items ?? []).map((item) => ({ ...item, resolution: decisionsById.get(item.id) ?? null }));

  const blockingItems = reviewItems.filter((item) => item.changed_since_previous_check || item.review_status !== 'reachable');
  const unresolvedBlockingItems = blockingItems.filter((item) => !item.resolution);

  const readErrorCount = statusCount(review, 'read_error');
  const accessRestrictedCount = statusCount(review, 'access_restricted');
  const rateLimitedCount = statusCount(review, 'rate_limited');
  const reachableCount = statusCount(review, 'reachable');
  const coverageLimitationCount = readErrorCount + accessRestrictedCount + rateLimitedCount;
  const reviewedCount = review.reviewed_count ?? 0;
  const limitationRatio = reviewedCount > 0 ? coverageLimitationCount / reviewedCount : 1;
  const hashMismatch = Boolean(
    snapshot.data_content_hash
    && review.data_content_hash !== snapshot.data_content_hash,
  );

  const blockReasons = [];
  const expected = snapshot.public_ids ?? [];
  const checkedIds = new Set(reviewItems.map(item => item.id));
  const allowed = ['reachable','read_error','access_restricted','rate_limited','missing','http_error'];
  if (!snapshot.data_content_hash || !review.data_content_hash) blockReasons.push('缺少机会库或周检版本标识');
  if (!expected.length || expected.length !== snapshot.population?.unique_total
      || new Set(expected).size !== expected.length || reviewedCount !== expected.length
      || review.full_queue_size !== expected.length || reviewItems.length !== expected.length
      || checkedIds.size !== expected.length || expected.some(id => !checkedIds.has(id))) {
    blockReasons.push('本轮周检未逐项覆盖公开的机会和避坑记录');
  }
  if (reviewItems.some(item => !allowed.includes(item.review_status))
      || allowed.some(key => statusCount(review, key) !== reviewItems.filter(item => item.review_status === key).length)) {
    blockReasons.push('周检逐条状态与统计不一致');
  }
  if (!isWeeklyCheck(review)) blockReasons.push('缺少可用于本轮周检的机会入口检查');
  if (reviewedCount === 0) blockReasons.push('没有可用的联网复核结果');
  if (review.limited) blockReasons.push('仅运行了部分队列（--limit 烟雾测试或截断）');
  if (reviewedCount > 0 && reachableCount === 0) blockReasons.push(`全部 ${reviewedCount} 条均不可达（reachable=0）`);
  if (reviewedCount > 0 && limitationRatio > MAX_LIMITATION_RATIO) {
    blockReasons.push(`失明/受限占比 ${(limitationRatio * 100).toFixed(1)}% 超过阈值 ${(MAX_LIMITATION_RATIO * 100).toFixed(0)}%`);
  }
  if (hashMismatch) {
    blockReasons.push(`周检报告哈希 (${review.data_content_hash ?? 'none'}) 与当前数据哈希 (${snapshot.data_content_hash}) 不匹配`);
  }

  const reviewRequired = unresolvedBlockingItems.length > 0;
  const state = blockReasons.length > 0
    ? 'blocked'
    : reviewRequired
      ? 'needs_review'
      : 'candidate';

  const reason = state === 'blocked'
    ? `发布门禁已阻断：${blockReasons.join('；')}。`
    : state === 'needs_review'
      ? `仍有 ${unresolvedBlockingItems.length} 条访问异常或内容变化尚未复核。`
      : `本轮 ${blockingItems.length} 条关键变化均已人工处置；${coverageLimitationCount} 条受限/失败在允许阈值内，可作为发布候选（仍需人工确认部署）。`;

  return {
    state,
    public_deploy_requires_confirmation: true,
    reason,
    block_reasons: blockReasons,
    metrics: {
      reviewed_count: reviewedCount,
      reachable_count: reachableCount,
      coverage_limitation_count: coverageLimitationCount,
      limitation_ratio: Number(limitationRatio.toFixed(4)),
      hash_mismatch: hashMismatch,
    },
    reviewItems,
    blockingItems,
    unresolvedBlockingItems,
    decisions,
    coverageLimitationCount,
  };
}

export function buildMonitoringReport({ write = true, strict = false } = {}) {
  const snapshot = readJson(snapshotPath);
  const decisionConfig = fs.existsSync(decisionsPath) ? readJson(decisionsPath) : null;
  const gate = evaluateReleaseGate(snapshot, decisionConfig);
  const review = snapshot.review;
  const generatedAt = new Date().toISOString();
  const dateText = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date());

  const report = {
    schema_version: '1.1',
    generated_at: generatedAt,
    snapshot_at: snapshot.snapshot_at,
    data_content_hash: snapshot.data_content_hash ?? null,
    status: gate.state === 'blocked' ? 'blocked' : gate.state === 'needs_review' ? 'partial' : 'ready',
    population: snapshot.population,
    freshness: snapshot.freshness,
    review: {
      scope: review.scope ?? null,
      full_queue_size: review.full_queue_size,
      reviewed_count: review.reviewed_count,
      limited: review.limited,
      statuses: review.statuses,
      changed: review.changed,
      attention_items: gate.reviewItems.filter((item) => item.review_status !== 'reachable' || item.changed_since_previous_check),
      decisions_applied: gate.decisions.length,
      coverage_limitation_count: gate.coverageLimitationCount,
      unresolved_blocking_items: gate.unresolvedBlockingItems,
    },
    release_gate: {
      state: gate.state,
      public_deploy_requires_confirmation: true,
      reason: gate.reason,
      block_reasons: gate.block_reasons,
      metrics: gate.metrics,
    },
  };

  const statusRows = Object.entries(review.statuses ?? {})
    .map(([key, value]) => `| ${key} | ${value} |`)
    .join('\n') || '| 无结果 | 0 |';
  const attentionRows = report.review.attention_items.length
    ? report.review.attention_items.map((item) => `- ${item.id} · ${item.name}：${item.review_status}${item.http_status ? ` / HTTP ${item.http_status}` : ''}${item.resolution ? ` · 已处置：${item.resolution.note}` : ''}`).join('\n')
    : '- 无';
  const markdown = `# 机会坐标内容复核周报\n\n` +
    `生成时间：${generatedAt}\n\n` +
    `快照时间：${snapshot.snapshot_at}\n\n` +
    `## 执行摘要\n\n` +
    `- 已筛选 ${snapshot.population.screened} 条。公开 ${snapshot.population.unique_total} 条，含机会 ${snapshot.population.opportunities} 项和避坑 ${snapshot.population.risks} 条。首页精选 ${snapshot.population.featured} 项。\n` +
    `- 本轮队列：${review.full_queue_size} 条；实际复核 ${review.reviewed_count} 条；可达 ${gate.metrics.reachable_count} 条。\n` +
    `- 内容变化：${review.changed} 条；需人工处置：${gate.blockingItems.length} 条；已处置 ${gate.decisions.length} 条；未处置 ${gate.unresolvedBlockingItems.length} 条。\n` +
    `- 覆盖局限：${gate.coverageLimitationCount} 条访问受限、限流或读取失败（占比 ${(gate.metrics.limitation_ratio * 100).toFixed(1)}%）；读取失败不等于机会关闭。\n` +
    `- 发布门状态：**${gate.state}**。${gate.reason}\n\n` +
    `## 复核状态\n\n| 状态 | 数量 |\n|---|---:|\n${statusRows}\n\n` +
    `## 需要关注\n\n${attentionRows}\n\n` +
    `## 安全与发布边界\n\n` +
    `本报告仅供内部内容维护，不是访问量统计。读取失败不等于机会关闭；报告不会修改机会记录，也不会自动提交 Git、保存 Sites 版本或部署生产站点。\n`;

  if (write) {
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
  }

  if (strict && gate.state !== 'candidate') {
    process.exitCode = 1;
  }

  return report;
}

const isEntry = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntry) {
  const strict = process.argv.includes('--strict');
  buildMonitoringReport({ write: true, strict });
}

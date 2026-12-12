import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const siteRoot = path.resolve(scriptDir, '..');
const auditRoot = process.env.AUDIT_ROOT
  ? path.resolve(process.env.AUDIT_ROOT)
  : path.resolve(siteRoot, '../research/resource-audit-2026-08-29');
const auditOutput = path.join(auditRoot, 'output');
const dataRoot = path.join(siteRoot, 'app/data');
for (const name of ['verified-opportunities.jsonl','watchlist.jsonl','final-summary.json']) {
  if (!fs.existsSync(path.join(auditOutput, name))) {
    throw new Error('缺少 2026-08-29 原始资料 ' + name + '。请设置 AUDIT_ROOT 指向含 output 的目录，或用 npm run data:build 从仓库数据重建。');
  }
}

function readJson(fileName) {
  return JSON.parse(fs.readFileSync(path.join(dataRoot, fileName), 'utf8'));
}

function readJsonl(fileName) {
  const body = fs.readFileSync(path.join(auditOutput, fileName), 'utf8').trim();
  return body ? body.split(/\r?\n/).map((line) => JSON.parse(line)) : [];
}

function writeJson(fileName, value) {
  fs.writeFileSync(path.join(dataRoot, fileName), `${JSON.stringify(value, null, 2)}\n`);
}

function cleanWatchNote(value) {
  const note = String(value ?? '').trim();
  if (!note || ['{}', '[]', '0', 'null', 'undefined', 'not_found'].includes(note)) {
    return '当前证据不足以进入正式机会库。';
  }
  return note;
}

const statusMap = {
  application_required: 'rolling',
  open_or_rolling: 'open',
  open: 'open',
  rolling: 'rolling',
  closed: 'closed',
  waitlist: 'waitlist',
  login_required: 'login_required',
  unclear: 'unclear',
};

const watchStatusLabels = {
  job_channel_unconfirmed: '招聘入口未确认',
  careers_page_without_supply_signal: '招聘页无当前岗位信号',
  career_link_not_found: '未找到官方招聘页',
  network_or_parse_error: '网络或解析失败',
  needs_fallback_or_current_supply: '待补验当前供应',
  source_job_link_points_to_other_employer: '链接指向其他雇主',
  careers_page_without_strong_supply_signal: '招聘信号不足',
  employer_domain_redirected_or_rebranded: '品牌已迁移或改名',
  career_page_unread: '招聘页正文未读',
  program_page_without_current_apply_signal: '项目页无当前申请信号',
  watchlist: '公开任务为 0，继续观察',
};

const watchNextSteps = {
  job_channel_unconfirmed: '从机构官网重新定位招聘入口，并确认当前是否有可申请岗位。',
  careers_page_without_supply_signal: '等待官网出现明确岗位、申请按钮或正在招聘的正文信号。',
  career_link_not_found: '补查官网导航、ATS 页面和官方社交账号中的招聘入口。',
  network_or_parse_error: '改用浏览器或备用网络重新读取正文，再决定是否入库。',
  needs_fallback_or_current_supply: '补读页面正文并确认当前机会数量、申请入口和截止时间。',
  source_job_link_points_to_other_employer: '找到该机构自己的官方招聘页，避免使用错配链接。',
  careers_page_without_strong_supply_signal: '确认页面是否列出真实岗位，而不是仅有雇主介绍或人才库。',
  employer_domain_redirected_or_rebranded: '核实新品牌、并购关系与当前招聘主体后再归档。',
  career_page_unread: '完整读取招聘页正文，记录岗位、资格和申请入口。',
  program_page_without_current_apply_signal: '等待新一轮申请开放或找到当前申请公告。',
  watchlist: '继续监测公开任务列表；出现可领取任务后重新核验资格与付款。',
};

const quadrantCategory = {
  human_cn: '真人国内',
  human_global: '真人国外',
  agent_cn: 'Agent 国内',
  agent_global: 'Agent 国外',
};

const overridesPayload = fs.existsSync(path.join(dataRoot, 'manual-overrides.json'))
  ? readJson('manual-overrides.json')
  : { overrides: {} };
const manualOverrides = overridesPayload.overrides ?? {};

const existingWatchlist = fs.existsSync(path.join(dataRoot, 'audit-watchlist.json'))
  ? readJson('audit-watchlist.json')
  : [];
const existingObsIdByUrl = new Map(existingWatchlist.map((item) => [item.url, item.id]));
let nextObsNumeric = existingWatchlist.reduce((max, item) => {
  const match = /^OBS-(\d+)$/.exec(String(item.id ?? ''));
  return match ? Math.max(max, Number(match[1])) : max;
}, 0);

const existingFeatured = fs.existsSync(path.join(dataRoot, 'audit-featured.json'))
  ? readJson('audit-featured.json')
  : [];
const existingFeaturedIds = new Set(existingFeatured.map((item) => item.id));

const verified = readJsonl('verified-opportunities.jsonl').map((item) => {
  const override = manualOverrides[item.id] ?? {};
  const merged = {
    ...item,
    status: statusMap[item.status] ?? 'unclear',
    recommendation: ['priority', 'watch', 'avoid'].includes(item.recommendation) ? item.recommendation : 'watch',
    source_batch: 'resource-audit-2026-08-29',
    collection_tier: existingFeaturedIds.has(item.id) || item.confidence === 'A' ? 'featured' : 'index',
    ...override,
  };
  return merged;
});

const featured = verified.filter((item) => item.collection_tier === 'featured');
const index = verified.filter((item) => item.collection_tier === 'index');

const watchlist = readJsonl('watchlist.jsonl').map((item) => {
  let id = existingObsIdByUrl.get(item.url);
  if (!id) {
    nextObsNumeric += 1;
    id = `OBS-${String(nextObsNumeric).padStart(3, '0')}`;
    existingObsIdByUrl.set(item.url, id);
  }
  const override = manualOverrides[id] ?? {};
  return {
    id,
    category: item.category ?? quadrantCategory[item.quadrant] ?? '真人国外',
    name: item.name,
    url: item.url,
    observation_status: item.status,
    status_label: watchStatusLabels[item.status] ?? '待进一步核验',
    source_record_ids: item.source_record_ids ?? [],
    evidence_urls: item.evidence_urls?.length ? item.evidence_urls : [item.url],
    notes: cleanWatchNote(item.notes),
    next_step: watchNextSteps[item.status] ?? '补充官方正文证据后重新评估。',
    last_checked: item.last_checked ?? '2026-08-29',
    source_batch: 'resource-audit-2026-08-29',
    ...override,
  };
});

const sourceSummary = JSON.parse(fs.readFileSync(path.join(auditOutput, 'final-summary.json'), 'utf8'));
const summary = {
  audit_date: sourceSummary.audit_date,
  total_classified_records: sourceSummary.scope.total_classified_records,
  existing_verified: 136,
  new_verified: verified.length,
  verified_library: 136 + verified.length,
  featured: featured.length,
  index: index.length,
  watchlist: watchlist.length,
  existing_matches_excluded: sourceSummary.existing_136_matches,
  new_quadrants: sourceSummary.quadrant_counts,
  important_negative_findings: sourceSummary.important_negative_findings,
  source_report: '../research/resource-audit-2026-08-29/REPORT.md',
};

writeJson('audit-featured.json', featured);
writeJson('audit-index.json', index);
writeJson('audit-watchlist.json', watchlist);
writeJson('audit-summary.json', summary);

console.log(`Synced ${featured.length} featured, ${index.length} index, and ${watchlist.length} watchlist records (manual overrides preserved).`);

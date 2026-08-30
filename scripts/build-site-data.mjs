import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const siteRoot = path.resolve(scriptDir, '..');
const sourceRoot = path.join(siteRoot, 'app/data');
const publicRoot = path.join(siteRoot, 'public/data');
const referenceDateText = process.env.OPPORTUNITY_REFERENCE_DATE
  || new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date());
const referenceDate = new Date(`${referenceDateText}T00:00:00+08:00`);

const categorySlugs = {
  '真人国内': 'human-cn',
  '真人国外': 'human-global',
  'Agent 国内': 'agent-cn',
  'Agent 国外': 'agent-global',
};

const sourceFiles = {
  legacy: ['human-cn.json', 'human-global.json', 'agent-cn.json', 'agent-global.json'],
  featured: ['audit-featured.json'],
  index: ['audit-index.json'],
  watchlist: ['audit-watchlist.json'],
};

function readJson(fileName) {
  return JSON.parse(fs.readFileSync(path.join(sourceRoot, fileName), 'utf8'));
}

function writeJson(targetPath, value) {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  fs.writeFileSync(targetPath, `${JSON.stringify(value, null, 2)}\n`);
}

function joinedText(item) {
  return [
    item.name,
    item.opportunity_type,
    item.current_supply,
    item.fees_payout,
    item.notes,
    item.automation_api,
    item.ai_policy,
    item.identity_requirements,
  ].filter(Boolean).join(' ').toLocaleLowerCase('zh-CN');
}

function classifyOpportunityType(item) {
  const text = joinedText(item);
  if (item.category.startsWith('Agent')) return 'Agent 市场与协议';
  if (/affiliate|revenue share|commission|联盟|佣金|分成/.test(text)) return '联盟与分成';
  if (/relocat|tax credit|resident|搬迁|迁居|税收抵免/.test(text)) return '搬迁与税务';
  if (/accelerator|fellowship|grant|incubator|资助|加速器|孵化/.test(text)) return '资助与加速器';
  if (/hackathon|competition|challenge|contest|竞赛|比赛|挑战/.test(text)) return '竞赛与挑战';
  if (/bounty|reward|赏金|悬赏/.test(text)) return '赏金与任务';
  if (/freelance|contract|project market|marketplace|接单|自由职业|项目制/.test(text)) return '自由职业与接单';
  if (/job|career|recruit|employer|position|职位|招聘|工作/.test(text)) return '职位与雇主招聘';
  return '其他机会';
}

function classifyIncomeModel(item) {
  const text = joinedText(item);
  if (/affiliate|commission|revenue share|佣金|分成|%/.test(text)) return '佣金分成';
  if (/relocat|tax credit|refundable credit|搬迁|税收抵免|补贴/.test(text)) return '补贴与抵免';
  if (/grant|fellowship|accelerator|award|prize|bonus|资助|奖金|奖励/.test(text)) return '奖金与资助';
  if (/bounty|freelance|contract|project|task|赏金|接单|项目|任务/.test(text)) return '项目报酬';
  if (/salary|hourly|wage|pay range|工资|时薪|薪资/.test(text)) return '工资或时薪';
  return '未说明';
}

function classifyChinaAccess(item) {
  if (item.category.endsWith('国内')) return '可参与';
  const text = String(item.china_eligibility ?? '').toLocaleLowerCase('zh-CN');
  const excluded = /不接受中国|中国不可|排除中国|不支持中国|不适用于.{0,12}中国|us legal resident|u\.s\. legal resident|maine residency|美国工作授权|美国身份|须满足美国|仅限(?:美国|加拿大|欧洲|英国|澳洲)/;
  if (excluded.test(text)) return '不可参与';
  if (/中国|大陆|全球|中文|不限地区|任何人|worldwide|anyone|地区限制未/.test(text)) return '可参与';
  return '需核验';
}

function classifyFeeModel(item) {
  const text = String(item.fees_payout ?? '').toLocaleLowerCase('zh-CN');
  if (/免费|不收费|零押金|零抽成|无前置费用|无需[^，。；]*费|no (?:upfront )?fee|free to/.test(text)) return '无前置费用';
  if (/(?:报名费|押金|前置费用|subscription fee|application fee)/.test(text)) return '可能收费';
  return '未说明';
}

function classifyAutomation(item) {
  const automation = String(item.automation_api ?? '').toLocaleLowerCase('zh-CN');
  const text = joinedText(item);
  if (!/not_found|未找到|未说明/.test(automation) && /api|mcp|webhook|sdk|automation|自动化/.test(automation)) return 'API / MCP 可用';
  if (item.category.startsWith('Agent')) return 'Agent 可执行';
  if (/\bai\b|agent|automation|workflow|n8n|自动化|智能体/.test(text)) return 'Agent 可辅助';
  if (/面试|工作许可|本人|实名|kyc|interview|application/.test(text)) return '仅真人流程';
  return '未说明';
}

function freshnessFor(lastChecked) {
  const checked = new Date(`${lastChecked}T00:00:00+08:00`);
  const days = Math.max(0, Math.floor((referenceDate.getTime() - checked.getTime()) / 86400000));
  if (days <= 30) return { freshness: 'fresh', freshness_label: '新鲜', age_days: days };
  if (days <= 60) return { freshness: 'due', freshness_label: '待复核', age_days: days };
  return { freshness: 'stale', freshness_label: '已陈旧', age_days: days };
}

function enrichOpportunity(item) {
  return {
    ...item,
    facet_type: classifyOpportunityType(item),
    income_model: classifyIncomeModel(item),
    china_access: classifyChinaAccess(item),
    fee_model: classifyFeeModel(item),
    automation_level: classifyAutomation(item),
    ...freshnessFor(item.last_checked),
    derived_facets_version: `${referenceDateText}-v1`,
  };
}

function enrichObservation(item) {
  return {
    ...item,
    ...freshnessFor(item.last_checked),
    derived_facets_version: `${referenceDateText}-v1`,
  };
}

function payoutClarityScore(item) {
  const text = String(item.fees_payout ?? '').toLocaleLowerCase('zh-CN');
  if (/not_found|未找到明确|未说明/.test(text)) return 0;
  if (/\d|%|usd|eur|cny|人民币|美元|欧元|工资|时薪|佣金|奖金/.test(text)) return 15;
  return 8;
}

function scoreFeatured(item) {
  const breakdown = {
    evidence: item.confidence === 'A' ? 25 : item.confidence === 'B' ? 16 : 8,
    supply: item.status === 'open' ? 20 : item.status === 'rolling' ? 17 : 6,
    china: item.china_access === '可参与' ? 15 : item.china_access === '需核验' ? 7 : 0,
    payout: payoutClarityScore(item),
    cost: item.fee_model === '无前置费用' ? 10 : item.fee_model === '未说明' ? 5 : 0,
    automation: item.automation_level === 'API / MCP 可用' || item.automation_level === 'Agent 可执行'
      ? 10
      : item.automation_level === 'Agent 可辅助'
        ? 7
        : item.automation_level === '仅真人流程'
          ? 2
          : 3,
    risk: item.notes && item.notes !== 'not_found' ? 5 : 2,
  };
  const score = Object.values(breakdown).reduce((sum, value) => sum + value, 0);
  const strengths = [];
  if (breakdown.supply >= 17) strengths.push('当前入口明确');
  if (breakdown.china === 15) strengths.push('中国参与信号较强');
  if (breakdown.payout === 15) strengths.push('收益规则较清楚');
  if (breakdown.automation >= 7) strengths.push('适合 AI 或自动化能力');
  if (breakdown.cost === 10) strengths.push('无明确前置费用');
  return { score, breakdown, reason: strengths.slice(0, 3).join('、') || '官方证据完整，适合进一步评估' };
}

function splitByCategory(records) {
  return Object.fromEntries(Object.keys(categorySlugs).map((category) => [category, records.filter((item) => item.category === category)]));
}

function writeView(view, groups) {
  for (const [category, slug] of Object.entries(categorySlugs)) {
    writeJson(path.join(publicRoot, view, `${slug}.json`), groups[category]);
  }
}

const legacy = sourceFiles.legacy.flatMap(readJson).map(enrichOpportunity);
let featured = sourceFiles.featured.flatMap(readJson).map(enrichOpportunity);
const index = sourceFiles.index.flatMap(readJson).map(enrichOpportunity);
const watchlist = sourceFiles.watchlist.flatMap(readJson).map(enrichObservation);

const scoredFeatured = featured
  .map((item) => ({ item, ranking: scoreFeatured(item) }))
  .sort((a, b) => b.ranking.score - a.ranking.score || a.item.name.localeCompare(b.item.name, 'zh-CN'));

featured = scoredFeatured.map(({ item, ranking }, position) => ({
  ...item,
  decision_score: ranking.score,
  score_breakdown: ranking.breakdown,
  top10_reason: ranking.reason,
  top10_rank: position < 10 ? position + 1 : null,
}));

const library = [...legacy, ...featured, ...index];
const top10 = featured.filter((item) => item.top10_rank).sort((a, b) => a.top10_rank - b.top10_rank);
const views = {
  library: splitByCategory(library),
  featured: splitByCategory(featured),
  index: splitByCategory(index),
  watchlist: splitByCategory(watchlist),
};

for (const [view, groups] of Object.entries(views)) writeView(view, groups);
writeJson(path.join(publicRoot, 'top10.json'), top10);

const counts = Object.fromEntries(Object.entries(views).map(([view, groups]) => [
  view,
  Object.fromEntries(Object.entries(groups).map(([category, records]) => [category, records.length])),
]));

const manifest = {
  generated_at: `${referenceDateText}T00:00:00+08:00`,
  data_version: `${referenceDateText}-v1`,
  page_size: 30,
  totals: {
    library: library.length,
    featured: featured.length,
    index: index.length,
    watchlist: watchlist.length,
    top10: top10.length,
  },
  counts,
  facet_options: {
    type: [...new Set(library.map((item) => item.facet_type))].sort((a, b) => a.localeCompare(b, 'zh-CN')),
    income: [...new Set(library.map((item) => item.income_model))].sort((a, b) => a.localeCompare(b, 'zh-CN')),
    automation: [...new Set(library.map((item) => item.automation_level))].sort((a, b) => a.localeCompare(b, 'zh-CN')),
    freshness: ['新鲜', '待复核', '已陈旧'],
    observation_status: [...new Set(watchlist.map((item) => item.status_label))].sort((a, b) => a.localeCompare(b, 'zh-CN')),
  },
};

writeJson(path.join(publicRoot, 'manifest.json'), manifest);

console.log(JSON.stringify({
  totals: manifest.totals,
  counts,
  top10: top10.map((item) => ({ rank: item.top10_rank, name: item.name, score: item.decision_score })),
}, null, 2));

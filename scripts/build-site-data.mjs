import { reviewCases } from './verified-cases.mjs';
import { cleanLiveUpdate, cleanRecord } from './public-record.mjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const siteRoot = path.resolve(scriptDir, '..');
const sourceRoot = path.join(siteRoot, 'app/data');
const publicRoot = path.join(siteRoot, 'public/data');

const categorySlugs = {
  '真人国内': 'human-cn',
  '真人国外': 'human-global',
  'Agent 国内': 'agent-cn',
  'Agent 国外': 'agent-global',
};

const sourceFiles = {
  humanLegacy: ['human-cn.json', 'human-global.json'],
  agentLegacy: ['agent-cn.json', 'agent-global.json'],
  agentNew: ['agent-channels-2026-12.json'],
  featured: ['audit-featured.json'],
  index: ['audit-index.json'],
  watchlist: ['audit-watchlist.json'],
};

const CN_INDIVIDUAL_RAILS = new Set([
  '支付宝实时直达',
  '国内银行/微信合规',
  'PayPal/电汇可行',
]);

export function resolveReferenceDate(overrideDate = process.env.OPPORTUNITY_REFERENCE_DATE) {
  const dateText = overrideDate || new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date());
  if (!isValidIsoDate(dateText)) {
    throw new Error(`Invalid OPPORTUNITY_REFERENCE_DATE: ${dateText}`);
  }
  return {
    referenceDateText: dateText,
    referenceDate: new Date(`${dateText}T00:00:00+08:00`),
  };
}

export function isValidIsoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function readJson(fileName) {
  return JSON.parse(fs.readFileSync(path.join(sourceRoot, fileName), 'utf8'));
}

function readOptionalOverrides(fileName) {
  const fullPath = path.join(sourceRoot, fileName);
  if (!fs.existsSync(fullPath)) return {};
  return JSON.parse(fs.readFileSync(fullPath, 'utf8')).overrides ?? {};
}

function readOptionalArray(fileName) {
  const fullPath = path.join(sourceRoot, fileName);
  if (!fs.existsSync(fullPath)) return [];
  const data = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  return Array.isArray(data) ? data : [];
}

// Only reviewed events may change the public feed.
export function buildLiveUpdates({ referenceDateText, manualUpdates = [] }) {
  return manualUpdates.filter((e) => e && isValidIsoDate(e.date) && e.date <= referenceDateText)
    .map((e) => cleanLiveUpdate({ ...e, source: 'manual' }))
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id))
    .slice(0, 24);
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

export function classifyOpportunityType(item) {
  if (item.opportunity_type && /按次|订阅|悬赏|微工具|分发/.test(item.opportunity_type) && item.category?.startsWith('Agent')) {
    return item.opportunity_type;
  }
  const text = joinedText(item);
  if (item.category?.startsWith('Agent')) return 'Agent 市场与协议';
  if (/affiliate|revenue share|commission|联盟|佣金|分成/.test(text)) return '联盟与分成';
  if (/relocat|tax credit|resident|搬迁|迁居|税收抵免/.test(text)) return '搬迁与税务';
  if (/accelerator|fellowship|grant|incubator|资助|加速器|孵化/.test(text)) return '资助与加速器';
  if (/hackathon|competition|challenge|contest|竞赛|比赛|挑战/.test(text)) return '竞赛与挑战';
  if (/bounty|reward|赏金|悬赏/.test(text)) return '赏金与任务';
  if (/freelance|contract|project market|marketplace|接单|自由职业|项目制/.test(text)) return '自由职业与接单';
  if (/job|career|recruit|employer|position|职位|招聘|工作/.test(text)) return '职位与雇主招聘';
  return '其他机会';
}

export function classifyIncomeModel(item) {
  if (item.income_model) return item.income_model;
  const rawFees = String(item.fees_payout ?? '')
    .replace(/工资、合同、平台费用或奖金以具体条目为准/g, '')
    .replace(/not_found/gi, '')
    .toLocaleLowerCase('zh-CN');
  const rawType = String(item.opportunity_type ?? '').toLocaleLowerCase('zh-CN');
  const combined = `${rawType} ${rawFees}`.trim();

  if (/职位板|雇主招聘|招聘页|职位|招聘|salary|hourly|wage|pay range|工资|时薪|薪资/.test(combined)) return '工资或时薪';
  if (/affiliate|commission|revenue share|联盟|佣金|分成/.test(combined)) return '佣金分成';
  if (/relocat|tax credit|refundable credit|搬迁|税收抵免|补贴/.test(combined)) return '补贴与抵免';
  if (/grant|fellowship|accelerator|award|prize|bonus|资助|奖金|奖励/.test(combined)) return '奖金与资助';
  if (/bounty|freelance|contract|project|task|赏金|接单|项目|任务/.test(combined)) return '项目报酬';
  return '未说明';
}

export function classifyChinaAccess(item) {
  if (/^(payment_blocked|not_recruited|not_eligible\w*)(；|$)/i.test(item.china_eligibility ?? '')) return '不可参与';
  if (/^(listing_dependent|listing_or_program_dependent|eligible_in_principle_but_unconfirmed|not_found)(；|$)/i.test(item.china_eligibility ?? '')) return '需核验';
  if (item.china_access && ['可参与', '不可参与', '需核验'].includes(item.china_access)) {
    return item.china_access;
  }
  const text = String(item.china_eligibility ?? '').toLocaleLowerCase('zh-CN');
  const excluded = /不接受中国|中国不可|排除中国|不支持中国|不适用于.{0,12}中国|us legal resident|u\.s\. legal resident|maine residency|美国工作授权|美国身份|须满足美国|仅限(?:美国|加拿大|欧洲|英国|澳洲)/;
  if (excluded.test(text)) return '不可参与';

  const requiresCheck = /须逐条核对|listing_or_program_dependent|未验证|未找到|未公开确认|未确认|是否可直接|以签约结果为准|受.{0,12}影响|unknown|not_found|按单项|仅企业|仅限企业|不接受普通个人|法人主体/;
  if (requiresCheck.test(text)) return '需核验';

  if (item.category?.endsWith('国内')) return '可参与';
  if (/中国|大陆|全球|中文|不限地区|任何人|worldwide|anyone/.test(text)) return '可参与';
  return '需核验';
}

export function classifyFeeModel(item) {
  if (item.fee_model && ['无前置费用', '可能收费', '未说明'].includes(item.fee_model)) {
    return item.fee_model;
  }
  const text = String(item.fees_payout ?? '').toLocaleLowerCase('zh-CN');
  if (/免费|不收费|零押金|零抽成|无前置费用|无需[^，。；]*费|no (?:upfront )?fee|free to/.test(text)) return '无前置费用';
  if (/(?:报名费|押金|前置费用|subscription fee|application fee)/.test(text)) return '可能收费';
  return '未说明';
}

export function classifyAutomation(item) {
  if (item.automation_level) return item.automation_level;
  const automation = String(item.automation_api ?? '').toLocaleLowerCase('zh-CN');
  const text = joinedText(item);
  const negativeApi = /no autonomous|without.{0,20}api|未找到.{0,16}api|无公开.{0,16}api|未核实|不得自动|not_found|未找到|未说明/;
  if (!negativeApi.test(automation) && /\b(api|mcp|webhook|sdk)\b|automation|自动化/.test(automation)) {
    return 'API / MCP 可用';
  }
  if (/不得自动|禁止自动|严禁自动/.test(automation)) {
    return 'Agent 可辅助';
  }
  if (item.category?.startsWith('Agent') && item.status !== 'closed') return 'Agent 可执行';
  if (/\bai\b|agent|automation|workflow|n8n|自动化|智能体/.test(text)) return 'Agent 可辅助';
  if (/面试|工作许可|本人|实名|kyc|interview|application/.test(text)) return '仅真人流程';
  return '未说明';
}

export function freshnessFor(lastChecked, referenceDate) {
  if (!isValidIsoDate(lastChecked)) {
    return { freshness: 'stale', freshness_label: '已陈旧', age_days: 9999 };
  }
  const checked = new Date(`${lastChecked}T00:00:00+08:00`);
  const diffDays = Math.floor((referenceDate.getTime() - checked.getTime()) / 86400000);
  const ageDays = Math.max(0, diffDays);
  if (ageDays <= 30) return { freshness: 'fresh', freshness_label: '新鲜', age_days: ageDays };
  if (ageDays <= 60) return { freshness: 'due', freshness_label: '待复核', age_days: ageDays };
  return { freshness: 'stale', freshness_label: '已陈旧', age_days: ageDays };
}

function defaultAgentParadigm(item) {
  if (item.monetization_paradigm) return item.monetization_paradigm;
  const text = joinedText(item);
  if (/mcp|skill|api|sdk|marketplace|publish|商店/.test(text) && !/hackathon|黑客松|大赛|比赛/.test(text)) {
    return 'Skill / MCP / API 按次与订阅';
  }
  if (/分发|内容|广告|小程序|小游戏|激励/.test(text)) {
    return '自动化内容与微应用';
  }
  return 'Agent 任务与悬赏';
}

export function enrichOpportunity(item, referenceDate, { isAgent = false } = {}) {
  const base = { ...item };
  const chinaAccess = classifyChinaAccess(base);
  const incomeModel = classifyIncomeModel(base);
  const feeModel = classifyFeeModel(base);
  const automationLevel = classifyAutomation(base);
  const facetType = classifyOpportunityType(base);
  const freshnessInfo = freshnessFor(base.last_checked, referenceDate);
  const cleaned = cleanRecord(base);
  const accessImpaired = ['dead_or_closed', 'sunset_notice', 'redirected'].includes(cleaned.access_result ?? '');
  const recommendation =
    (chinaAccess === '不可参与' || accessImpaired) && cleaned.recommendation === 'priority'
      ? 'watch'
      : cleaned.recommendation;
  const reachable = cleaned.access_result === 'dead_or_closed' ? 'no' : cleaned.reachable;

  if (!isAgent) {
    return {
      ...cleaned,
      reachable,
      recommendation,
      is_agent_radar: false,
      money_direction: base.money_direction ?? 'income',
      monetization_paradigm: base.monetization_paradigm ?? '真人参考',
      facet_type: facetType,
      income_model: incomeModel,
      china_access: chinaAccess,
      fee_model: feeModel,
      automation_level: automationLevel,
      ...freshnessInfo,
      derived_facets_version: `${freshnessInfo.freshness}-${base.last_checked}`,
    };
  }

  let lifecycleStage = base.lifecycle_stage;
  let lifecycleReason = base.lifecycle_reason;
  let liquiditySignal = base.liquidity_signal;
  let payoutRailCn = base.payout_rail_cn;
  let automationRole = base.agent_automation_role;

  if (!lifecycleStage) {
    if (base.status === 'closed') {
      lifecycleStage = 'S5';
      lifecycleReason = lifecycleReason ?? 'campaign_ended';
      liquiditySignal = liquiditySignal ?? '已停服/失效';
    } else {
      lifecycleStage = 'pending_review';
      lifecycleReason = lifecycleReason ?? 'pending_live_verification';
    }
  }

  return {
    ...cleaned,
    reachable,
    recommendation,
    route_id: base.route_id ?? String(base.id).toLowerCase(),
    is_agent_radar: true,
    lifecycle_stage: lifecycleStage,
    lifecycle_reason: lifecycleReason ?? 'pending_live_verification',
    money_direction: base.money_direction ?? 'income',
    monetization_paradigm: defaultAgentParadigm(base),
    payout_rail_cn: payoutRailCn ?? '待核验',
    liquidity_signal: liquiditySignal ?? '待核验',
    agent_automation_role: automationRole ?? (base.status === 'closed' ? '半自动接单需人审' : '待核验'),
    facet_type: facetType,
    income_model: incomeModel,
    china_access: chinaAccess,
    fee_model: feeModel,
    automation_level: automationLevel,
    ...freshnessInfo,
    derived_facets_version: `${freshnessInfo.freshness}-${base.last_checked}`,
  };
}

export function enrichObservation(item, referenceDate) {
  return {
    ...cleanRecord(item),
    ...freshnessFor(item.last_checked, referenceDate),
    derived_facets_version: `${item.last_checked}-v2`,
  };
}

export function isTop10Eligible(item) {
  return Boolean(
    item
    && item.is_agent_radar === true
    && item.money_direction === 'income'
    && item.lifecycle_stage === 'S1'
    && !['dead_or_closed','sunset_notice','redirected'].includes(item.access_result)
    && item.freshness === 'fresh' && item.last_checked === item.policy_checked_at
    && isValidIsoDate(item.policy_checked_at) && item.evidence_level >= 2
    && item.confidence === 'A' && item.china_access === '可参与'
    && ['rolling','open'].includes(item.status) && !item.sunset_at
    && item.recommendation === 'priority'
    && /^https:\/\//.test(item.policy_url) && item.evidence_urls?.includes(item.policy_url)
    && CN_INDIVIDUAL_RAILS.has(item.payout_rail_cn)
    && Array.isArray(item.evidence_urls)
    && item.evidence_urls.length > 0,
  );
}

export function scoreAgentCandidate(item) {
  // Coverage of documented facts. No weight for estimated traffic or ease of earning.
  const breakdown = {
    evidence: item.policy_url && item.evidence_urls?.includes(item.policy_url) ? 25 : 0,
    payout: item.evidence_level >= 5 ? 25 : 0,
    liquidity: item.evidence_level >= 4 ? 20 : 0,
    automation: item.evidence_level >= 3 ? 20 : 0,
    risk: item.fee_model !== '未说明' && item.fee_model ? 10 : 0,
  };
  const score = Object.values(breakdown).reduce((sum, v) => sum + v, 0);
  return {score, breakdown, reason: '证据完整度 · 仅按有记录的项目计分，不预测收益'};
}

export function buildTop10(agentRadar) {
  const eligible = agentRadar.filter(isTop10Eligible);
  const scored = eligible
    .map((item) => ({ item, ranking: scoreAgentCandidate(item) }))
    .sort((a, b) => b.ranking.score - a.ranking.score || a.item.id.localeCompare(b.item.id, 'en'));

  const picked = [];
  const seenRoutes = new Set();
  for (const entry of scored) {
    const routeKey = entry.item.route_id ?? entry.item.id;
    if (seenRoutes.has(routeKey)) continue;
    seenRoutes.add(routeKey);
    picked.push(entry);
    if (picked.length >= 10) break;
  }

  return picked.map(({ item, ranking }, idx) => ({
    ...item,
    decision_score: ranking.score,
    score_breakdown: ranking.breakdown,
    top10_reason: ranking.reason,
    top10_rank: idx + 1,
  }));
}

function splitByCategory(records) {
  return Object.fromEntries(
    Object.keys(categorySlugs).map((category) => [
      category,
      records.filter((item) => item.category === category),
    ]),
  );
}

function countBy(records, getter) {
  return records.reduce((acc, item) => {
    const key = getter(item);
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {});
}

function writeJsonFile(targetPath, value) {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  fs.writeFileSync(targetPath, `${JSON.stringify(value, null, 2)}\n`);
}

function syncDirectoryAtomic(stageDir, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  const backupDir = `${destDir}.bak-${process.pid}`;
  if (fs.existsSync(backupDir)) fs.rmSync(backupDir, { recursive: true, force: true });

  const stageEntries = fs.readdirSync(stageDir);
  for (const entry of stageEntries) {
    const src = path.join(stageDir, entry);
    const dst = path.join(destDir, entry);
    if (fs.existsSync(dst)) fs.rmSync(dst, { recursive: true, force: true });
    fs.renameSync(src, dst);
  }
  fs.rmSync(stageDir, { recursive: true, force: true });
}

export function computeContentHash({ agentRadar, library, watchlist, top10, liveUpdates, verifiedCases }) {
  const byId = (items) => [...items].sort((a, b) => String(a?.id ?? '').localeCompare(String(b?.id ?? ''), 'en'));
  return crypto
    .createHash('sha256')
    .update(JSON.stringify({
      agentRadar,
      library: byId(library),
      watchlist: byId(watchlist),
      top10,
      liveUpdates,
      verifiedCases,
    }))
    .digest('hex')
    .slice(0, 16);
}

export function buildSiteData() {
  const { referenceDateText, referenceDate } = resolveReferenceDate();
  const liveCheckOverrides = readOptionalOverrides('live-check-overrides.json');
  const manualOverrides = readOptionalOverrides('manual-overrides.json');
  const agentOverrides = readOptionalOverrides('agent-lifecycle-overrides.json');

  // Legacy live overrides contain access dates, never evidence of a transaction.
  const mergeRecord = (item, extra = {}) => {
    const { last_checked: legacyAccess, access_checked_at, access_result, ...legacy } = liveCheckOverrides[item.id] ?? {};
    delete legacy.policy_access_checked_at;
    delete legacy.policy_access_result;
    delete legacy.policy_content_hash;
    delete legacy.redirected_domain;
    delete legacy.expiry_warned_for;
    const merged = {...item, ...legacy, ...manualOverrides[item.id], ...extra};
    return {
      ...merged,
      evidence_level: merged.policy_checked_at && merged.policy_url && merged.evidence_urls?.includes(merged.policy_url)
        ? 2 : (access_result === 'verified_online' || (!access_result && legacyAccess && merged.reachable === 'yes') ? 1 : 0),
      last_checked: merged.policy_checked_at ?? merged.last_checked,
      access_checked_at: access_checked_at ?? legacyAccess ?? null,
      access_result: access_result ?? null,
    };
  };
  const applyManual = (item) => mergeRecord(item);
  const applyAgentAll = (item) => mergeRecord(item, agentOverrides[item.id]);

  const humanLegacy = sourceFiles.humanLegacy.flatMap(readJson).map(applyManual).map((item) => enrichOpportunity(item, referenceDate));
  const featured = sourceFiles.featured.flatMap(readJson).map(applyManual).map((item) => enrichOpportunity(item, referenceDate));
  const index = sourceFiles.index.flatMap(readJson).map(applyManual).map((item) => enrichOpportunity(item, referenceDate));
  const watchlist = sourceFiles.watchlist.flatMap(readJson).map(applyManual).map((item) => enrichObservation(item, referenceDate));

  const agentBase = [
    ...sourceFiles.agentLegacy.flatMap(readJson),
    ...sourceFiles.agentNew.flatMap(readJson),
  ].map(applyAgentAll).map((item) => enrichOpportunity(item, referenceDate, { isAgent: true }));

  const verifiedCases = readJson('verified-cases.json');
  const catalog = [...humanLegacy, ...featured, ...index, ...agentBase];
  const levels = reviewCases(verifiedCases, catalog, referenceDateText);
  for (const item of catalog) {
    if (levels.has(item.id)) item.evidence_level = levels.get(item.id);
  }
  const top10 = buildTop10(agentBase);
  const top10ById = new Map(top10.map((item) => [item.id, item]));

  const agentRadar = agentBase
    .map((item) => {
      const ranked = top10ById.get(item.id);
      if (ranked) return ranked;
      // Only disqualify S1 entries that actually fail eligibility; never overwrite valid S1 entries beyond Top 10 capacity.
      const downgradeInvalidS1 = item.lifecycle_stage === 'S1' && !isTop10Eligible(item);
      return {
        ...item,
        top10_rank: null,
        ...(downgradeInvalidS1 ? { lifecycle_stage: 'pending_review', lifecycle_reason: 'pending_live_verification' } : {}),
      };
    })
    .sort((a, b) => {
      const rankA = a.top10_rank ?? 999;
      const rankB = b.top10_rank ?? 999;
      if (rankA !== rankB) return rankA - rankB;
      const stageOrder = { S1: 0, S2: 1, S3: 2, pending_review: 3, S5: 4 };
      const diff = (stageOrder[a.lifecycle_stage] ?? 9) - (stageOrder[b.lifecycle_stage] ?? 9);
      if (diff !== 0) return diff;
      return a.id.localeCompare(b.id, 'en');
    });

  const humanRecords = [...humanLegacy, ...featured, ...index];
  const library = [...humanRecords, ...agentRadar];

  const primary = new Map(library.map(item => [new URL(item.url).href, item.id]));
  for (const item of watchlist) {
    const linked = primary.get(new URL(item.url).href);
    if (linked) item.related_library_id = linked;
  }

  const views = {
    library: splitByCategory(library),
    featured: splitByCategory(featured),
    index: splitByCategory(index),
    watchlist: splitByCategory(watchlist),
  };

  const lifecycleCounts = {
    S1: agentRadar.filter((item) => item.lifecycle_stage === 'S1' && item.money_direction === 'income').length,
    S2: agentRadar.filter((item) => item.lifecycle_stage === 'S2' && item.money_direction === 'income').length,
    S3: agentRadar.filter((item) => item.lifecycle_stage === 'S3' && item.money_direction === 'income').length,
    S5: agentRadar.filter((item) => item.lifecycle_stage === 'S5').length,
    ended: agentRadar.filter((item) => item.lifecycle_stage === 'S5' && item.lifecycle_reason === 'campaign_ended').length,
    pitfall: agentRadar.filter((item) => item.money_direction === 'spend' || (item.lifecycle_stage === 'S5' && item.lifecycle_reason !== 'campaign_ended')).length,
    watch_all: agentRadar.filter((item) => item.money_direction !== 'spend' && (item.lifecycle_stage === 'S2' || item.lifecycle_stage === 'S3' || item.lifecycle_stage === 'pending_review')).length,
    spend: agentRadar.filter((item) => item.money_direction === 'spend').length,
    pending_review: agentRadar.filter((item) => item.lifecycle_stage === 'pending_review' && item.money_direction === 'income').length,
  };

  const latestChecked = agentRadar
    .map((item) => item.last_checked)
    .filter(isValidIsoDate)
    .sort((a, b) => b.localeCompare(a, 'en'))[0] ?? referenceDateText;

  const counts = {
    verified_cases: verifiedCases.length,
    agent_radar: {
      region: {
        'Agent 国内': agentRadar.filter((item) => item.category === 'Agent 国内').length,
        'Agent 国外': agentRadar.filter((item) => item.category === 'Agent 国外').length,
      },
      paradigm: countBy(agentRadar, (item) => item.monetization_paradigm ?? '未说明'),
      lifecycle: lifecycleCounts,
    },
    library: Object.fromEntries(
      Object.entries(views.library).map(([cat, recs]) => [cat, recs.length]),
    ),
    watchlist: Object.fromEntries(
      Object.entries(views.watchlist).map(([cat, recs]) => [cat, recs.length]),
    ),
  };

  const liveUpdates = buildLiveUpdates({referenceDateText, manualUpdates: readOptionalArray('live-updates-manual.json')});
  const contentHash = computeContentHash({ agentRadar, library, watchlist, top10, liveUpdates, verifiedCases });

  const manifest = {
    generated_at: `${referenceDateText}T00:00:00+08:00`,
    reference_date: referenceDateText,
    latest_checked: latestChecked,
    data_version: `${referenceDateText}-${contentHash.slice(0, 8)}`,
    content_hash: contentHash,
    page_size: 30,
    totals: {
      agent_radar: agentRadar.length,
      top10: top10.length,
      human: humanRecords.length,
      library: library.length,
      watchlist: watchlist.length,
      lifecycle: lifecycleCounts,
    },
    counts,
    facet_options: {
      paradigm: [...new Set(agentRadar.map((item) => item.monetization_paradigm).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-CN')),
      payout_rail_cn: [...new Set(agentRadar.map((item) => item.payout_rail_cn).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-CN')),
      liquidity_signal: [...new Set(agentRadar.map((item) => item.liquidity_signal).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-CN')),
      lifecycle: ['S1', 'S2', 'S3', 'S5', 'pending_review'],
      type: [...new Set(library.map((item) => item.facet_type))].sort((a, b) => a.localeCompare(b, 'zh-CN')),
      income: [...new Set(library.map((item) => item.income_model))].sort((a, b) => a.localeCompare(b, 'zh-CN')),
      automation: [...new Set(library.map((item) => item.automation_level))].sort((a, b) => a.localeCompare(b, 'zh-CN')),
      freshness: ['新鲜', '待复核', '已陈旧'],
      observation_status: [...new Set(watchlist.map((item) => item.status_label))].sort((a, b) => a.localeCompare(b, 'zh-CN')),
    },
  };

  const stageDir = path.join(siteRoot, `.tmp-public-data-${process.pid}`);
  if (fs.existsSync(stageDir)) fs.rmSync(stageDir, { recursive: true, force: true });
  fs.mkdirSync(stageDir, { recursive: true });

  try {
    for (const [view, groups] of Object.entries(views)) {
      for (const [category, slug] of Object.entries(categorySlugs)) {
        writeJsonFile(path.join(stageDir, view, `${slug}.json`), groups[category]);
      }
    }
    writeJsonFile(path.join(stageDir, 'agent-radar.json'), agentRadar);
    writeJsonFile(path.join(stageDir, 'top10.json'), top10);
    writeJsonFile(path.join(stageDir, 'live-updates.json'), liveUpdates);
    writeJsonFile(path.join(stageDir, 'verified-cases.json'), verifiedCases);
    writeJsonFile(path.join(stageDir, 'manifest.json'), manifest);
    syncDirectoryAtomic(stageDir, publicRoot);
    return { manifest, top10, agentRadar, liveUpdates };
  } catch (err) {
    if (fs.existsSync(stageDir)) fs.rmSync(stageDir, { recursive: true, force: true });
    throw err;
  }
}

const isEntry = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntry) {
  const { manifest, top10 } = buildSiteData();
  console.log(JSON.stringify({
    reference_date: manifest.reference_date,
    data_version: manifest.data_version,
    content_hash: manifest.content_hash,
    totals: manifest.totals,
    top10: top10.map((item) => ({
      rank: item.top10_rank,
      id: item.id,
      name: item.name,
      payout: item.payout_rail_cn,
      score: item.decision_score,
    })),
  }, null, 2));
}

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

const AUTO_UPDATE_SUMMARY_BY_REASON = {
  archived: '官网已标注停止更新并归档',
  ssl_error: '网站安全证书失效，当前无法正常打开',
  http_404: '官方入口页面已打不开（404）',
  platform_discontinued: '官方已宣布停止服务',
  non_withdrawable_credits: '实测仅提供内部积分，不能提现成现金',
  zero_tx_shell: '实测接口或页面显示零真实成交，目前处于空壳状态',
  spend_side_platform: '实测属于花钱请人干活的平台，不是赚钱渠道',
  verified_s1: '已核实国内个人可直接收款提现',
  low_liquidity_or_paused: '实测真实单量较少，建议继续观望',
};

function shortTitle(rawName) {
  const trimmed = String(rawName ?? '').trim();
  const m = trimmed.match(/^(.+?)[（(]([^（）()]+)[）)]\s*$/);
  return m && m[1].trim().length >= 2 ? m[1].trim() : trimmed;
}

export function buildLiveUpdates({ agentRadar, referenceDateText, manualUpdates = [] }) {
  const manualList = manualUpdates
    .filter((entry) => entry && entry.id && entry.title && entry.summary && isValidIsoDate(entry.date) && entry.date <= referenceDateText)
    .map((entry) => ({
      ...entry,
      source: 'manual',
    }));

  const coveredTargets = new Set(manualList.map((entry) => entry.target_id).filter(Boolean));
  const candidates = agentRadar
    .filter((item) => (
      !coveredTargets.has(item.id)
      && isValidIsoDate(item.last_checked)
      && item.last_checked <= referenceDateText
      && (
        (item.lifecycle_stage === 'S5' && item.lifecycle_reason !== 'campaign_ended')
        || item.money_direction === 'spend'
        || item.lifecycle_stage === 'S1'
        || item.lifecycle_stage === 'S3'
      )
    ))
    .sort((a, b) => {
      if (a.last_checked !== b.last_checked) return b.last_checked.localeCompare(a.last_checked, 'en');
      return (b.decision_score ?? 0) - (a.decision_score ?? 0);
    });

  const autoList = candidates.map((item) => {
    const reason = item.lifecycle_reason ?? '';
    const kind = item.lifecycle_stage === 'S1'
      ? 'pass'
      : (reason === 'archived' || reason === 'http_404' || reason === 'ssl_error' || reason === 'platform_discontinued')
        ? 'closed'
        : (item.lifecycle_stage === 'S5' || item.money_direction === 'spend')
          ? 'warning'
          : 'watch';
    const summary = AUTO_UPDATE_SUMMARY_BY_REASON[reason] || String(item.current_supply ?? '').slice(0, 84);
    return {
      id: `auto-${item.last_checked}-${item.id}`,
      date: item.last_checked,
      kind,
      target_id: item.id,
      title: shortTitle(item.name),
      summary,
      source: 'auto',
    };
  });

  return [...manualList, ...autoList]
    .sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date, 'en');
      if (a.source !== b.source) return a.source === 'manual' ? -1 : 1;
      return String(a.id).localeCompare(String(b.id), 'en');
    })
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
  if (item.china_access && ['可参与', '不可参与', '需核验'].includes(item.china_access)) {
    return item.china_access;
  }
  const text = String(item.china_eligibility ?? '').toLocaleLowerCase('zh-CN');
  const excluded = /不接受中国|中国不可|排除中国|不支持中国|不适用于.{0,12}中国|us legal resident|u\.s\. legal resident|maine residency|美国工作授权|美国身份|须满足美国|仅限(?:美国|加拿大|欧洲|英国|澳洲)/;
  if (excluded.test(text)) return '不可参与';

  const requiresCheck = /须逐条核对|listing_or_program_dependent|未验证|未找到|受.{0,12}影响|unknown|not_found|按单项|仅企业|仅限企业|不接受普通个人|法人主体/;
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
  const negativeApi = /no autonomous|without.{0,20}api|未找到.{0,16}api|无公开.{0,16}api|not_found|未找到|未说明/;
  if (!negativeApi.test(automation) && /\b(api|mcp|webhook|sdk)\b|automation|自动化/.test(automation)) {
    return 'API / MCP 可用';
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

  if (!isAgent) {
    return {
      ...base,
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
    ...base,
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
    ...item,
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
    && item.freshness !== 'stale'
    && item.status !== 'closed'
    && item.recommendation !== 'avoid'
    && CN_INDIVIDUAL_RAILS.has(item.payout_rail_cn)
    && Array.isArray(item.evidence_urls)
    && item.evidence_urls.length > 0,
  );
}

export function scoreAgentCandidate(item) {
  const payoutPoints = item.payout_rail_cn === '支付宝实时直达'
    ? 25
    : item.payout_rail_cn === '国内银行/微信合规'
      ? 22
      : item.payout_rail_cn === 'PayPal/电汇可行'
        ? 20
        : 0;

  const liquidityPoints = item.liquidity_signal === '成熟自带流量'
    ? 20
    : item.liquidity_signal === '收款基建需自引流'
      ? 14
      : item.liquidity_signal === '低流动性/少量单'
        ? 6
        : 0;

  const automationPoints = item.agent_automation_role === '全自动按次或订阅收款'
    ? 20
    : item.agent_automation_role === 'Agent开发维护+平台结算'
      ? 17
      : item.agent_automation_role === '半自动接单需人审'
        ? 10
        : 0;

  const riskPoints = item.fee_model === '无前置费用'
    ? 10
    : item.fee_model === '未说明'
      ? 6
      : 2;

  const breakdown = {
    evidence: item.confidence === 'A' ? 25 : item.confidence === 'B' ? 16 : 8,
    payout: payoutPoints,
    liquidity: liquidityPoints,
    automation: automationPoints,
    risk: riskPoints,
  };
  const score = Object.values(breakdown).reduce((sum, v) => sum + v, 0);
  const strengths = [];
  if (breakdown.payout >= 20) strengths.push(item.payout_rail_cn);
  if (breakdown.liquidity === 20) strengths.push('自带真实买方流量');
  else if (breakdown.liquidity === 14) strengths.push('收款基建成熟（需自引流）');
  if (breakdown.automation >= 17) strengths.push('支持自动化按次/订阅变现');
  if (breakdown.risk === 10) strengths.push('零前置门槛费');

  return {
    score,
    breakdown,
    reason: strengths.join('、') || 'S1 实测可跑渠道',
  };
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

export function buildSiteData() {
  const { referenceDateText, referenceDate } = resolveReferenceDate();
  const liveCheckOverrides = readOptionalOverrides('live-check-overrides.json');
  const manualOverrides = readOptionalOverrides('manual-overrides.json');
  const agentOverrides = readOptionalOverrides('agent-lifecycle-overrides.json');

  const applyManual = (item) => ({
    ...item,
    ...(liveCheckOverrides[item.id] ?? {}),
    ...(manualOverrides[item.id] ?? {}),
  });
  const applyAgentAll = (item) => ({
    ...item,
    ...(liveCheckOverrides[item.id] ?? {}),
    ...(manualOverrides[item.id] ?? {}),
    ...(agentOverrides[item.id] ?? {}),
  });

  const humanLegacy = sourceFiles.humanLegacy.flatMap(readJson).map(applyManual).map((item) => enrichOpportunity(item, referenceDate));
  const featured = sourceFiles.featured.flatMap(readJson).map(applyManual).map((item) => enrichOpportunity(item, referenceDate));
  const index = sourceFiles.index.flatMap(readJson).map(applyManual).map((item) => enrichOpportunity(item, referenceDate));
  const watchlist = sourceFiles.watchlist.flatMap(readJson).map(applyManual).map((item) => enrichObservation(item, referenceDate));

  const agentBase = [
    ...sourceFiles.agentLegacy.flatMap(readJson),
    ...sourceFiles.agentNew.flatMap(readJson),
  ].map(applyAgentAll).map((item) => enrichOpportunity(item, referenceDate, { isAgent: true }));

  const top10 = buildTop10(agentBase);
  const top10ById = new Map(top10.map((item) => [item.id, item]));

  const agentRadar = agentBase
    .map((item) => top10ById.get(item.id) ?? { ...item, top10_rank: null })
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

  const contentHash = crypto
    .createHash('sha256')
    .update(JSON.stringify({ agentRadar, library, watchlist, top10 }))
    .digest('hex')
    .slice(0, 16);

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
    const liveUpdates = buildLiveUpdates({
      agentRadar,
      referenceDateText,
      manualUpdates: readOptionalArray('live-updates-manual.json'),
    });
    writeJsonFile(path.join(stageDir, 'agent-radar.json'), agentRadar);
    writeJsonFile(path.join(stageDir, 'top10.json'), top10);
    writeJsonFile(path.join(stageDir, 'live-updates.json'), liveUpdates);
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

export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, '') ||
  'https://jihui.fyi';

// Full document navigation also works without the vinext client router.
export const casesPath = '/cases';

export const evidenceLabels = ['证据不足','仅核过网址','已核对公开规则','有入驻凭证','有成交凭证','有到账凭证'] as const;

export type Category = '真人国内' | '真人国外' | 'Agent 国内' | 'Agent 国外';
export type Status = 'open' | 'rolling' | 'closed' | 'waitlist' | 'login_required' | 'unclear';
export type Recommendation = 'priority' | 'watch' | 'avoid';
export type Confidence = 'A' | 'B' | 'C';
export type Freshness = 'fresh' | 'due' | 'stale';
export type ViewMode = 'all' | 'agent' | 'human' | 'risk';
export type SortMode = 'default' | 'latest' | 'confidence' | 'name';

export type LifecycleStage = 'S1' | 'S2' | 'S3' | 'S5' | 'pending_review';
export type MoneyDirection = 'income' | 'spend';
export type LiveUpdateKind = 'pass' | 'warning' | 'closed' | 'watch';

export type LiveUpdateItem = {
  id: string;
  date: string;
  kind: LiveUpdateKind;
  target_id?: string;
  title: string;
  summary: string;
  source?: 'manual' | 'auto';
};

export type MonetizationParadigm =
  | 'Skill / MCP / API 按次与订阅'
  | 'Agent 任务与悬赏'
  | '自动化内容与微应用'
  | '真人参考';

export type PayoutRailCn =
  | '小红书经营钱包'
  | '存量业务清算'
  | '暂停接收新商品'
  | '仅雇主支出'
  | '须开通 Stripe Connect'
  | '须通过跨境收款审核'
  | '须自行开通 PayPal'
  | '支付宝实时直达'
  | '国内银行/微信合规'
  | 'PayPal/电汇可行'
  | '需企业/个体户主体'
  | '仅Stripe/需海外主体'
  | '仅链上加密'
  | '不可提现'
  | '待核验';

export type LiquiditySignal =
  | '不适用'
  | '用户自行获取'
  | '可上架，销量无保证'
  | '成熟自带流量'
  | '收款基建需自引流'
  | '低流动性/少量单'
  | '零成交/空壳'
  | '反向花钱端'
  | '已停服/失效'
  | '待核验';

export type AgentAutomationRole =
  | '不适用'
  | '全自动按次或订阅收款'
  | 'Agent开发维护+平台结算'
  | '半自动接单需人审'
  | '仅真人流程'
  | '待核验';

export type ScoreBreakdown = {
  evidence: number;
  payout: number;
  liquidity: number;
  automation: number;
  risk: number;
};

export type FieldSource = {
  kind: '亲历' | '受阻' | '访谈' | '公告' | '规则' | '核对';
  by: string;
  badge?: string;
  date?: string;
  url: string;
  summary: string;
  disclosure?: string;
};

export type FieldRoute = {
  name: string;
  gate: string;
  work: string;
  pay: string;
  source: string;
};

export type FieldReview = {
  routes?: FieldRoute[];
  affiliation?: boolean;
  checked_at: string;
  pitch: string;
  gate: string;
  test: string;
  sources: FieldSource[];
};

export function primaryAccount(review?: FieldReview) {
  const sources = review?.sources ?? [];
  return sources.find(s => s.kind === '亲历') ?? sources.find(s => s.kind === '访谈')
    ?? sources.find(s => s.kind === '受阻');
}

export function hasPersonalAccount(review?: FieldReview) {
  return review?.sources.some(s => ['亲历', '受阻', '访谈'].includes(s.kind)) ?? false;
}

export type Opportunity = {
  id: string;
  expires?: string;
  field_review?: FieldReview;
  spotlight_order?: number;
  alert_order?: number;
  route_id?: string;
  category: Category;
  name: string;
  url: string;
  official: boolean | 'unknown';
  reachable: 'yes' | 'no' | 'partial';
  status: Status;
  opportunity_type: string;
  china_eligibility: string;
  identity_requirements: string;
  fees_payout: string;
  ai_policy: string;
  automation_api: string;
  current_supply: string;
  evidence_urls: string[];
  last_checked: string;
  access_checked_at?: string | null;
  access_result?: string | null;
  policy_checked_at?: string | null;
  policy_url?: string;
  evidence_level: number;
  confidence: Confidence;
  recommendation: Recommendation;
  notes: string;
  source_record_ids?: string[];
  source_batch?: string;
  collection_tier?: 'featured' | 'index';
  is_agent_radar?: boolean;
  lifecycle_stage?: LifecycleStage;
  lifecycle_reason?: string;
  money_direction?: MoneyDirection;
  monetization_paradigm?: MonetizationParadigm;
  payout_rail_cn?: PayoutRailCn;
  liquidity_signal?: LiquiditySignal;
  agent_automation_role?: AgentAutomationRole;
  facet_type: string;
  income_model: string;
  china_access: '可参与' | '不可参与' | '需核验';
  fee_model: '无前置费用' | '可能收费' | '未说明';
  automation_level: string;
  freshness: Freshness;
  freshness_label: string;
  age_days: number;
  decision_score?: number;
  score_breakdown?: ScoreBreakdown;
  top10_reason?: string;
  top10_rank?: number | null;
};

export type Observation = {
  related_library_id?: string;
  id: string;
  category: Category;
  name: string;
  url: string;
  observation_status: string;
  status_label: string;
  source_record_ids: string[];
  evidence_urls: string[];
  notes: string;
  next_step: string;
  last_checked: string;
  access_checked_at?: string | null;
  access_result?: string | null;
  policy_checked_at?: string | null;
  policy_url?: string;
  evidence_level: number;
  source_batch: string;
  freshness: Freshness;
  freshness_label: string;
  age_days: number;
};

export type Manifest = {
  generated_at: string;
  reference_date: string;
  latest_checked?: string;
  data_version: string;
  content_hash: string;
  page_size: number;
  totals: {
    screened: number;
    opportunities: number;
    risks: number;
    featured: number;
    agent_radar: number;
    top10: number;
    human: number;
    library: number;
    watchlist: number;
    lifecycle: Record<LifecycleStage | 'spend' | 'ended' | 'pitfall' | 'watch_all', number>;
  };
  counts: {
    opportunities: Record<Category, number>;
    risks: Record<Category, number>;
    verified_cases?: number;
    agent_radar: {
      region: Record<'Agent 国内' | 'Agent 国外', number>;
      paradigm: Record<string, number>;
      lifecycle: Record<string, number>;
    };
    library: Record<Category, number>;
    watchlist: Record<Category, number>;
  };
  facet_options: {
    paradigm: string[];
    payout_rail_cn: string[];
    liquidity_signal: string[];
    lifecycle: string[];
    type: string[];
    income: string[];
    automation: string[];
    freshness: string[];
    observation_status: string[];
  };
};

export const categorySlugs: Record<Category, string> = {
  '真人国内': 'human-cn',
  '真人国外': 'human-global',
  'Agent 国内': 'agent-cn',
  'Agent 国外': 'agent-global',
};

export const slugCategories: Record<string, Category> = {
  'human-cn': '真人国内',
  'human-global': '真人国外',
  'agent-cn': 'Agent 国内',
  'agent-global': 'Agent 国外',
};

export const statusLabels: Record<Status, string> = {
  open: '当前开放',
  rolling: '长期入口',
  closed: '已结束',
  waitlist: '候补中',
  login_required: '需登录核验',
  unclear: '状态不明',
};

export const recommendationLabels: Record<Recommendation, string> = {
  priority: '符合公开准入条件',
  watch: '有附加条件',
  avoid: '暂不建议投入',
};

export const confidenceLabels: Record<Confidence, string> = {
  A: '官网来源 A 级',
  B: '入口已核实',
  C: '待进一步核实',
};

export const lifecycleLabels: Record<LifecycleStage, string> = {
  S1: '有公开收款规则',
  S2: '有附加条件',
  S3: '实际需求待核实',
  S5: '有风险提示',
  pending_review: '待核实',
};

export const lifecycleShortLabels: Record<LifecycleStage, string> = {
  S1: '有规则',
  S2: '有门槛',
  S3: '观望中',
  S5: '避坑',
  pending_review: '待核实',
};

export const lifecycleReasonLabels: Record<string, string> = {
  verified_s1: '公开规则支持收款，个人资格以签约结果为准',
  conflicting_fees: '不同页面的费用计算有出入',
  listing_paused: '已暂停接收新商品',
  sunset_announced: '已公告将停服，建议存量用户及时迁移',
  requires_enterprise_or_stripe: '须按业务核对入驻资质和支持的结算账户',
  crypto_rail_friction: '仅看到链上结算说明，未核实大陆个人银行收款路径',
  low_liquidity_or_paused: '先核对当前付费需求和新用户能否参与分成',
  spend_side_platform: '当前入口由发单方出资，执行方另有参与路径',
  paid_service: '此入口提供付费服务，费用由购买方支付',
  business_eligibility: '须核对企业资质、商品类目和保证金要求',
  non_withdrawable_credits: '只能拿平台内部积分，不能提现成现金',
  credits_unconfirmed: '普通积分与开发者积分的规则不同，现金路径仍需核实',
  public_unpaid: '公开协作板不再提供新的付费任务',
  no_cash_prize: '平台明确说明游戏筹码无现金价值',
  demand_unproven: '暂缺近期独立买家成交与结算记录',
  private_beta: '目前仍处于封闭测试阶段',
  residence_required: '按本人居住地审核，先查支持地区及产品范围',
  similar_brand: '同名服务使用不同的收款路径，先核对域名与主体',
  platform_discontinued: '官方已宣布停止服务',
  unverified_static_claims: '缺少主体信息或收益数据存疑，风险较高',
  archived: '官网已标注停止更新并归档',
  http_404: '原入口返回 404，是否迁移有待核实',
  ssl_error: '连接或证书检查未通过，运营状态待核实',
  connection_unconfirmed: '连接或证书检查未通过，运营状态待核实',
  deployment_paused: '未能读取当前交易条款，运营状态仍需复核',
  campaign_ended: '当期活动或比赛报名已结束',
  pending_live_verification: '还需进一步实测真实单量与提现流程',
};

export const categoryDisplayLabels: Record<Category, string> = {
  '真人国内': '国内接单与兼职',
  '真人国外': '海外远程与接单',
  'Agent 国内': '国内 AI 渠道',
  'Agent 国外': '海外 AI 渠道',
};

export const paradigmDisplayLabels: Record<string, string> = {
  'Skill / MCP / API 按次与订阅': '卖 AI 工具 / 接口收钱',
  'Agent 任务与悬赏': 'AI 接单与赏金任务',
  '自动化内容与微应用': '小工具 / 内容流量分成',
  '真人参考': '人工远程与接单',
};

export const liquidityDisplayLabels: Record<string, string> = {
  '成熟自带流量': '自带买家流量',
  '收款基建需自引流': '仅提供收款（需自己引流）',
  '低流动性/少量单': '单量较少',
  '零成交/空壳': '几乎无真实成交',
  '反向花钱端': '由使用方支付费用',
  '已停服/失效': '已结束、停服或失效',
  '待核验': '待核实',
};

export const payoutDisplayLabels: Record<string, string> = {
  '支付宝实时直达': '支付宝直接到账',
  '国内银行/微信合规': '微信 / 国内银行卡',
  'PayPal/电汇可行': 'PayPal / 银行电汇',
  '需企业/个体户主体': '须核对商家资质',
  '仅Stripe/需海外主体': '须核对 Stripe 资格',
  '仅链上加密': '仅加密货币结算',
  '不可提现': '不能提现成现金',
  '待核验': '收款方式待核实',
};

export const liveUpdateKindLabels: Record<LiveUpdateKind, string> = {
  pass: '规则核对',
  warning: '避坑',
  closed: '已停服',
  watch: '观望',
};

export const scoreFieldLabels: Record<keyof ScoreBreakdown, string> = {
  evidence: '规则',
  payout: '到账',
  liquidity: '成交',
  automation: '入驻',
  risk: '费用',
};

const plainDetailTagsById: Record<string, string> = {
  'AG-NEW-004': '卖自动化脚本，按次/包月收钱',
  'AG-NEW-005': '上架 AI 插件工具，按订阅分成',
  'AG-NEW-001': '官方 AI 技能工具收款入口',
  'AG-NEW-003': '给数据或工具接口按次收费',
  'AG-NEW-007': '小程序 / 小游戏接广告赚分成',
  'AG-NEW-002': '个人小网页、App 与微工具收款',
  'AG-NEW-006': '打包小接口按月收订阅费',
  'AG-NEW-008': '已公告将停服，请及时备份和迁移',
};

export function plainDetailTag(id: string, fallbackTag: string | null): string | null {
  return plainDetailTagsById[id] ?? fallbackTag;
}

export const cnIndividualPayoutRails: ReadonlySet<PayoutRailCn> = new Set([
  '支付宝实时直达',
  '国内银行/微信合规',
  'PayPal/电汇可行',
]);

export function isCnIndividualPayoutSupported(rail?: PayoutRailCn | string): boolean {
  return Boolean(rail && cnIndividualPayoutRails.has(rail as PayoutRailCn));
}

export function isCampaignEnded(
  item: Pick<Opportunity, 'lifecycle_stage' | 'lifecycle_reason'>,
): boolean {
  return item.lifecycle_stage === 'S5' && item.lifecycle_reason === 'campaign_ended';
}

// The stored bucket also includes completed events with a working website.
export function liquidityDescription(
  item: Pick<Opportunity, 'lifecycle_stage' | 'lifecycle_reason' | 'liquidity_signal'>,
) {
  if (isCampaignEnded(item)) return '本期已结束';
  if (item.lifecycle_reason === 'paid_service') return '付费购买软件服务';
  if (item.liquidity_signal === '已停服/失效' && item.lifecycle_reason) {
    return lifecycleReasonLabels[item.lifecycle_reason] ?? '已停止或失效';
  }
  return item.liquidity_signal ? (liquidityDisplayLabels[item.liquidity_signal] ?? item.liquidity_signal) : undefined;
}

export function isTruePitfall(
  item: Pick<Opportunity, 'lifecycle_stage' | 'lifecycle_reason' | 'money_direction'>,
): boolean {
  return (
    item.money_direction === 'spend'
    || (item.lifecycle_stage === 'S5' && item.lifecycle_reason !== 'campaign_ended')
  );
}

export function isUnreachableSite(
  item: Pick<Opportunity, 'lifecycle_reason' | 'reachable' | 'access_result'>,
): boolean {
  return (
    item.lifecycle_reason === 'ssl_error'
    || item.lifecycle_reason === 'connection_unconfirmed'
    || item.lifecycle_reason === 'http_404'
    || item.reachable === 'no'
    || item.access_result === 'link_missing'
    || item.access_result === 'dead_or_closed'
  );
}

const accessNotes: Record<string, string> = {
  policy_issue: '最近一次未能确认现行条款，已暂停推荐。平台原来的开放状态保留作参考。',
  page_only: '入口可以打开，但未能读到有效的招募信息。请先核对实际任务和验收条件。',
  access_restricted: '本次公开访问受限。申请资格及当前任务需要到官方页面另行确认。',
  rate_limited: '本次访问触发限流，尚未确认招募情况。',
  read_error: '本次连接未成功，尚不能判断平台是否仍在招募。',
  link_missing: '原页面已找不到，请核对是否有新的官方入口。',
  redirected: '原网址已跳转至其他域名，先核对运营主体，再决定是否提交个人信息。',
  sunset_notice: '官网出现停服提示，请优先核对公告与迁移期限。',
  dead_or_closed: '原入口访问异常，最新运营状态仍需核对。',
};

export function accessNote(item: Pick<Opportunity, 'access_result'>) {
  const key = item.access_result;
  if (!key) return '尚无最近一次访问成功的记录。请先确认官方招募入口和实际资格。';
  if (key === 'verified_online') return null;
  return Object.hasOwn(accessNotes, key) ? accessNotes[key] : '公开入口状态待复核。';
}

// Deadlines are exclusive Shanghai calendar days. Compute at request time
// so a weekend deadline does not depend on the next scheduled rebuild.
export function shanghaiDate(now = Date.now()): string {
  return new Date(now + 8 * 3600000).toISOString().slice(0, 10);
}

export function withinWindow(item: Pick<Opportunity, 'expires'>, day = shanghaiDate()): boolean {
  return !item.expires || item.expires > day;
}

export function hasOpenEntry(item: Opportunity) {
  return withinWindow(item) && ['rolling', 'open'].includes(item.status) && item.access_result === 'verified_online'
    && Boolean(item.access_checked_at) && item.reachable === 'yes' && item.freshness === 'fresh'
    && item.recommendation !== 'avoid' && !isUnreachableSite(item);
}

export function hasDomesticEntry(item: Opportunity) {
  return hasOpenEntry(item) && item.china_access === '可参与' && item.evidence_level >= 2;
}

// A bank or wallet mentioned in a past prize announcement is not an open
// income route. Use the same conditions for the filter and the green tick.
export function hasDomesticAgentPayout(item: Opportunity): boolean {
  return Boolean(item.is_agent_radar && item.lifecycle_stage === 'S1' && item.money_direction === 'income'
    && item.recommendation === 'priority' && item.policy_checked_at && item.policy_url
    && hasDomesticEntry(item) && isCnIndividualPayoutSupported(item.payout_rail_cn));
}

const operatingModels: Record<AgentAutomationRole, string | null> = {
  '不适用': null,
  '全自动按次或订阅收款': '按次或订阅计费',
  'Agent开发维护+平台结算': '开发者负责维护，平台结算',
  '半自动接单需人审': '接单后仍需人工审核',
  '仅真人流程': '本人参与',
  '待核验': null,
};

export function operatingModel(item: Opportunity) {
  const rail = item.payout_rail_cn;
  if (!item.is_agent_radar || item.money_direction !== 'income' || item.lifecycle_stage === 'S5'
    || !rail || rail === '待核验' || rail === '不可提现' || !item.agent_automation_role) return null;
  return operatingModels[item.agent_automation_role] ?? null;
}

export function entryLabel(item: Opportunity) {
  if (item.lifecycle_reason === 'deployment_paused' || item.lifecycle_reason === 'http_404') return '入口待核';
  if (item.status === 'closed') return statusLabels.closed;
  if (item.recommendation === 'avoid') return '仅作避坑';
  if (accessNote(item) || isUnreachableSite(item) || !item.access_checked_at) return '入口待核';
  if (item.freshness !== 'fresh') return '资料待更新';
  return statusLabels[item.status];
}

export function isSpendOrPitfall(
  item: Pick<Opportunity, 'lifecycle_stage' | 'lifecycle_reason' | 'money_direction'>,
): boolean {
  return isTruePitfall(item);
}

type StageFields = Pick<Opportunity, 'lifecycle_stage' | 'lifecycle_reason' | 'money_direction' | 'payout_rail_cn'>;

// The old import grouped business registration and Stripe together. Avoid
// implying that one can substitute for the other, or for actual residence.
function stageKey(item: StageFields) {
  if (item.lifecycle_reason === 'requires_enterprise_or_stripe') {
    if (item.payout_rail_cn === '仅Stripe/需海外主体') return 'stripe_account';
    if (item.payout_rail_cn === '需企业/个体户主体') return 'merchant_eligibility';
  }
  return item.lifecycle_reason;
}

export function stageExplanation(item: StageFields) {
  const key = stageKey(item);
  if (key === 'stripe_account') return '须核对本人所在地区和账户是否满足 Stripe 的收款要求';
  if (key === 'merchant_eligibility') return '按具体项目核对企业或服务商资质和结算要求';
  return key && Object.hasOwn(lifecycleReasonLabels, key) ? lifecycleReasonLabels[key] : null;
}

const stageDetails: Record<string, [string, string]> = {
  business_eligibility: ['企业资质与保证金', '企业资质'],
  merchant_eligibility: ['需核对商家资质', '商家资质'],
  stripe_account: ['需核对 Stripe 资格', '收款资格'],
  residence_required: ['按居住地审核', '限居住地'],
  crypto_rail_friction: ['仅见链上结算', '链上结算'],
  credits_unconfirmed: ['积分兑现待核实', '积分待核'],
  public_unpaid: ['公开任务无报酬', '无报酬'],
  no_cash_prize: ['无现金奖励', '无奖金'],
  similar_brand: ['同名服务须辨认', '同名站'],
  platform_discontinued: ['已停止服务', '已停服'],
  archived: ['原项目已归档', '已归档'],
  http_404: ['原页面已失效', '原页失效'],
  deployment_paused: ['交易入口待复核', '入口待核'],
  connection_unconfirmed: ['原地址待复核', '入口待核'],
  private_beta: ['尚在封闭测试', '内测中'],
};

export function getStageDisplay(
  item: StageFields,
): { label: string | null; shortLabel: string | null; cssStage: string } {
  if (item.lifecycle_reason === 'sunset_announced') return { label: '已公告将停服', shortLabel: '将停服', cssStage: 'S5' };
  if (item.money_direction === 'spend') {
    if (item.lifecycle_reason === 'paid_service') {
      return { label: '购买软件服务', shortLabel: '付费服务', cssStage: 'spend' };
    }
    return { label: '花钱雇人', shortLabel: '花钱雇人', cssStage: 'spend' };
  }
  if (isCampaignEnded(item)) {
    return { label: '已结束 · 存档', shortLabel: '已结束', cssStage: 'ended' };
  }
  const stage = item.lifecycle_stage;
  if (!stage) {
    return { label: null, shortLabel: null, cssStage: 'pending_review' };
  }
  const key = stageKey(item);
  if (key && Object.hasOwn(stageDetails, key)) {
    const [label, shortLabel] = stageDetails[key];
    return { label, shortLabel, cssStage: stage };
  }
  return {
    label: lifecycleLabels[stage] ?? null,
    shortLabel: lifecycleShortLabels[stage] ?? null,
    cssStage: stage,
  };
}

export function opportunityPath(id: string): string {
  return `/opportunities/${encodeURIComponent(id)}`;
}

export function categorySlug(category: Category): string {
  return categorySlugs[category];
}

export function sourceUrls(item: Pick<Opportunity, 'url' | 'evidence_urls'>): string[] {
  return Array.from(
    new Set(
      [item.url, ...(item.evidence_urls ?? [])].filter(
        (url) => typeof url === 'string' && /^https?:\/\//i.test(url),
      ),
    ),
  );
}

export function splitOpportunityName(name: string): { shortName: string; detailTag: string | null } {
  const trimmed = name.trim();
  const match = trimmed.match(/^(.+?)[（(]([^（）()]+)[）)]\s*$/);
  if (match && match[1].trim().length >= 2) {
    return { shortName: match[1].trim(), detailTag: match[2].trim() };
  }
  return { shortName: trimmed, detailTag: null };
}

export function directoryGroup(item: Opportunity) {
  if (!item.is_agent_radar) return item.confidence === 'A' ? item.category : null;
  if (isCampaignEnded(item)) return null;
  if (!isTruePitfall(item)) return 'active';
  return item.evidence_urls?.some((url) => /^https?:\/\//i.test(url)) ? 'pitfall' : null;
}

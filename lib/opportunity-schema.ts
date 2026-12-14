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
export type ViewMode = 'agent' | 'human' | 'watchlist';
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
  | '支付宝实时直达'
  | '国内银行/微信合规'
  | 'PayPal/电汇可行'
  | '需企业/个体户主体'
  | '仅Stripe/需海外主体'
  | '仅链上加密'
  | '不可提现'
  | '待核验';

export type LiquiditySignal =
  | '成熟自带流量'
  | '收款基建需自引流'
  | '低流动性/少量单'
  | '零成交/空壳'
  | '反向花钱端'
  | '已停服/失效'
  | '待核验';

export type AgentAutomationRole =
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

export type Opportunity = {
  id: string;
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
    agent_radar: number;
    top10: number;
    human: number;
    library: number;
    watchlist: number;
    lifecycle: Record<LifecycleStage | 'spend' | 'ended' | 'pitfall' | 'watch_all', number>;
  };
  counts: {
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
  rolling: '常驻开放',
  closed: '已结束',
  waitlist: '候补中',
  login_required: '需登录核验',
  unclear: '状态不明',
};

export const recommendationLabels: Record<Recommendation, string> = {
  priority: '优先验证',
  watch: '继续观察',
  avoid: '暂不建议投入',
};

export const confidenceLabels: Record<Confidence, string> = {
  A: '官网来源 A 级',
  B: '入口已核实',
  C: '待进一步核实',
};

export const lifecycleLabels: Record<LifecycleStage, string> = {
  S1: '有公开收款规则',
  S2: '需公司/海外号',
  S3: '单少观望',
  S5: '已停服/避坑',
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
  sunset_announced: '已公告将停服，建议存量用户及时迁移',
  requires_enterprise_or_stripe: '需要公司执照或海外 Stripe 账号，国内个人暂不能直接提现',
  crypto_rail_friction: '只支持加密货币结算，国内个人提现不方便',
  low_liquidity_or_paused: '目前真实订单很少，或已暂停新用户分成',
  spend_side_platform: '花钱请人干活的平台，不是自己赚钱的渠道',
  non_withdrawable_credits: '只能拿平台内部积分，不能提现成现金',
  zero_tx_shell: '实测接口或页面显示零真实成交 / 暂无可用需求，属于空壳状态',
  platform_discontinued: '官方已宣布停止服务',
  unverified_static_claims: '缺少主体信息或收益数据存疑，风险较高',
  archived: '官网已标注停止更新并归档',
  http_404: '官方页面已打不开（404）',
  ssl_error: '网站安全证书失效，目前无法正常访问',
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
  '反向花钱端': '花钱雇人（不是赚钱）',
  '已停服/失效': '已停服或打不开',
  '待核验': '待核实',
};

export const payoutDisplayLabels: Record<string, string> = {
  '支付宝实时直达': '支付宝直接到账',
  '国内银行/微信合规': '微信 / 国内银行卡',
  'PayPal/电汇可行': 'PayPal / 银行电汇',
  '需企业/个体户主体': '需公司或个体户执照',
  '仅Stripe/需海外主体': '需海外 Stripe 账号',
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
    || item.lifecycle_reason === 'http_404'
    || item.reachable === 'no'
    || item.access_result === 'dead_or_closed'
  );
}

export function isSpendOrPitfall(
  item: Pick<Opportunity, 'lifecycle_stage' | 'lifecycle_reason' | 'money_direction'>,
): boolean {
  return isTruePitfall(item);
}

export function getStageDisplay(
  item: Pick<Opportunity, 'lifecycle_stage' | 'lifecycle_reason' | 'money_direction'>,
): { label: string | null; shortLabel: string | null; cssStage: string } {
  if (item.lifecycle_reason === 'sunset_announced') return { label: '已公告将停服', shortLabel: '将停服', cssStage: 'S5' };
  if (item.money_direction === 'spend') {
    return { label: '花钱雇人', shortLabel: '花钱雇人', cssStage: 'spend' };
  }
  if (isCampaignEnded(item)) {
    return { label: '已结束 · 存档', shortLabel: '已结束', cssStage: 'ended' };
  }
  const stage = item.lifecycle_stage;
  if (!stage) {
    return { label: null, shortLabel: null, cssStage: 'pending_review' };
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

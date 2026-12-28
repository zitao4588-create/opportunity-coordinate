const prefixes = {
  not_found: '公开资料未明确说明',
  listing_dependent: '逐岗核对',
  listing_or_program_dependent: '按岗位或项目核对',
  eligible_in_principle: '原则上可申请',
  eligible_in_principle_but_unconfirmed: '资格待核对',
  not_eligible: '不符合条件',
  not_eligible_normally: '一般不开放',
  not_eligible_currently: '当前不开放',
  payment_blocked: '支付受限',
  not_recruited: '当前不招募',
  project_specific: '按项目确认',
};
const labels = {
  benefit:'补贴', requirements:'条件', current_evidence:'资料', payment_schedule:'发放时间',
  application:'申请', verification:'核验', observed_supply:'供应记录', risk:'风险', china_filter:'中国地区筛选',
  premium_features:'付费功能', updated:'更新频率', premium_lock:'付费限制',
  worldwide_and_remote_filters:'全球及远程筛选', remote_and_freelance:'远程及自由职业',
  geography:'地区', audience:'面向人群', market:'市场', observed_rates:'费率示例', china_eligibility:'大陆资格',
};
export const publicFields = ['current_supply','identity_requirements','fees_payout','china_eligibility',
  'ai_policy','automation_api','notes','next_step','status_label'];

const sourceFields = new Set([
  'id', 'route_id', 'category', 'name', 'url', 'official', 'reachable', 'status',
  'opportunity_type', 'china_eligibility', 'identity_requirements', 'fees_payout',
  'ai_policy', 'automation_api', 'current_supply', 'evidence_urls', 'last_checked',
  'access_checked_at', 'access_result', 'policy_checked_at', 'policy_url',
  'evidence_level', 'confidence', 'recommendation', 'notes', 'source_record_ids',
  'source_batch', 'collection_tier', 'is_agent_radar', 'lifecycle_stage',
  'lifecycle_reason', 'money_direction', 'monetization_paradigm', 'payout_rail_cn',
  'liquidity_signal', 'agent_automation_role', 'facet_type', 'income_model',
  'china_access', 'fee_model', 'automation_level', 'freshness', 'freshness_label',
  'age_days', 'derived_facets_version', 'decision_score', 'score_breakdown',
  'top10_reason', 'top10_rank', 'sunset_at', 'expires',
  'observation_status', 'status_label', 'next_step', 'related_library_id',
]);
// Editorial fields may only come from the checked and allowlisted review file.
export const ALLOWED_PUBLIC_RECORD_KEYS = Object.freeze(new Set([
  ...sourceFields, 'field_review', 'spotlight_order', 'alert_order',
]));

export function publicText(value) {
  if (typeof value !== 'string') return value;
  const text = value.trim();
  if (text.startsWith('{')) {
    const fields = Object.entries(JSON.parse(text)).map(([key, fact]) => {
      if (!Object.hasOwn(labels,key) || !['string','number','boolean'].includes(typeof fact)) {
        throw new Error('Review unrecognized detail field: ' + key);
      }
      const readable = fact === true ? '有' : fact === false ? '无' : fact === 'not found' ? '未确认' : fact;
      return labels[key] + '（' + readable + '）';
    });
    return '历史记录 · ' + fields.join('，');
  }
  return text.replace(/^([a-z_]+)(?=；|$)/, key => Object.hasOwn(prefixes,key) ? prefixes[key] : key);
}
export const ALLOWED_LIVE_UPDATE_KEYS = Object.freeze(new Set([
  'id', 'date', 'kind', 'target_id', 'title', 'summary', 'source',
]));

export function cleanLiveUpdate(entry) {
  const out = {};
  for (const [key, value] of Object.entries(entry ?? {})) {
    if (!ALLOWED_LIVE_UPDATE_KEYS.has(key)) continue;
    if (typeof value !== 'string') continue;
    out[key] = value;
  }
  return out;
}

export function cleanRecord(item) {
  const out = {};
  for (const [key, value] of Object.entries(item ?? {})) {
    if (!sourceFields.has(key)) continue;
    out[key] = value;
  }
  for (const field of publicFields) if (field in out) out[field] = publicText(out[field]);
  if (Array.isArray(out.source_record_ids)) {
    out.source_record_ids = out.source_record_ids
      .filter((entry) => typeof entry === 'string' && entry.trim())
      .map((entry) => entry.trim());
  }
  out.evidence_urls = [...new Set((item.evidence_urls ?? []).map(url => url.trim()))];
  return out;
}

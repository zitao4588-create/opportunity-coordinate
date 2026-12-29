import { createHash } from 'node:crypto';
import { distinctObservations } from '../lib/observation-aliases.mjs';

// Selection is an explicit, closed set. Existing source files are an intake
// archive, never a fallback public directory when a review is missing.
export const inputFiles = [
  'human-cn.json', 'human-global.json', 'audit-featured.json', 'audit-index.json',
  'agent-cn.json', 'agent-global.json', 'agent-channels-2026-12.json',
];

const factualFields = new Set([
  'name', 'url', 'official', 'reachable', 'status', 'opportunity_type',
  'china_eligibility', 'identity_requirements', 'fees_payout', 'ai_policy',
  'automation_api', 'current_supply', 'evidence_urls', 'last_checked',
  'policy_url', 'policy_checked_at', 'access_checked_at', 'access_result',
  'confidence', 'recommendation', 'notes', 'money_direction', 'china_access',
  'fee_model', 'facet_type', 'income_model', 'automation_level', 'lifecycle_stage',
  'lifecycle_reason', 'monetization_paradigm', 'payout_rail_cn', 'liquidity_signal',
  'agent_automation_role', 'sunset_at',
]);

export function screenedInput(read) {
  const catalog = inputFiles.flatMap(file => read(file));
  const observations = distinctObservations(read('audit-watchlist.json'), catalog);
  return [...catalog, ...observations, ...read('supplements.json')];
}

export function identityHash(rows) {
  const identity = rows.map(({id, category, name, url}) => [id, category, name, url])
    .sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0);
  return createHash('sha256').update(JSON.stringify(identity)).digest('hex');
}

const isoDay = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)
  && Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;

export function checkSelection(input, edition, reviews, guides, today) {
  const fail = msg => { throw new Error('screening: ' + msg); };
  const { selected, excluded, identity, checked_at: editionDay } = edition;
  if (!isoDay(editionDay) || editionDay > today) fail('invalid review date');
  const known = new Set(input.map(row => row.id));
  const all = [...Object.keys(selected), ...excluded];
  if (new Set(all.map(id => id.toLowerCase())).size !== all.length
    || known.size !== input.length || all.length !== input.length || all.some(id => !known.has(id))) {
    fail('each distinct source must have exactly one decision');
  }
  if (identityHash(input) !== identity) fail('source identity changed, review before publishing');
  const indexed = new Set(Object.keys(selected));
  if (Object.keys(reviews).some(id => !indexed.has(id)) ||
      Object.keys(guides).some(id => !indexed.has(id) || selected[id].placement === 'risk')) fail('unselected review or guide');
  const active = new Set();
  for (const [id, record] of Object.entries(selected)) {
    const { placement, facts, expires } = record;
    const review = reviews[id];
    // Updating one path must not refresh unrelated evidence.
    const checked = review?.checked_at;
    if (!['home', 'list', 'risk'].includes(placement) || !isoDay(checked) || checked > editionDay ||
        Boolean(review.feature) !== (placement === 'home') ||
        Boolean(review.alert_order) && placement !== 'risk') fail('inconsistent review ' + id);
    if (Object.keys(facts).some(k => !factualFields.has(k))) fail('unsupported field ' + id);
    if (!['name','url','policy_url','identity_requirements','fees_payout','current_supply','notes','china_eligibility'].every(
      k => typeof facts[k] === 'string' && facts[k].trim()) || !review.test ||
      facts.last_checked !== checked || facts.policy_checked_at !== checked ||
      !Array.isArray(facts.evidence_urls) || !facts.evidence_urls.includes(facts.policy_url) ||
      !facts.evidence_urls.includes(facts.url) || !review.sources.every(s => facts.evidence_urls.includes(s.url))) {
      fail('missing decision evidence ' + id);
    }
    if (facts.evidence_urls.some(link => !URL.canParse(link) || new URL(link).protocol !== 'https:'
      || new URL(link).username || new URL(link).password ||
      [...new URL(link).searchParams.keys()].some(k => /^(ref|referral.*|invite.*|utm_.*|aff(?:iliate)?_?id|bta|sid|auth.*|token|fpr|sig|code)$/i.test(k)))) fail('unsafe or tracked evidence link ' + id);
    const guide = guides[id];
    if (placement !== 'risk' && (!guide || typeof guide.prerequisite !== 'string' ||
        !guide.prerequisite.trim() || !Array.isArray(guide.steps) || guide.steps.length !== 3 ||
        guide.steps.some(step => typeof step !== 'string' || step.trim().length < 12))) fail('missing guide ' + id);
    if (new Set(facts.evidence_urls.map(link => link.split('#')[0])).size < 2 ||
        !Array.isArray(review.sources) || review.sources.length < 2 ||
        !review.sources.some(s => ['规则', '公告'].includes(s.kind))) fail('missing corroboration ' + id);
    // Only explicitly reviewed overseas entries may be featured outside mainland China.
    if (record.region_limited === true && (placement === 'risk' || facts.china_access !== '不可参与'
        || !facts.china_eligibility.startsWith('中国大陆未列入')
        || !input.some(row => row.id === id && row.category === '真人国外'))) fail('invalid regional decision ' + id);
    if ((placement === 'risk') !== (facts.recommendation === 'avoid') ||
        (placement !== 'risk' && (facts.money_direction !== 'income' || !['open','rolling'].includes(facts.status)
          || !['可参与', '需核验', '不可参与'].includes(facts.china_access)
          || (facts.china_access === '不可参与' && record.region_limited !== true)
          || facts.access_result !== 'verified_online'
          || !isoDay(facts.access_checked_at) || facts.access_checked_at !== checked || facts.reachable !== 'yes'
          || facts.official !== true || facts.china_access !== '可参与' && facts.recommendation !== 'watch'))) fail('not an actionable opportunity ' + id);
    if ((review.feature?.scope === 'regional') !== (record.region_limited === true && placement === 'home')) {
      fail('inconsistent regional feature ' + id);
    }
    // Daily snapshots retire at the start of the cutoff day (Asia/Shanghai).
    if (expires && (!isoDay(expires) || expires <= checked)) fail('invalid deadline ' + id);
    if (!expires || expires > today) active.add(id);
  }
  return active;
}

export function screenedRecord(raw, facts, live = {}) {
  // Copy provenance and agent-specific configuration only. Old listing text,
  // observation statuses, customer names and obsolete addresses never cascade.
  const {id, category, route_id, source_record_ids, source_batch, collection_tier} = raw;
  const record = { id, category, ...facts, evidence_level: 2 };
  for (const [k, v] of Object.entries({route_id, source_record_ids, source_batch, collection_tier})) {
    if (v != null) record[k] = v;
  }
  // Later lifecycle or live decisions may remove visibility, never manufacture
  // a newer policy date, a cash receipt or an additional promotion.
  const applies = attempt => attempt && isoDay(attempt.day) && attempt.day >= facts.access_checked_at &&
    attempt.url === facts.url && attempt.policy_url === facts.policy_url;
  const attempt = applies(live.review_hold) ? live.review_hold : live.last_attempt;
  if (applies(attempt)) {
    if (attempt.result !== 'verified_online') {
      record.access_result = attempt.result;
      if (['dead_or_closed','link_missing'].includes(attempt.result)) record.reachable = 'no';
    } else if (attempt.policy !== 'verified_online') {
      record.access_result = 'policy_issue';
    } else {
      record.access_checked_at = attempt.day;
    }
  } else if (!live.last_attempt && raw.url === facts.url && raw.access_checked_at > facts.access_checked_at) {
    record.access_checked_at = raw.access_checked_at;
    record.access_result = raw.access_result;
    if (['dead_or_closed','link_missing'].includes(raw.access_result)) record.reachable = 'no';
    if (raw.status === 'closed') record.status = 'closed';
    if (raw.sunset_at) record.sunset_at = raw.sunset_at;
    if (raw.lifecycle_stage === 'S5' && facts.lifecycle_stage) {
      record.lifecycle_stage = raw.lifecycle_stage;
      record.lifecycle_reason = raw.lifecycle_reason;
    }
  }
  return record;
}

export function publicGuides(library, guides, tools = []) {
  const slugs = new Set(tools.map(tool => tool.slug));
  return Object.fromEntries(library.filter(row => row.recommendation !== 'avoid')
    .map(({id}) => {
      const { prerequisite, steps, tool_slugs: requested } = guides[id];
      const clean = { prerequisite, steps: [...steps] };
      if (requested !== undefined) {
        if (!Array.isArray(requested) || requested.some(slug => !slugs.has(slug))) throw new Error('Invalid guide tools ' + id);
        clean.tool_slugs = [...requested];
      }
      return [id, clean];
    })
    .sort(([a],[b]) => a.localeCompare(b, 'en')));
}

export function selectionTotals(library, screened) {
  return {
    screened,
    opportunities: library.filter(item => item.recommendation !== 'avoid').length,
    risks: library.filter(item => item.recommendation === 'avoid').length,
    featured: library.filter(item => item.spotlight_order).length,
  };
}

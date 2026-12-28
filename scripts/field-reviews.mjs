// A public account is editorial context. Only verified-cases.mjs may award L3–L5.
const types = new Set(['亲历', '受阻', '访谈', '公告', '规则', '核对']);
const reviewKeys = new Set(['checked_at', 'pitch', 'gate', 'test', 'sources', 'feature', 'alert_order', 'routes', 'affiliation']);
const routeKeys = new Set(['name', 'gate', 'work', 'pay', 'source']);
const criteria = {
  entry: { open: 4, screen: 2, invitation: 0 },
  settlement: { dated: 4, defined: 2, negotiated: 0 },
  cost: { low: 3, variable: 1, upfront: 0 },
  demand: { supplied: 3, market: 2, self: 0 },
  scope: { domestic: 3, limited: 0 },
};
const dimensions = new Set(Object.keys(criteria));
const accountKinds = ['亲历', '受阻', '访谈'];
const sourceKeys = new Set(['kind', 'by', 'badge', 'date', 'url', 'summary', 'disclosure']);
const plain = (v, n) => typeof v === 'string' && Boolean(v.trim()) && v.length <= n && !/[\u0000-\u001f<>]/.test(v);
const day = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
  && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;

function onlyKeys(record, allowed) {
  return record && typeof record === 'object' && !Array.isArray(record)
    && Object.keys(record).every((key) => allowed.has(key));
}

function cleanLink(value) {
  if (!plain(value, 600) || !URL.canParse(value)) return false;
  const url = new URL(value);
  return url.protocol === 'https:' && url.hostname.includes('.') && !url.username && !url.password
    && ![...url.searchParams.keys()].some((key) => /^(?:ref(?:erral.*)?|invite.*|utm_.*|token|key|code|auth.*|sig(?:nature)?)$/i.test(key));
}

// No channel, referrer or fixed position has any weight. Count one account
// once, even if a creator posted many follow-ups. Ratings express editorial
// priorities and are deliberately not presented as expected earnings.
export function editorialScore(review) {
  const grade = review?.feature;
  if (!onlyKeys(grade, dimensions) || !Object.entries(criteria).every(
    ([key, labels]) => typeof grade[key] === 'string' && Object.hasOwn(labels, grade[key]))) {
    throw new Error('field-reviews: incomplete criteria');
  }
  const experience = review.sources.some(s => accountKinds.includes(s.kind) && s.date && s.disclosure);
  return Object.entries(criteria).reduce((sum, [key, labels]) => sum + labels[grade[key]], experience ? 4 : 0);
}

export function canSpotlight(item, review, today, eligibleAgent) {
  // A conditional recommendation must describe the specific applicable group.
  // It is never returned by the mainland payout or eligibility filters.
  const domestic = review?.feature?.scope === 'domestic' && item.china_access === '可参与'
    && item.recommendation === 'priority'
    && (!item.is_agent_radar || (item.lifecycle_stage === 'S1' && eligibleAgent?.(item)));
  const limited = review?.feature?.scope === 'limited' && item.china_access === '需核验'
    && item.recommendation === 'watch' && item.china_eligibility?.length >= 12
    && (!item.is_agent_radar || (item.lifecycle_stage === 'S2'
      && !['待核验', '不可提现'].includes(item.payout_rail_cn)));
  return Boolean((domestic || limited) && item.official === true
    && ['rolling', 'open'].includes(item.status) && item.reachable === 'yes'
    && item.access_result === 'verified_online' && day(item.access_checked_at)
    && item.access_checked_at >= review.checked_at && item.access_checked_at <= today
    && item.money_direction === 'income' && !item.sunset_at && !item.lifecycle_reason?.includes('sunset')
    && item.confidence === 'A' && item.evidence_level >= 2
    && item.evidence_urls?.includes(item.policy_url) && cleanLink(item.policy_url)
    && day(item.policy_checked_at) && item.policy_checked_at >= review.checked_at && item.policy_checked_at <= today
    && item.freshness === 'fresh' && day(review.checked_at) && review.checked_at <= today
    && Date.parse(today) - Date.parse(review.checked_at) <= 30 * 86400000);
}

// Resolve on every build, including after scheduled audits. Stale stories are still
// readable on the record but cannot hold a place on the front page.
export function resolveReviews(catalog, reviews, guides, today, eligibleAgent) {
  const records = new Map(catalog.map((item) => [item.id, item]));
  const orders = new Set();
  const ranked = [];
  const result = new Map();
  for (const [id, review] of Object.entries(reviews)) {
    const fail = (msg) => { throw new Error(`field-reviews / ${id}: ${msg}`); };
    const item = records.get(id);
    if (!item) fail('missing channel');
    if (!onlyKeys(review, reviewKeys) || !day(review.checked_at) || review.checked_at > today
      || !plain(review.pitch, 55) || !plain(review.gate, 24) || !plain(review.test, 145)
      || !Array.isArray(review.sources) || !review.sources.length || review.sources.length > 10) fail('invalid review');
    const urls = new Set();
    for (const source of review.sources) {
      if (!onlyKeys(source, sourceKeys) || !types.has(source.kind) || !plain(source.by, 55)
        || !plain(source.summary, 190) || !cleanLink(source.url)
        || (source.badge !== undefined && (!plain(source.badge, 16) || !accountKinds.includes(source.kind)))
        || (source.date !== undefined && (!day(source.date) || source.date > review.checked_at))
        || (source.disclosure !== undefined && !plain(source.disclosure, 95))) fail('invalid source');
      if (accountKinds.includes(source.kind) && (!source.date || !source.disclosure)) fail('unattributed experience');
      const key = new URL(source.url);
      key.hash = '';
      if (urls.has(key.href)) fail('duplicate source');
      urls.add(key.href);
    }
    if (urls.size < 2 || !review.sources.some(s => ['公告', '规则'].includes(s.kind))) fail('requires rule and corroboration');
    if (review.affiliation !== undefined && review.affiliation !== true) fail('invalid disclosure');
    if (review.routes !== undefined && (!Array.isArray(review.routes) || !review.routes.length || review.routes.length > 8
      || new Set(review.routes.map(r => r?.name)).size !== review.routes.length
      || review.routes.some(r => !onlyKeys(r, routeKeys) || !plain(r.name, 28) || !plain(r.gate, 36)
        || !plain(r.work, 170) || !plain(r.pay, 170) || !cleanLink(r.source)
        || !review.sources.some(s => s.url === r.source)))) fail('invalid route or uncited experience');
    if (review.feature && review.alert_order) fail('conflicting placements');
    if (Object.hasOwn(review, 'alert_order')) {
      if (!Number.isInteger(review.alert_order) || review.alert_order < 1 || orders.has(review.alert_order)) fail('invalid or duplicate placement');
      orders.add(review.alert_order);
    }
    if (review.feature) {
      const guide = guides[id];
      if (!plain(guide?.prerequisite, 145) || !Array.isArray(guide.steps)
        || guide.steps.length !== 3 || guide.steps.some(s => !plain(s, 150) || s.length < 12)) fail('missing guide');
      const accounts = review.sources.filter(s => accountKinds.includes(s.kind));
      if (accounts.some(s => !s.date || !s.disclosure)
        || !review.sources.some(s => ['规则', '公告'].includes(s.kind))
        || (!accounts.length && !review.sources.some(s => s.kind === '核对'))
        || urls.size < 2) fail('missing independent experience or practical evidence');
      const score = editorialScore(review);
      if (canSpotlight(item, review, today, eligibleAgent)) ranked.push({ id, score, category: item.category });
    }
    const { alert_order, ...note } = review;
    delete note.feature;
    const publicReview = { field_review: note };
    const risk = item.is_agent_radar
      ? item.money_direction === 'spend' || (item.lifecycle_stage === 'S5' && item.lifecycle_reason !== 'campaign_ended')
      : item.recommendation === 'avoid' && item.access_result === 'verified_online'
        && review.sources.every(s => item.evidence_urls.includes(s.url));
    if (alert_order && risk && item.recommendation === 'avoid'
      && item.access_result === 'verified_online' && day(item.access_checked_at)
      && item.access_checked_at >= review.checked_at && item.access_checked_at <= today
      && review.sources.every(s => item.evidence_urls?.includes(s.url))
      && review.sources.length >= 2 && item.evidence_level >= 2 && item.freshness === 'fresh'
      && day(item.policy_checked_at) && item.policy_checked_at >= review.checked_at && item.policy_checked_at <= today
      && review.sources.some(s => ['公告', '规则'].includes(s.kind) && item.evidence_urls.includes(s.url))
      && Date.parse(today) - Date.parse(review.checked_at) <= 30 * 86400000) {
      publicReview.alert_order = alert_order;
    }
    result.set(id, publicReview);
  }
  // Spread equally supported choices across use cases before repeating one.
  ranked.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id, 'en'));
  let previous = '';
  for (let slot = 1; ranked.length; slot++) {
    const different = ranked.findIndex(candidate => candidate.score === ranked[0].score && candidate.category !== previous);
    const [pick] = ranked.splice(Math.max(0, different), 1);
    result.get(pick.id).spotlight_order = slot;
    previous = pick.category;
  }
  return result;
}

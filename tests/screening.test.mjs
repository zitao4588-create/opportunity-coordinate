import { profiles } from '../lib/participation-data.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  checkSelection, identityHash, screenedInput, screenedRecord, selectionTotals,
} from '../scripts/screening.mjs';
import { applyOverrides, evaluateAutoUpdateDecision, selectTierItems } from '../scripts/auto-update-opportunities.mjs';
import { visibleCatalog } from '../lib/catalog-window.ts';
import { shanghaiDate, withinWindow } from '../lib/opportunity-schema.ts';
import { editorialScore, resolveReviews, canSpotlight } from '../scripts/field-reviews.mjs';
import { isTop10Eligible } from '../scripts/build-site-data.mjs';
import { readStateFromSearch } from '../lib/radar-state.ts';
import { sharedAccounts } from '../lib/shared-accounts.ts';
import { hasDomesticEntry, hasOpenEntry } from '../lib/opportunity-schema.ts';
import { getToolsForOpportunity } from '../lib/outbound-tools.mjs';

const read = name => JSON.parse(fs.readFileSync(name));
const source = name => read('app/data/' + name);
const input = screenedInput(source);
const edition = source('screening.json');
const reviews = source('field-reviews.json');
const guides = source('quickstart-guides.json');
const snapshot = read('public/data/manifest.json');
const today = snapshot.reference_date;
const active = checkSelection(input, edition, reviews, guides, today);
const rows = ['agent-cn','agent-global','human-cn','human-global'].flatMap(key =>
  read('public/data/library/' + key + '.json'));
const byId = new Map(rows.map(row => [row.id, row]));
const ranked = rows.filter(row => row.spotlight_order).sort((a,b) => a.spotlight_order - b.spotlight_order);
const activeReviews = Object.fromEntries(Object.entries(reviews).filter(([id]) => active.has(id)));

test('a shared account links its exact mentions without turning a mention into an endorsement', () => {
  const author = 'PamelaAI·H';
  const ids = ['HC-033','HC-034','HC-036','HC-037'];
  const group = sharedAccounts(rows);
  const examples = ids.filter(id => byId.has(id) && byId.get(id).recommendation !== 'avoid');
  if (examples.length > 1 && examples.includes('HC-033')) {
    for (const id of examples) {
      const target = group.get(id);
      assert.equal(target?.count, examples.length, id);
      const params = readStateFromSearch(target.href.split('?')[1]);
      assert.equal(params.view, 'all');
      assert.equal(params.q, author);
    }
    assert.ok(!group.has('HC-038'));
    for (const id of ids.slice(2)) {
      assert.equal(reviews[id].sources.find(source => source.by.startsWith(author))?.kind, '核对');
    }
    const extra = { ...byId.get('HC-033'), id: 'unrelated', name: author, field_review: undefined };
    assert.ok(!sharedAccounts([...rows, extra]).has('HC-033'));
    assert.ok(!sharedAccounts([byId.get('HC-033')]).size);
  }
});

test('all distinct sources have one decision and only current selections can appear in the directory', () => {
  assert.deepEqual(new Set(byId.keys()), active);
  assert.equal(rows.length, active.size);
  assert.equal(snapshot.totals.watchlist, 0);
  assert.equal(input.length, Object.keys(edition.selected).length + edition.excluded.length);
  assert.ok(input.length >= 658, 'the original archive and normalized observations must be accounted for');
  for (const id of edition.excluded) {
    assert.ok(!byId.has(id) && !Object.hasOwn(guides,id) && !Object.hasOwn(reviews,id), id);
  }
  for (const [key, count] of Object.entries(selectionTotals(rows,input.length))) assert.equal(snapshot.totals[key], count);
  assert.equal(snapshot.totals.library, snapshot.totals.opportunities + snapshot.totals.risks);
  assert.equal(snapshot.totals.featured, ranked.length);
  assert.equal(identityHash(input), identityHash([...input].reverse()));
  for (const key of ['url','name','category']) {
    const items = structuredClone(input);
    items[0][key] += 'x';
    assert.throws(() => checkSelection(items,edition,reviews,guides,today), /identity changed/);
  }
});

test('missing, duplicate, unsourced, misleading or unsafe decisions fail closed', () => {
  for (const change of [
    e => e.excluded.pop(),
    e => e.excluded.push('HC-033'),
    e => { e.selected['HC-033'].facts.access_checked_at = null; },
    e => { e.selected['HC-033'].facts.official = false; },
    e => { e.selected['HC-033'].facts.internal_only = 'bad'; },
    e => { e.selected['HC-033'].facts.evidence_urls = []; },
    e => e.selected['HC-033'].facts.evidence_urls.push('https://example.net/?referral_code=abc'),
    e => e.selected['HC-033'].facts.evidence_urls.push('https://auth@example.net/'),
    e => { e.selected['HC-033'].expires = e.selected['HC-033'].facts.policy_checked_at; },
    e => { e.selected['HC-033'].placement = 'risk'; },
    e => { e.selected['HC-029'].facts.recommendation = 'priority'; },
    e => { e.selected['HG-044'].facts.china_access = '不可参与'; },
  ]) {
    const candidate = structuredClone(edition);
    change(candidate);
    assert.throws(() => checkSelection(input,candidate,reviews,guides,today), /screening:/);
  }
  const short = { ...guides };
  delete short['HG-044'];
  assert.throws(() => checkSelection(input,edition,reviews,short,today), /missing guide/);
});

test('every income item has a guide and every warning is excluded from applications and affiliate actions', () => {
  for (const row of rows) {
    assert.ok(row.field_review.sources.length >= 2, row.id);
    assert.ok(row.field_review.sources.some(s => ['规则','公告'].includes(s.kind)));
    assert.ok(row.field_review.sources.every(s => row.evidence_urls.includes(s.url)));
    if (row.recommendation === 'avoid') {
      assert.equal(hasDomesticEntry(row), false);
      assert.equal(hasOpenEntry(row), false);
      assert.equal(isTop10Eligible(row), false);
      assert.equal(row.spotlight_order, undefined);
      assert.equal(guides[row.id], undefined);
      assert.deepEqual(getToolsForOpportunity(row), []);
    } else {
      assert.equal(row.money_direction, 'income', row.id);
      assert.equal(guides[row.id].steps.length, 3, row.id);
      assert.ok(guides[row.id].prerequisite, row.id);
      if (row.china_access !== '可参与') assert.equal(hasDomesticEntry(row), false);
    }
  }
});

test('reading order is deterministic and a first-hand account changes the score at most once', () => {
  const rescore = list => resolveReviews(list,activeReviews,guides,today,isTop10Eligible);
  const reversed = rescore([...rows].reverse());
  const first = ranked.slice(0,6).map(row => profiles.get(row.id));
  if (first.length === 6 && today === edition.checked_at) {
    assert.equal(new Set(first.map(p => p.brand)).size, 6);
    for (const key of ['role','mode']) {
      assert.ok(new Set(first.map(p => p[key])).size >= 3);
      assert.ok(first.every(p => first.filter(other => other[key] === p[key]).length <= 2));
    }
    assert.ok(first.some(p => p.tags.includes('小白友好')));
  }
  ranked.forEach((row,i) => {
    assert.equal(reversed.get(row.id).spotlight_order, i+1);
    assert.ok(!('feature' in row.field_review));
  });
  const note = reviews['HC-033'];
  assert.equal(editorialScore(note),editorialScore({...note,sources:[...note.sources,...note.sources]}));
  assert.equal(editorialScore(note) - editorialScore({...note,sources:note.sources.filter(s => !s.disclosure)}),4);
  assert.throws(() => editorialScore({...note,feature:{...note.feature,position:1}}), /incomplete criteria/);
  const invalid = structuredClone(note);
  invalid.routes[0].source = 'https://example.org/unsupported';
  assert.throws(() => resolveReviews([byId.get('HC-033')],{'HC-033':invalid},guides,today),/uncited/);
});

test('active platforms and Xpert routes are covered once without converting testimony to proof', () => {
  if (Date.parse(today) - Date.parse(edition.checked_at) > 30 * 86400000) {
    assert.equal(ranked.length,0);
    return;
  }
  assert.ok(Object.values(reviews).filter(r => r.feature).length > 6);
  for (const id of ['HC-033','HC-034','HC-036','HC-037']) {
    const item = byId.get(id);
    assert.equal(edition.selected[id].placement,'home');
    assert.equal(ranked.filter(row => row.id === id).length,Number(canSpotlight(item,reviews[id],today,isTop10Eligible)),id);
    assert.equal(item.evidence_level, 2);
    assert.equal(item.category,'真人国内');
  }
  assert.equal(byId.get('HC-033').field_review.routes.length,3);
  assert.ok(byId.get('HC-033').field_review.sources.some(s => s.kind === '受阻'));
  // Bencher job 110 no longer exists, even though the public site still loads.
  assert.ok(edition.excluded.includes('HC-035') && !byId.has('HC-035'));
  assert.match(byId.get('AG-NEW-005').notes,/PayPal.*人工审核/);
  assert.deepEqual(rows.filter(r => r.field_review.affiliation).map(r => r.id).sort(), ['HC-042','HC-043','HG-043']);
  assert.ok(!byId.get('HG-044').field_review.affiliation);
  assert.ok(!byId.get('HG-044').spotlight_order);
});

test('deadlines and later closures can only reduce visibility', () => {
  for (const [id,record] of Object.entries(edition.selected)) {
    if (!record.expires) continue;
    const check = date => checkSelection(input,edition,reviews,guides,date).has(id);
    assert.equal(check(edition.checked_at),true);
    assert.equal(check(record.expires),false);
  }
  const row = byId.get('HC-033');
  const updated = screenedRecord({...row, access_checked_at:'2031-01-01', access_result:'dead_or_closed',
    status:'closed', notes:'raw', evidence_level:5, private_note:'secret'}, edition.selected[row.id].facts);
  assert.equal(updated.reachable, 'no');
  assert.equal(updated.policy_checked_at, reviews[row.id].checked_at);
  assert.equal(updated.evidence_level,2);
  assert.ok(!('private_note' in updated));
  assert.notEqual(updated.notes,'raw');
  assert.equal(resolveReviews([updated],{[row.id]: reviews[row.id]},guides,today).get(row.id).spotlight_order, undefined);
});

test('legacy bookmarks follow the current risk classification without exposing the old queue', () => {
  const ids = rows.filter(r => r.recommendation === 'avoid').map(r => r.id);
  for (const id of ['OBS-038','OBS-256','OBS-260']) {
    const state = readStateFromSearch('?view=watchlist&selected=' + id, ids);
    assert.equal(state.view, 'risk');
    assert.equal(state.selectedId, id);
  }
  assert.equal(readStateFromSearch('?view=watchlist&selected=OBS-041', ids).view, 'human');
  assert.equal(readStateFromSearch('?view=agent&agentView=ended', ids).view,'risk');
});


test('the scheduled weekly check includes every current public ID and no private leads', () => {
  const targets = selectTierItems({
    tier:'weekly', agentRadar:rows.filter(x => x.is_agent_radar),
    humanCn: rows.filter(x => x.category === '真人国内'),
    humanGlobal:rows.filter(x => x.category === '真人国外'), watchlist:[{id:'private',url:'https://example.com/'}],
  });
  assert.equal(targets.length,active.size);
  assert.deepEqual(new Set(targets.map(t => t.id)),active);
});

test('negative checks lower recommendations without manufacturing closure or a refreshed rule date', () => {
  const id = 'HC-001';
  const base = edition.selected[id].facts;
  const raw = input.find(x => x.id === id);
  const good = {id, url:base.url, policy_url:base.policy_url, screened_at:edition.checked_at,
    classification:'verified_online', policy_classification:'verified_online', policy_content_hash:'h'};
  const healthy = Array.from({length:19}, (_,i) => ({...good,id:'CTRL-'+i}));
  for (const change of [{classification:'access_restricted'}, {classification:'read_error'},
      {classification:'dead_or_closed'}, {policy_classification:'dead_or_closed'},
      {policy_classification:'read_error'}, {policy_redirected_domain:'unapproved.test'}]) {
    const record = {...good,...change};
    const decision = evaluateAutoUpdateDecision({results:[...healthy,record]});
    assert.ok(!decision.abort && decision.needs_pr_review);
    const dateText = edition.checked_at;
    const saved = applyOverrides({results:[record],decision,dateText,existingPayload:{overrides:{}}}).payload;
    const item = {...screenedRecord(raw,base,saved.overrides[id]),freshness:'fresh'};
    assert.equal(item.status,base.status);
    assert.equal(item.last_checked,base.last_checked);
    assert.equal(hasOpenEntry(item),false);
    assert.equal(canSpotlight(item,reviews[id],dateText,isTop10Eligible),false);
    const recovered = applyOverrides({results:[good],decision:{abort:false},dateText,existingPayload:saved}).payload;
    assert.notEqual(screenedRecord(raw,base,recovered.overrides[id]).access_result,'verified_online');
    assert.equal(screenedRecord(raw,{...base,url:'https://new.example.net/'},saved.overrides[id]).access_result,'verified_online');
  }
});

test('runtime expiry uses Shanghai midnight and updates counters between static builds', () => {
  const before = shanghaiDate(Date.parse('2027-01-08T15:59:59Z'));
  const after = shanghaiDate(Date.parse('2027-01-08T16:00:00Z'));
  assert.equal(before,'2027-01-08');
  assert.equal(after,'2027-01-09');
  assert.equal(withinWindow({expires:after},before),true);
  assert.equal(withinWindow({expires:after},after),false);
  const agents = rows.filter(x => x.is_agent_radar);
  const view = visibleCatalog(snapshot,rows,agents,after);
  const expired = rows.filter(row => row.expires && row.expires <= after);
  assert.equal(view.manifest.totals.library,rows.length - expired.length);
  assert.equal(view.manifest.totals.opportunities,view.opportunities.filter(x => x.recommendation !== 'avoid').length);
  assert.equal(view.manifest.totals.risks,view.opportunities.filter(x => x.recommendation === 'avoid').length);
  assert.equal(view.manifest.totals.featured,view.spotlight.length);
  assert.ok(!view.opportunities.some(row => row.id === 'HG-021'));
  const stale = visibleCatalog(snapshot,rows,agents,'2030-01-01');
  assert.equal(stale.spotlight.length,0);
  assert.equal(stale.top10.length,0);
  assert.ok(!stale.opportunities.some(row => row.recommendation === 'priority'));
});

test('individual evidence dates survive a new edition and must match the review', () => {
  const id = 'HC-033';
  const earlier = reviews[id].checked_at;
  assert.ok(earlier < edition.checked_at);
  assert.equal(byId.get(id).policy_checked_at, earlier);
  for (const checked_at of [edition.checked_at, '2099-01-01', 'invalid']) {
    const changed = { ...reviews, [id]: { ...reviews[id], checked_at } };
    assert.throws(() => checkSelection(input,edition,changed,guides,today), /screening:/);
  }
});

test('regional creators use the regular overseas ranking without implying mainland eligibility', () => {
  for (const id of ['HG-049','HG-057']) {
    const row = byId.get(id);
    assert.equal(row.recommendation, 'watch');
    assert.equal(row.china_access, '不可参与');
    assert.match(row.china_eligibility, /中国大陆未列入/);
    assert.equal(hasDomesticEntry(row), false);
    assert.equal(row.category, '真人国外');
    assert.equal(edition.selected[id].placement, 'home');
    assert.equal(reviews[id].feature.scope, 'regional');
    const {facts} = edition.selected[id];
    const source = {id, category:row.category};
    const base = screenedRecord(source, facts);
    const eligible = patch => canSpotlight({...base, freshness:'fresh', ...patch},reviews[id],reviews[id].checked_at);
    assert.equal(eligible({}), true);
    for (const patch of [{china_access:'可参与'}, {category:'真人国内'}, {recommendation:'priority'},
      {china_eligibility:''}, {confidence:'B'}, {access_result:'access_restricted'}, {freshness:'stale'}]) {
      assert.equal(eligible(patch),false,JSON.stringify(patch));
    }
    // A newer availability check is distinct from a new editorial review.
    const later = days => new Date(Date.parse(reviews[id].checked_at) + days * 86400000).toISOString().slice(0,10);
    for (const [result, expected] of [['verified_online',true],['access_restricted',false]]) {
      const last_attempt = {day:later(3), result, policy:'verified_online', url:facts.url, policy_url:facts.policy_url};
      const item = {...screenedRecord(source, facts, {last_attempt}), freshness:'fresh'};
      assert.equal(canSpotlight(item, reviews[id], later(3)), expected);
      assert.equal(canSpotlight(item, reviews[id], later(31)), false);
    }
    assert.equal(ranked.filter(r => r.id === id).length, canSpotlight(row,reviews[id],today) ? 1 : 0);
    assert.equal(row.field_review.alert_order, undefined);
    const changed = structuredClone(edition);
    delete changed.selected[id].region_limited;
    assert.throws(() => checkSelection(input,changed,reviews,guides,today), /not an actionable opportunity/);
    const changedReviews = structuredClone(reviews);
    changedReviews[id].feature.scope = 'limited';
    assert.throws(() => checkSelection(input,edition,changedReviews,guides,today), /inconsistent regional feature/);
  }
  assert.match(byId.get('HG-049').fees_payout, /30 美元/);
  assert.equal(byId.get('HG-049').fee_model, '可能收费');
  assert.match(byId.get('HG-057').fees_payout, /55%.*45%/);
});

test('personal creator paths stay separate from developer programs and unpublished candidates', () => {
  assert.ok(input.length >= 712);
  for (const [id, name, payment] of [
    ['HC-048', /抖音.*图文投稿/, /银行卡/],
    ['HC-049', /小红书.*曙光计划/, /钱包/],
    ['HC-050', /视频号.*创作分成/, /微信零钱/],
    ['HC-051', /哔哩哔哩.*创作激励/, /贝壳/],
    ['HC-052', /今日头条.*文章创作收益/, /周四/],
    ['HC-053', /快手.*创作者激励/, /微信或支付宝/],
  ]) {
    const row = byId.get(id);
    assert.match(row.name, name);
    assert.match(row.fees_payout, payment);
    assert.equal(row.category, '真人国内');
    assert.equal(row.evidence_level, 2);
  }
  for (const id of ['AG-019','AG-NEW-009','AG-NEW-019','HG-052','AUD-HG-133','AUD-HG-164','HC-024','HG-001','HG-029']) {
    assert.ok(edition.excluded.includes(id), id);
    assert.ok(!byId.has(id), id);
  }
  const pending = input.filter(row => /^(HC-05[4-6]|HG-0(5[89]|6[0-6]))$/.test(row.id));
  assert.equal(pending.length, 12);
  for (const row of pending) {
    assert.ok(row.name && row.evidence_urls.includes(row.url), row.id);
    assert.ok(edition.excluded.includes(row.id), row.id);
  }
});

test('each selected opportunity has one audience profile and excluded records are not bundled', () => {
  const validIds = Object.keys(edition.selected).filter(id => edition.selected[id].placement !== 'risk');
  assert.deepEqual([...profiles.keys()].sort(), validIds.sort());
  for (const p of profiles.values()) {
    assert.ok(p.brief && p.role && p.role !== '小白友好' && p.tags.length <= 2 && p.mode && p.brand);
  }
});

test('a later edition retires an expired entry even if only unrelated reviews change', () => {
  const next = structuredClone(edition);
  const id = 'AG-NEW-008';
  next.checked_at = next.selected[id].expires;
  assert.ok(!checkSelection(input,next,reviews,guides,next.checked_at).has(id));
});

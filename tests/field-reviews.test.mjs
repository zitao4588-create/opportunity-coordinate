import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { inputFiles } from '../scripts/screening.mjs';
import { resolveReviews } from '../scripts/field-reviews.mjs';
import { distinctObservations, observationAliases } from '../lib/observation-aliases.mjs';
import { enrichOpportunity, isTop10Eligible } from '../scripts/build-site-data.mjs';
import { historyDirectory, latestCheck } from '../scripts/review-history.mjs';
import { evaluateReleaseGate } from '../scripts/build-monitoring-report.mjs';
import { hasDomesticEntry, hasOpenEntry, entryLabel, isUnreachableSite } from '../lib/opportunity-schema.ts';
import { matchesSearch, opportunitySearchParts, readStateFromSearch, sortOpportunities } from '../lib/radar-state.ts';

const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const notes = read('app/data/field-reviews.json');
const guides = read('app/data/quickstart-guides.json');
const rows = ['human-cn', 'human-global', 'agent-cn', 'agent-global'].flatMap(
  key => read('public/data/library/' + key + '.json'),
);
const lookup = id => rows.find(item => item.id === id);
const edition = read('app/data/screening.json');
const lead = {...lookup('HC-033'), ...edition.selected['HC-033'].facts, freshness:'fresh'};
const activeNotes = Object.fromEntries(Object.entries(notes).filter(([id]) => lookup(id)));
const review = notes[lead.id];
const today = edition.checked_at;

test('merged observations retain original audit sources and working deep links', () => {
  const input = read('app/data/audit-watchlist.json');
  const raw = inputFiles.flatMap(file => read('app/data/' + file));
  const all = distinctObservations(input, structuredClone(raw));
  for (const [old, target] of observationAliases) {
    const snap = readStateFromSearch('?view=watchlist&selected=' + old);
    assert.equal(snap.selectedId, target.id);
    assert.equal(snap.view, 'human');
    assert.ok(!all.some(i => i.id === old));
    assert.ok([...all, ...raw].some(i => i.id === snap.selectedId));
    assert.ok(!rows.some(i => i.id === snap.selectedId));
  }
  const sourceIds = input.filter(i => ['OBS-010','OBS-172'].includes(i.id)).flatMap(i => i.source_record_ids);
  assert.deepEqual(new Set(all.find(i => i.id === 'OBS-010').source_record_ids), new Set(sourceIds));
  const changed = input.map(i => i.id === 'OBS-172' ? {...i, url:'https://other.example.net/'} : i);
  assert.throws(() => distinctObservations(changed, structuredClone(raw)), /changed observation alias/);
  assert.throws(() => distinctObservations([...input, input[0]], rows), /Duplicate observation/);
});

test('a priority label requires a current entry, domestic eligibility and published terms', () => {
  const project = patch => enrichOpportunity({ ...lead, recommendation: 'priority', ...patch }, new Date(today));
  assert.equal(project({}).recommendation, 'priority');
  for (const patch of [
    { china_access: '需核验' }, { evidence_level: 1 }, { policy_url: null }, { official: false },
    { access_result: null }, { access_checked_at: '2001-01-01' }, { status: 'closed' },
    { money_direction: 'spend' }, { policy_checked_at: '2001-01-01' }, { confidence: 'B' },
  ]) assert.equal(project(patch).recommendation, 'watch');
  assert.equal(project({ recommendation: 'avoid' }).recommendation, 'avoid');
  assert.equal(enrichOpportunity(lead, new Date(Date.parse(today) + 31 * 86400000)).recommendation, 'watch');
});

test('missing links disable the old address without declaring the opportunity closed', () => {
  for (const isAgent of [false, true]) {
    const old = { ...lead, status: 'rolling', reachable: 'yes', access_result: 'link_missing' };
    assert.equal(isUnreachableSite(old), true);
    const normalized = enrichOpportunity(old, new Date(today), { isAgent });
    assert.equal(normalized.reachable, 'no');
    assert.equal(normalized.status, 'rolling');
    assert.equal(hasOpenEntry(normalized), false);
    const restricted = enrichOpportunity({ ...old, access_result: 'access_restricted' }, new Date(today), { isAgent });
    assert.equal(restricted.reachable, 'yes');
    assert.equal(restricted.status, 'rolling');
    assert.equal(hasOpenEntry(restricted), false);
  }
});

test('the public experience is attributed and searchable but never earns L3 or a receipt', () => {
  const entry = resolveReviews([lead], { [lead.id]: review }, guides, today).get(lead.id);
  assert.equal(entry.spotlight_order, 1);
  assert.deepEqual(Object.keys(entry).sort(), ['field_review', 'spotlight_order']);
  assert.ok(matchesSearch(opportunitySearchParts(lead), 'Pamela'));
  assert.ok(review.sources.some(s => s.kind === '受阻'));
  assert.equal(lookup('AG-NEW-001').category, 'Agent 国内');
  assert.equal(lead.category, '真人国内');
  assert.equal(lookup('HG-041').category, '真人国外');
  assert.deepEqual(new Set(rows.map(r => r.category)), new Set(['真人国内','真人国外','Agent 国内','Agent 国外']));
  const ranked = sortOpportunities(rows.filter(r => r.category === lead.category), 'default', false);
  const featured = ranked.filter(r => r.spotlight_order);
  assert.deepEqual(featured.map(r => r.id), [...featured].sort((a, b) => a.spotlight_order - b.spotlight_order).map(r => r.id));
  assert.ok(lead.evidence_level < 3);
  assert.equal(featured.length, rows.filter(r => r.category === lead.category && r.spotlight_order).length);
});

test('expired checks, access restrictions, spending and missing payout proof cannot get featured', () => {
  const place = (item, day = today) => resolveReviews([item], { [item.id]: notes[item.id] }, guides,
    day, isTop10Eligible).get(item.id);
  for (const patch of [
    {status: 'closed'}, {china_access: '需核验'}, {money_direction: 'spend'}, {sunset_at: today},
    {official:'unknown'}, {access_checked_at: null}, {access_result:'access_restricted'},
    {confidence:'B'}, {policy_url:'https://example.test/other'}, {evidence_level:1},
  ]) {
    const result = place({...lead,...patch});
    assert.ok(result.field_review);
    assert.equal(result.spotlight_order, undefined, JSON.stringify(patch));
  }
  assert.equal(place(lead, '2030-01-01').spotlight_order, undefined);
  assert.equal(place({...lookup('AG-NEW-001'),payout_rail_cn:'待核验'}).spotlight_order, undefined);
  const risk = lookup('HC-029');
  assert.equal(place(risk, '2030-01-01').alert_order, undefined);
  assert.equal(place({...risk,recommendation:'priority'}).alert_order, undefined);
  assert.equal(place({...risk,evidence_urls:[risk.url]}).alert_order, undefined);
});

test('old author notes can remain visible, but anonymous, duplicate or unsafe sources fail validation', () => {
  for (const change of [
    r => { r.sources[0].url = 'javascript:alert(1)'; },
    r => { r.sources[0].url = 'https://example.org/x?inviteCode=123'; },
    r => { r.sources[0].url = 'https://user@example.org/'; },
    r => { r.sources[0].date = '2099-01-01'; },
    r => { r.sources[0].by = ''; },
    r => { r.sources[0].private = 'unexpected field'; },
    r => { r.sources.push({...r.sources[0],url:r.sources[0].url+'#anchor'}); },
    r => { r.sources = r.sources.filter(s => s.kind === '核对'); },
    r => { r.alert_order = 1; },
  ]) {
    const invalid = structuredClone(review);
    change(invalid);
    assert.throws(() => resolveReviews([lead],{[lead.id]:invalid},guides,today), /field-reviews/);
  }
  assert.throws(() => resolveReviews([], {[lead.id]:review},guides,today), /missing channel/);
  assert.throws(() => resolveReviews([lead], {[lead.id]:review},{},today), /missing guide/);
  assert.throws(() => resolveReviews(rows, {...activeNotes,'HC-034':{...notes['HC-034'],order:1}},guides,today), /invalid review/);
  assert.throws(() => resolveReviews(rows, {...activeNotes,'HC-029':{...notes['HC-029'],alert_order:notes['HG-056'].alert_order}},guides,today), /duplicate placement/);
});

test('neither human filter treats a blocked or unverified website as available', () => {
  for (const patch of [
    {access_result:null}, {access_checked_at:null}, {access_result:'access_restricted'}, {access_result:'page_only'},
    {status:'unclear'}, {reachable:'partial'}, {freshness:'stale'}, {recommendation:'avoid'},
  ]) {
    const entry = {...lead,...patch};
    assert.equal(hasOpenEntry(entry), false);
    assert.equal(hasDomesticEntry(entry), false);
  }
  assert.equal(hasDomesticEntry({...lead,evidence_level:1}), false);
  assert.equal(hasDomesticEntry({...lead,china_access:'需核验'}), false);
  assert.equal(entryLabel({...lead,access_result:null}), '入口待核');
  for (const row of rows.filter(r => !r.is_agent_radar && hasDomesticEntry(r))) {
    assert.equal(row.access_result, 'verified_online', row.id);
    assert.ok(row.evidence_level >= 2 && row.access_checked_at && row.freshness === 'fresh', row.id);
  }
});

test('reference and full scan reports cannot displace the weekly baseline or pass the weekly gate', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'review-scope-'));
  const created = [];
  t.after(() => {
    for (const file of created) fs.unlinkSync(file);
    fs.rmdirSync(dir);
  });
  const store = (name, scope, item, limit = null) => {
    const file = path.join(dir, name + '-check.json');
    fs.writeFileSync(file, JSON.stringify({scope, mode:'check',limited_to:limit,full_queue_size:1,items:[{id:item}]}));
    created.push(file);
  };
  store('01','weekly','HC-033');
  store('02','references','link-1');
  store('03','full','HC-034');
  assert.equal(latestCheck(dir).report.items[0].id, 'HC-033');
  assert.equal(latestCheck(dir,'references').report.items[0].id, 'link-1');
  assert.notEqual(historyDirectory('weekly'),historyDirectory('references'));
  store('04','agent','smoke',1);
  assert.equal(latestCheck(dir).report.items[0].id, 'HC-033');
  assert.equal(latestCheck(dir,'agent').report.limited_to, 1);
  store('05','weekly','smoke-weekly',1);
  assert.equal(latestCheck(dir).report.limited_to, 1);
  assert.equal(latestCheck(dir,'weekly',{baseline:true}).report.items[0].id,'HC-033');
  for (const scope of ['references','full','agent','all',undefined]) {
    const snapshot = {review:{scope, mode:'check', reviewed_count:1, statuses:{reachable:1},items:[{id:'link-1',review_status:'reachable'}]}};
    assert.equal(evaluateReleaseGate(snapshot).state,'blocked');
  }
});

test('weekly and full checks cover the entire published selection', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'review-list-'));
  const target = path.join(dir, 'dry.json');
  t.after(() => {
    if (fs.existsSync(target)) fs.unlinkSync(target);
    fs.rmdirSync(dir);
  });
  for (const scope of ['weekly','full','references']) {
    execFileSync(process.execPath, ['scripts/review-opportunities.mjs','--dry-run','--scope='+scope,'--output='+target]);
    const result = read(target);
    assert.equal(result.mode, 'dry-run');
    assert.equal(new Set(result.items.map(item => item.id)).size,result.items.length);
    if (scope === 'references') {
      assert.ok(result.population.external_x_posts >= 2);
      assert.ok(result.items.every(i => !['x.com','twitter.com'].includes(new URL(i.url).hostname)));
      for (const row of rows.filter(r => r.evidence_level >= 2)) {
        const terms = new URL(row.policy_url);
        terms.hash = '';
        assert.ok(result.items.some(i => i.url === terms.href && i.channels.includes(row.id)), row.id);
      }
    } else {
      for (const row of rows) {
        assert.ok(result.items.some(item => item.id === row.id),row.id);
      }
      assert.equal(result.items.length, result.population.unique_total);
      assert.equal(result.items.length, rows.length);
    }
  }
});

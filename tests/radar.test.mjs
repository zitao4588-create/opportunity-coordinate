import { test } from 'node:test';
import assert from 'node:assert/strict';
import { directoryGroup, entryLabel, getStageDisplay, hasDomesticAgentPayout, liquidityDescription, stageExplanation } from '../lib/opportunity-schema.ts';
import { buildSearchFromState, displaySourceText, displayText, joinDistinctAiFields, readStateFromSearch, matchingRouteIndex, matchesParticipation, matchesSearch, opportunitySearchParts, sortOpportunities } from '../lib/radar-state.ts';

test('search opens the relevant route within an opportunity', () => {
  const item = { field_review: { routes: [
    { name: '模型众测', work: '评测模型' },
    { name: '专业出题', work: '提供领域题目' },
  ] } };
  assert.equal(matchingRouteIndex(item, '字节 专业出题'), 1);
  assert.equal(matchingRouteIndex(item, '领域题目'), 1);
  assert.equal(matchingRouteIndex(item, ''), 0);
});

test('audience and first-hand accounts survive sharing, pagination, selection and favorites', () => {
  for (const scope of ['view=all', 'view=agent&agentView=top', 'view=human&category=human-cn']) {
    const state = readStateFromSearch('?' + scope + '&audience=程序员&feedback=1&fav=1&page=2&selected=HC-001&q=项目');
    assert.equal(state.audience, '程序员');
    assert.equal(state.onlyFeedback, true);
    assert.deepEqual(readStateFromSearch(buildSearchFromState(state)), state);
  }
  assert.equal(readStateFromSearch('?audience=unknown').audience, '');
  assert.equal(readStateFromSearch('?view=risk&audience=程序员').audience, '');
});

test('participation matches secondary tags and requires real accounts when requested', () => {
  const row = { id: 'HC-039', field_review: { sources: [{ kind: '规则' }] } };
  assert.equal(matchesParticipation(row, '小白友好', false), true);
  assert.equal(matchesParticipation(row, '小白友好', true), false);
  row.field_review.sources.push({ kind: '受阻' });
  assert.equal(matchesParticipation(row, '内容创作者', true), true);
  assert.equal(matchesParticipation(row, '程序员', true), false);
  assert.ok(matchesSearch(opportunitySearchParts(row), '小白友好 稿酬'));
});

test('platform aliases favor the relevant earning path over incidental references', () => {
  for (const [id, name, query] of [['HG-049', 'X', '推特'], ['HG-049', 'X', 'Twitter'], ['HG-057', 'YouTube', '油管']]) {
    const direct = { id, name, spotlight_order: 9 };
    const other = { id: 'other', name: '示例', notes: query, spotlight_order: 1 };
    const matches = [other, direct].filter(item => matchesSearch(opportunitySearchParts(item), query));
    assert.equal(matches.length, 2);
    assert.equal(sortOpportunities(matches, 'default', false, query)[0].id, id);
  }
});

test('readable missing information retains the known terms and does not imply free access', () => {
  assert.equal(displayText('not_found'), '公开页面未找到明确说明。');
  assert.equal(displayText('求职费 not_found；工资由雇主处理'), '求职费暂未查明；工资由雇主处理');
  assert.equal(displayText('需审核；具体 KYC not_found'), '需审核；未查到明确的身份核验要求');
  assert.equal(joinDistinctAiFields('需本人验收。', '本人申请。'), '需本人验收。本人申请。');
  assert.equal(joinDistinctAiFields('需本人验收', '本人申请。'), '需本人验收。本人申请。');
  assert.equal(joinDistinctAiFields('not_found', '需客户许可'), '需客户许可');
  assert.equal(joinDistinctAiFields('只接受本人申请', '只接受本人申请'), '只接受本人申请');
  assert.equal(displayText('官网返回 HTTP 404: NOT_FOUND'), '官网返回 HTTP 404（页面不存在）');
});

test('the public excerpt omits captured page code while preserving surrounding source text', () => {
  const raw = 'We&rsquo;re hiring &mdash; globally | --jobs-page-title-font-size: 1rem; | View jobs | <path d="M2,3"';
  assert.equal(displayText(raw), 'We’re hiring — globally | View jobs');
  assert.equal(displayText('Staff | "use strict";(self.webpackJsonp__wix_thunderbolt_app={})'), 'Staff');
  assert.equal(displayText('}@font-face {font-family: code}'), '未提取到可读的说明，请核对原始页面。');
  assert.equal(displayText('API 返回 total_transactions = 0，费率 5%'), 'API 返回 total_transactions = 0，费率 5%');
  assert.ok(!matchesSearch([raw], 'font-size'));
  assert.ok(matchesSearch([raw], 'We’re jobs'));
  const escaped = '\\u003cp\\u003eVisa \\u003cstrong\\u003erequired\\u003c/strong\\u003e.\\u003c/p\\u003e\\nData \\u0026 AI';
  assert.equal(displayText(escaped), 'Visa required. Data & AI');
  assert.ok(matchesSearch([escaped], 'visa required'));
  assert.equal(displayText('C:\\reports\\new'), 'C:\\reports\\new');
});

test('source quotations mark clipped imports without fabricating missing words', () => {
  const original = 'Please note that visa sponsorship is not available for this role. The company covers travel.';
  const segment = (original + ' About ').padEnd(492, 'x') + ' & AI ex';
  assert.equal(segment.length, 500);
  assert.equal(displaySourceText(segment + ' | Work remotely.'), original + ' … | Work remotely.');
  assert.equal(displaySourceText('Job '.repeat(124) + 'Inco'), 'Job '.repeat(123) + 'Job…');
  assert.equal(displaySourceText('Work '.repeat(99) + 'here.'), 'Work '.repeat(99) + 'here.');
  assert.equal(displaySourceText('完整说明'.repeat(125)), '完整说明'.repeat(125));
  assert.equal(displaySourceText('Available. | ' + '.PrimaryNav-rotate'.padEnd(500, 'x')), 'Available.');
});

test('search, ordering and URL state survive a return visit', () => {
  const first = readStateFromSearch('?view=human&category=human-cn&q=Upwork&fav=1&page=2');
  assert.equal(first.humanCategory, '真人国内');
  assert.deepEqual(readStateFromSearch(buildSearchFromState(first)), first);
  assert.equal(readStateFromSearch('?view=human&category=constructor').humanCategory, '真人国内');
  assert.ok(matchesSearch(['upwork'], first.q));
  const rows = [{name:'B'}, {name:'A'}];
  assert.equal(sortOpportunities(rows, 'name', false)[0].name, 'A');
  assert.equal(rows[0].name, 'B');
});

test('the closed-event label distinguishes completed contests from broken websites', () => {
  const data = { lifecycle_stage: 'S5', liquidity_signal: '已停服/失效' };
  assert.equal(liquidityDescription({ ...data, lifecycle_reason: 'campaign_ended' }), '本期已结束');
  assert.match(liquidityDescription({ ...data, lifecycle_reason: 'http_404' }), /404/);
  assert.match(liquidityDescription({ ...data, lifecycle_reason: 'ssl_error' }), /证书/);
});

test('spending channels go to the risk group regardless of S3', () => {
  const row = {is_agent_radar:true, lifecycle_stage:'S3', money_direction:'spend', evidence_urls:['https://example.org/']};
  assert.equal(directoryGroup(row), 'pitfall');
  assert.equal(getStageDisplay(row).shortLabel, '花钱雇人');
  assert.equal(getStageDisplay({...row,lifecycle_reason:'paid_service'}).shortLabel, '付费服务');
  assert.equal(directoryGroup({...row, lifecycle_stage:'S5', lifecycle_reason:'campaign_ended'}), null);
});

test('a payout method alone cannot make an unverified or closed entry eligible for domestic income', () => {
  const open = { is_agent_radar: true, lifecycle_stage: 'S1', money_direction: 'income',
    recommendation: 'priority', policy_checked_at: '2026-12-27', policy_url: 'https://example.org/terms',
    status: 'rolling', access_result: 'verified_online', access_checked_at: '2026-12-27', reachable: 'yes',
    freshness: 'fresh', evidence_level: 2, china_access: '可参与', payout_rail_cn: '国内银行/微信合规' };
  assert.equal(hasDomesticAgentPayout(open), true);
  for (const change of [
    { lifecycle_stage: 'S5', lifecycle_reason: 'campaign_ended' }, { lifecycle_stage: 'S3' },
    { status: 'closed' }, { recommendation: 'watch' }, { money_direction: 'spend' }, { evidence_level: 1 },
    { access_result: 'access_restricted' }, { payout_rail_cn: '待核验' }, { policy_url: undefined },
    { policy_checked_at: undefined }, { freshness: 'stale' }, { china_access: '需核验' },
  ]) assert.equal(hasDomesticAgentPayout({ ...open, ...change }), false, JSON.stringify(change));
});

test('participation labels distinguish residence, business, payout account and missing transaction pages', () => {
  const s2 = { lifecycle_stage: 'S2', lifecycle_reason: 'requires_enterprise_or_stripe' };
  const merchant = { ...s2, payout_rail_cn: '需企业/个体户主体' };
  const stripe = { ...s2, payout_rail_cn: '仅Stripe/需海外主体' };
  assert.doesNotMatch(stageExplanation(merchant), /Stripe|海外/);
  assert.match(stageExplanation(stripe), /Stripe/);
  assert.notEqual(getStageDisplay(stripe).shortLabel, getStageDisplay(merchant).shortLabel);
  assert.equal(getStageDisplay({ ...s2, lifecycle_reason: 'residence_required' }).label, '按居住地审核');
  assert.equal(getStageDisplay({ ...s2, lifecycle_reason: 'business_eligibility' }).shortLabel, '企业资质');
  for (const lifecycle_reason of ['http_404', 'deployment_paused']) {
    const item = { lifecycle_stage: 'S5', lifecycle_reason, status: 'closed' };
    assert.doesNotMatch(getStageDisplay(item).label, /停服|停止服务/);
    assert.equal(entryLabel(item), '入口待核');
  }
});

test('search can find a disclosed setback alongside an actual eligibility condition', () => {
  const parts = opportunitySearchParts({ lifecycle_stage: 'S2', lifecycle_reason: 'residence_required',
    china_eligibility: '要求五年本地居住经历', field_review: { sources: [{ by: '李老师', kind: '受阻', summary: '用时与结算单不符' }] } });
  assert.ok(matchesSearch(parts, '居住地 五年 李老师 受阻 结算单'));
});

test('old risk bookmarks still open the original overseas opportunity', () => {
  for (const id of ['HG-049','HG-057']) {
    const snap = readStateFromSearch('?view=risk&selected=' + id);
    assert.equal(snap.view, 'human');
    assert.equal(snap.humanCategory, '真人国外');
    assert.equal(snap.selectedId, id);
    assert.equal(readStateFromSearch('?view=risk&selected=' + id, [id]).view, 'risk');
  }
});

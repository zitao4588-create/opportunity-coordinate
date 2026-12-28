import test from 'node:test';
import assert from 'node:assert/strict';
import fs, { readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { screenedInput } from '../scripts/screening.mjs';
import { observationAliases } from '../lib/observation-aliases.mjs';
import {
  buildTop10,
  buildLiveUpdates,
  classifyAutomation,
  classifyChinaAccess,
  enrichOpportunity,
  freshnessFor,
  isTop10Eligible,
  scoreAgentCandidate,
} from '../scripts/build-site-data.mjs';
import {
  applyOverrides,
  classifyResponse,
  evaluateAutoUpdateDecision,
  evaluateReleaseDiffDecision,
  extractRegistrableDomain,
  hashNormalizedContent,
  mapConcurrent,
} from '../scripts/auto-update-opportunities.mjs';
import { verifyOnlineVersion, verifyRelease } from '../scripts/verify-release.mjs';
import { cleanLiveUpdate, cleanRecord, publicFields, publicText } from '../scripts/public-record.mjs';
import { validateSiteData } from '../scripts/validate-site-data.mjs';
import { isUnreachableSite } from '../lib/opportunity-schema.ts';
import { getToolsForOpportunity } from '../lib/outbound-tools.mjs';
import { GET as getVersionRoute } from '../app/version/route.ts';

const read = (file) => JSON.parse(readFileSync('public/data/' + file + '.json', 'utf8'));
const radar = read('agent-radar');
const globalJobs = read('library/human-global');
const cnJobs = read('library/human-cn');

function createEligibleSample(overrides = {}) {
  return {
    id: 'TEST-S1-001',
    route_id: 'test-s1-001',
    category: 'Agent 国内',
    name: 'Test S1 Channel',
    url: 'https://channel.example.com/',
    official: true,
    reachable: 'yes',
    status: 'rolling',
    opportunity_type: 'Skill / MCP 按次与订阅变现',
    china_eligibility: '中国大陆个人实名账号可入驻',
    identity_requirements: '个人实名',
    fees_payout: '实时结算',
    ai_policy: '支持 AI 工具上架',
    automation_api: '提供官方 CLI 与 API',
    current_supply: '官方规则页清晰说明结算流程。',
    evidence_urls: ['https://channel.example.com/policy', 'https://channel.example.com/'],
    last_checked: '2026-12-12',
    policy_checked_at: '2026-12-12',
    policy_url: 'https://channel.example.com/policy',
    evidence_level: 2,
    access_checked_at: '2026-12-12',
    access_result: 'verified_online',
    confidence: 'A',
    recommendation: 'priority',
    notes: '测试用独立样本。',
    is_agent_radar: true,
    lifecycle_stage: 'S1',
    lifecycle_reason: 'verified_s1',
    money_direction: 'income',
    monetization_paradigm: 'Skill / MCP / API 按次与订阅',
    payout_rail_cn: '支付宝实时直达',
    liquidity_signal: '收款基建需自引流',
    agent_automation_role: '全自动按次或订阅收款',
    china_access: '可参与',
    fee_model: '未说明',
    income_model: '项目报酬',
    automation_level: 'API / MCP 可用',
    freshness: 'fresh',
    freshness_label: '新鲜',
    age_days: 0,
    ...overrides,
  };
}

test('rankings allow attrition, never pad, deduplicate and cap at ten using isolated fixtures', () => {
  const sample = createEligibleSample();
  for (const n of [0, 1, 7, 8, 10, 11]) {
    const rows = Array.from({ length: n }, (_, i) => ({
      ...sample,
      id: `TEST-S1-${String(i).padStart(2, '0')}`,
      route_id: `route-${i}`,
    }));
    assert.equal(buildTop10([...rows, ...rows]).length, Math.min(10, n));
  }
});

test('denials, regional limits, sunset and conservative classification survive generation', () => {
  const { excluded, selected } = JSON.parse(readFileSync('app/data/screening.json'));
  for (const id of ['HG-031', 'HG-033', 'AUD-HG-003', 'AG-NEW-002', 'AG-NEW-003', 'agent-cn-021']) {
    assert.equal([...radar,...globalJobs,...cnJobs].some(t => t.id === id), false, id);
    assert.ok(excluded.includes(id));
  }
  const lookup = (n) => radar.find((t) => t.id === 'AG-NEW-00' + n);
  const retiring = selected['AG-NEW-008'];
  assert.equal(retiring.facts.lifecycle_reason, 'sunset_announced');
  assert.equal(Boolean(lookup(8)), retiring.expires > read('manifest').reference_date);
  assert.match(lookup(5).fees_payout, /80%.*50 美元.*PayPal/);
  assert.match(lookup(6).fees_payout, /25%.*仅用 PayPal/);
  for (const n of [4,5,6,...(lookup(8) ? [8] : [])]) {
    assert.equal(lookup(n).top10_rank, null);
    assert.notEqual(lookup(n).recommendation, 'priority');
  }
  assert.deepEqual(buildLiveUpdates({ agentRadar: radar, referenceDateText: '2026-12-12' }), []);

  // Previously misclassified records must stay conservative rather than over-affirmative.
  assert.equal(cnJobs.find((t) => t.id === 'HC-028')?.china_access, '需核验');
  assert.equal(cnJobs.find((t) => t.id === 'HC-028')?.recommendation, 'avoid');

  assert.equal(
    classifyChinaAccess({ category: '真人国内', china_eligibility: '个人是否可直接接单未公开确认' }),
    '需核验',
  );
  assert.equal(
    classifyAutomation({ category: 'Agent 国内', status: 'rolling', automation_api: '未核实 2026 是否仍有 Reward API；不得自动领取或提交' }),
    '仅真人流程',
  );
  const downgraded = enrichOpportunity(
    createEligibleSample({ is_agent_radar: false, china_access: '不可参与', recommendation: 'priority' }),
    new Date('2026-12-12T00:00:00+08:00'),
  );
  assert.equal(downgraded.recommendation, 'watch');

  const deadProjection = enrichOpportunity(
    createEligibleSample({ access_result: 'dead_or_closed', recommendation: 'priority', reachable: 'yes' }),
    new Date('2026-12-12T00:00:00+08:00'),
    { isAgent: true },
  );
  assert.equal(deadProjection.recommendation, 'watch');
  assert.equal(deadProjection.reachable, 'no');
});

test('access is independent from policy, failed reads do not refresh it, and classifier handles edge codes', () => {
  const results = [{ id: 'X', classification: 'verified_online' }];
  const options = { results, decision: { abort: false }, dateText: '2026-12-11' };
  const once = applyOverrides(options).payload;
  const next = applyOverrides({ ...options, existingPayload: once, dateText: '2026-12-12' }).payload;
  assert.deepEqual(next.overrides.X, { access_checked_at: '2026-12-12', access_result: 'verified_online' });
  for (const http_status of [400, 403, 429, 451, 500, 503]) {
    const classification = classifyResponse({ http_status, title: 'Unavailable', snippet: 'blocked' });
    assert.notEqual(classification, 'verified_online');
    assert.deepEqual(
      applyOverrides({ ...options, existingPayload: once, results: [{ id: 'X', classification }] }).payload,
      once,
    );
  }
  assert.equal(classifyResponse({ http_status: 451, title: 'Unavailable For Legal Reasons' }), 'access_restricted');
  assert.equal(classifyResponse({ http_status: 400, title: 'Bad Request', snippet: 'bad' }), 'read_error');
  assert.equal(classifyResponse({ http_status: null, errText: 'TypeError: fetch failed (EAI_AGAIN)' }), 'read_error');

  const classification = classifyResponse({
    http_status: 200,
    title: '文心智能体平台停服公告',
    snippet: '将于2026年12月31日0点停止运营',
  });
  assert.equal(classification, 'sunset_notice');
  assert.equal(evaluateAutoUpdateDecision({ results: [...results, { id: 'Y', classification }] }).needs_pr_review, true);
  assert.ok(radar.length && radar.every(t => t.access_checked_at >= '2026-12-10'));
  assert.equal(radar.some(t => t.id === 'AG-001'), false);
});

test('sole S1 shutdown or expiry routes to PR review instead of blocking CI or silently shipping empty Top 10', () => {
  const soleS1 = createEligibleSample();
  for (const access_result of ['sunset_notice', 'dead_or_closed']) {
    const degraded = { ...soleS1, access_result };
    assert.equal(isTop10Eligible(degraded), false);
    assert.equal(buildTop10([degraded]).length, 0);
    assert.deepEqual(getToolsForOpportunity(degraded), []);
    if (access_result === 'dead_or_closed') {
      assert.equal(isUnreachableSite(degraded), true);
    }
  }

  // Expiry simulation: 2027-01-11 is still fresh (30 days), 2027-01-12 becomes due (31 days).
  const day30 = freshnessFor('2026-12-12', new Date('2027-01-11T00:00:00+08:00'));
  const day31 = freshnessFor('2026-12-12', new Date('2027-01-12T00:00:00+08:00'));
  assert.equal(isTop10Eligible({ ...soleS1, ...day30 }), true);
  assert.equal(isTop10Eligible({ ...soleS1, ...day31 }), false);

  // 7-day advance expiry warning triggers ONLY for active S1 within [23..30] days and deduplicates after merge.
  const warnDecision = evaluateAutoUpdateDecision({
    results: [
      {
        id: soleS1.id,
        name: soleS1.name,
        collection: 'agent',
        is_s1: true,
        evidence_level: 2,
        policy_checked_at: '2026-12-12',
        classification: 'verified_online',
      },
      {
        id: 'AG-NON-S1',
        name: 'Pending L2',
        collection: 'agent',
        is_s1: false,
        evidence_level: 2,
        policy_checked_at: '2026-12-12',
        classification: 'verified_online',
      },
    ],
    dateText: '2027-01-05',
  });
  assert.equal(warnDecision.abort, false);
  assert.equal(warnDecision.needs_pr_review, true);
  assert.deepEqual(warnDecision.expiring_policy_items.map((x) => x.id), [soleS1.id]);

  // After merging expiry warning or once past day 30, expiry warning stops looping.
  const warnedOverrides = applyOverrides({
    results: [
      { id: soleS1.id, classification: 'verified_online', policy_checked_at: '2026-12-12' },
    ],
    decision: warnDecision,
    dateText: '2027-01-05',
    existingPayload: { overrides: {} },
  }).payload.overrides;
  const repeatWarn = evaluateAutoUpdateDecision({
    results: [
      { id: soleS1.id, name: soleS1.name, collection: 'agent', is_s1: true, evidence_level: 2, policy_checked_at: '2026-12-12', classification: 'verified_online' },
    ],
    existingOverrides: warnedOverrides,
    dateText: '2027-01-08',
  });
  assert.equal(repeatWarn.expiring_policy_items.length, 0);
  assert.equal(repeatWarn.needs_pr_review, false);

  const longExpired = evaluateAutoUpdateDecision({
    results: [
      { id: soleS1.id, name: soleS1.name, collection: 'agent', is_s1: true, evidence_level: 2, policy_checked_at: '2026-12-12', classification: 'verified_online' },
    ],
    dateText: '2027-02-20',
  });
  assert.equal(longExpired.expiring_policy_items.length, 0);

  // Route-level diff guard catches first attrition to empty, while already-approved empty -> empty stops looping.
  const diffGuard = evaluateReleaseDiffDecision({
    beforeManifest: { totals: { top10: 1, lifecycle: { S1: 1 } } },
    afterManifest: { totals: { top10: 0, lifecycle: { S1: 0 } } },
    beforeTop10: [soleS1],
    afterTop10: [],
  });
  assert.equal(diffGuard.forcePr, true);
  assert.ok(diffGuard.reasons.length >= 1);

  const alreadyEmpty = evaluateReleaseDiffDecision({
    beforeManifest: { totals: { top10: 0, lifecycle: { S1: 0 } } },
    afterManifest: { totals: { top10: 0, lifecycle: { S1: 0 } } },
    beforeTop10: [],
    afterTop10: [],
  });
  assert.equal(alreadyEmpty.forcePr, false);
});

test('multi-round state machine prevents sunset, recovery, redirect, policy, truncated-script and budget bugs', async () => {
  // 1. Repeated sunset_notice deduplicates after first PR merge.
  const sunsetRound1 = evaluateAutoUpdateDecision({
    results: [
      { id: 'S1', name: 'S1', collection: 'agent', is_s1: true, classification: 'verified_online' },
      { id: 'AG-SUN', name: 'Sunset', collection: 'agent', is_s1: false, classification: 'sunset_notice' },
    ],
  });
  assert.equal(sunsetRound1.needs_pr_review, true);
  const sunsetOverrides = applyOverrides({
    results: [
      { id: 'S1', classification: 'verified_online' },
      { id: 'AG-SUN', classification: 'sunset_notice' },
    ],
    decision: { abort: false },
    dateText: '2026-12-12',
    existingPayload: { overrides: {} },
  }).payload.overrides;
  const sunsetRound2 = evaluateAutoUpdateDecision({
    results: [
      { id: 'S1', name: 'S1', collection: 'agent', is_s1: true, classification: 'verified_online' },
      { id: 'AG-SUN', name: 'Sunset', collection: 'agent', is_s1: false, classification: 'sunset_notice' },
    ],
    existingOverrides: sunsetOverrides,
  });
  assert.equal(sunsetRound2.needs_pr_review, false);

  // 2. Legacy closed overrides (e.g. HC-008) clean up status/reachable/recommendation on approved recovery.
  const legacyOverrides = {
    'HC-008': { reachable: 'no', status: 'closed', recommendation: 'avoid', last_checked: '2026-12-07', notes: '2026-12-07 自动巡检：连接失败' },
  };
  const recoverRound1 = evaluateAutoUpdateDecision({
    results: [
      { id: 'S1', name: 'S1', collection: 'agent', is_s1: true, classification: 'verified_online' },
      { id: 'HC-008', name: 'Designup', collection: 'human-cn', is_s1: false, old_status: 'closed', old_reachable: 'no', classification: 'verified_online' },
    ],
    existingOverrides: legacyOverrides,
  });
  assert.equal(recoverRound1.needs_pr_review, true);
  assert.deepEqual(recoverRound1.recovered_items.map((x) => x.id), ['HC-008']);

  const afterRecoverMerge = applyOverrides({
    results: [
      { id: 'S1', classification: 'verified_online' },
      { id: 'HC-008', classification: 'verified_online' },
    ],
    decision: { abort: false },
    dateText: '2026-12-13',
    existingPayload: { overrides: legacyOverrides },
  }).payload.overrides;
  assert.equal(afterRecoverMerge['HC-008'].access_result, 'verified_online');
  assert.equal('status' in afterRecoverMerge['HC-008'], false);
  assert.equal('reachable' in afterRecoverMerge['HC-008'], false);
  assert.equal('recommendation' in afterRecoverMerge['HC-008'], false);

  const recoverRound2 = evaluateAutoUpdateDecision({
    results: [
      { id: 'S1', name: 'S1', collection: 'agent', is_s1: true, classification: 'verified_online' },
      { id: 'HC-008', name: 'Designup', collection: 'human-cn', is_s1: false, old_status: 'open', old_reachable: 'yes', classification: 'verified_online' },
    ],
    existingOverrides: afterRecoverMerge,
  });
  assert.equal(recoverRound2.recovered_items.length, 0);
  assert.equal(recoverRound2.needs_pr_review, false);

  // 3. Partial/unclear manual override (AUD-HG-012) does NOT exempt dead-link or cross-domain alerts.
  const unclearManual = { 'AUD-HG-012': { status: 'unclear', reachable: 'partial' } };
  const unclearDead = evaluateAutoUpdateDecision({
    results: [
      { id: 'S1', name: 'S1', collection: 'agent', is_s1: true, classification: 'verified_online' },
      { id: 'AUD-HG-012', name: 'WorksHub', collection: 'human-global', is_s1: false, old_status: 'unclear', classification: 'dead_or_closed' },
    ],
    manualOverrides: unclearManual,
  });
  assert.equal(unclearDead.needs_pr_review, true);
  assert.deepEqual(unclearDead.newly_dead_items.map((x) => x.id), ['AUD-HG-012']);

  // 4. Cross-domain redirect records access_result='redirected' (never verified_online), excludes from Top 10/priority/tools, and deduplicates for both non-S1 and S1 after merge or manual approval.
  const redirRound1 = evaluateAutoUpdateDecision({
    results: [
      { id: 'S1', name: 'S1', collection: 'agent', is_s1: true, classification: 'verified_online', expected_domain: 'skillpay.alipay.com', redirected_domain: 'newpay.example.net' },
      { id: 'HG-015', name: 'Hubstaff', collection: 'human-global', is_s1: false, classification: 'verified_online', expected_domain: 'hubstaff.com', redirected_domain: 'hubstafftalent.net' },
    ],
    existingOverrides: {},
  });
  assert.equal(redirRound1.needs_pr_review, true);
  assert.equal(redirRound1.s1_issues.length, 1);
  assert.equal(redirRound1.redirected_items.length, 2);

  const afterRedirMerge = applyOverrides({
    results: [
      { id: 'S1', classification: 'verified_online', redirected_domain: 'newpay.example.net' },
      { id: 'HG-015', classification: 'verified_online', redirected_domain: 'hubstafftalent.net' },
    ],
    decision: { abort: false },
    dateText: '2026-12-13',
    existingPayload: { overrides: {} },
  }).payload.overrides;
  assert.equal(afterRedirMerge.S1.access_result, 'redirected');
  assert.equal(afterRedirMerge['HG-015'].access_result, 'redirected');
  assert.equal(afterRedirMerge['HG-015'].redirected_domain, 'hubstafftalent.net');

  const redirectedS1Sample = createEligibleSample({ access_result: 'redirected', recommendation: 'priority' });
  assert.equal(isTop10Eligible(redirectedS1Sample), false);
  assert.deepEqual(getToolsForOpportunity(redirectedS1Sample), []);
  assert.equal(
    enrichOpportunity(redirectedS1Sample, new Date('2026-12-12T00:00:00+08:00'), { isAgent: true }).recommendation,
    'watch',
  );

  const redirRound2 = evaluateAutoUpdateDecision({
    results: [
      { id: 'S1', name: 'S1', collection: 'agent', is_s1: true, classification: 'verified_online', expected_domain: 'skillpay.alipay.com', redirected_domain: 'newpay.example.net' },
      { id: 'HG-015', name: 'Hubstaff', collection: 'human-global', is_s1: false, classification: 'verified_online', expected_domain: 'hubstaff.com', redirected_domain: 'hubstafftalent.net' },
    ],
    existingOverrides: afterRedirMerge,
  });
  assert.equal(redirRound2.s1_issues.length, 0);
  assert.equal(redirRound2.redirected_items.length, 0);
  assert.equal(redirRound2.needs_pr_review, false);

  // 5. Policy URL coverage: all policy URLs 403 aborts; S1 policy 500 forces PR; dead same-url policy deduplicates.
  const allPolicyBlocked = evaluateAutoUpdateDecision({
    results: [
      { id: 'S1', name: 'S1', collection: 'agent', is_s1: true, classification: 'verified_online', policy_url: 'https://a.example/faq', policy_classification: 'access_restricted' },
      { id: 'P2', name: 'P2', collection: 'agent', is_s1: false, classification: 'verified_online', policy_url: 'https://b.example/faq', policy_classification: 'access_restricted' },
    ],
  });
  assert.equal(allPolicyBlocked.abort, true);

  const s1Policy500 = evaluateAutoUpdateDecision({
    results: [
      { id: 'S1', name: 'S1', collection: 'agent', is_s1: true, classification: 'verified_online', policy_url: 'https://a.example/faq', policy_classification: 'read_error' },
      { id: 'P2', name: 'P2', collection: 'agent', is_s1: false, classification: 'verified_online', policy_url: 'https://b.example/faq', policy_classification: 'verified_online', policy_content_hash: 'abc' },
    ],
  });
  assert.equal(s1Policy500.abort, false);
  assert.equal(s1Policy500.needs_pr_review, true);
  assert.equal(s1Policy500.policy_issue_items.length, 1);

  // Policy status persists independently even when main homepage is access_restricted, and deduplicates S1 policy read_error.
  const mainRestrictedPolicyOverrides = applyOverrides({
    results: [
      { id: 'S1', is_s1: true, classification: 'access_restricted', policy_url: 'https://a.example/faq', policy_classification: 'read_error' },
    ],
    decision: { abort: false },
    dateText: '2026-12-13',
    existingPayload: { overrides: { S1: { access_checked_at: '2026-12-12', access_result: 'verified_online' } } },
  }).payload.overrides;
  assert.equal(mainRestrictedPolicyOverrides.S1.access_checked_at, '2026-12-12');
  assert.equal(mainRestrictedPolicyOverrides.S1.policy_access_result, 'read_error');
  const s1Policy500Round2 = evaluateAutoUpdateDecision({
    results: [
      { id: 'S1', name: 'S1', collection: 'agent', is_s1: true, classification: 'verified_online', policy_url: 'https://a.example/faq', policy_classification: 'read_error' },
      { id: 'P2', name: 'P2', collection: 'agent', is_s1: false, classification: 'verified_online', policy_url: 'https://b.example/faq', policy_classification: 'verified_online', policy_content_hash: 'abc' },
    ],
    existingOverrides: mainRestrictedPolicyOverrides,
  });
  assert.equal(s1Policy500Round2.policy_issue_items.length, 0);

  const deadSamePolicyMerge = applyOverrides({
    results: [
      { id: 'S1', classification: 'verified_online' },
      { id: 'AG-002', url: 'https://x.example', policy_url: 'https://x.example', classification: 'dead_or_closed', policy_classification: 'dead_or_closed' },
    ],
    decision: { abort: false },
    dateText: '2026-12-13',
    existingPayload: { overrides: {} },
  }).payload.overrides;
  const deadSamePolicyRound2 = evaluateAutoUpdateDecision({
    results: [
      { id: 'S1', name: 'S1', collection: 'agent', is_s1: true, classification: 'verified_online' },
      { id: 'AG-002', name: 'X', collection: 'agent', is_s1: false, url: 'https://x.example', policy_url: 'https://x.example', classification: 'dead_or_closed', policy_classification: 'dead_or_closed' },
    ],
    existingOverrides: deadSamePolicyMerge,
  });
  assert.equal(deadSamePolicyRound2.policy_issue_items.length, 0);
  assert.equal(deadSamePolicyRound2.needs_pr_review, false);

  // 6. Truncated trailing <script> block at 256KB boundary does not pollute hashNormalizedContent.
  const truncatedA = '<html><body><h1>Terms</h1><p>Fee 5%</p><script>window.__nonce="aaa-111-random';
  const truncatedB = '<html><body><h1>Terms</h1><p>Fee 5%</p><script>window.__nonce="zzz-999-different';
  assert.equal(hashNormalizedContent(truncatedA), hashNormalizedContent(truncatedB));

  // 7. Strict budget check flags budgetExceeded when final item finishes past deadline.
  const { budgetExceeded } = await mapConcurrent(
    ['only-item'],
    1,
    async () => {
      await new Promise((resolve) => setTimeout(resolve, 25));
      return { id: 'only-item' };
    },
    { deadlineMs: Date.now() + 10 },
  );
  assert.equal(budgetExceeded, true);
});

test('auto-update prevents WAF blindness, dead-link PR loops, recovery bypasses, domain hijack and policy drift', () => {
  // 1. 97% WAF restricted (34/35) must abort rather than auto-deploy with 0% read_error.
  const wafBlind = evaluateAutoUpdateDecision({
    results: [
      { id: 'S1', name: 'S1', collection: 'agent', is_s1: true, classification: 'verified_online' },
      ...Array.from({ length: 34 }, (_, i) => ({
        id: `W-${i}`,
        name: `W-${i}`,
        collection: 'agent',
        is_s1: false,
        classification: 'access_restricted',
      })),
    ],
  });
  assert.equal(wafBlind.abort, true);

  // 2. Dead link already recorded in live overrides stops looping newlyDeadItems,
  //    but coming back online MUST require manual recovery PR review.
  const firstDead = evaluateAutoUpdateDecision({
    results: [
      { id: 'S1', name: 'S1', collection: 'agent', is_s1: true, classification: 'verified_online' },
      { id: 'AG-X', name: 'AG-X', collection: 'agent', is_s1: false, old_status: 'rolling', classification: 'dead_or_closed' },
    ],
    existingOverrides: {},
  });
  assert.equal(firstDead.needs_pr_review, true);
  assert.equal(firstDead.newly_dead_items.length, 1);

  const afterMergeOverrides = applyOverrides({
    results: [
      { id: 'S1', classification: 'verified_online' },
      { id: 'AG-X', classification: 'dead_or_closed' },
    ],
    decision: { abort: false },
    dateText: '2026-12-12',
    existingPayload: { overrides: {} },
  }).payload.overrides;

  const repeatDead = evaluateAutoUpdateDecision({
    results: [
      { id: 'S1', name: 'S1', collection: 'agent', is_s1: true, classification: 'verified_online' },
      { id: 'AG-X', name: 'AG-X', collection: 'agent', is_s1: false, old_status: 'rolling', classification: 'dead_or_closed' },
    ],
    existingOverrides: afterMergeOverrides,
  });
  assert.equal(repeatDead.newly_dead_items.length, 0);
  assert.equal(repeatDead.needs_pr_review, false);

  const recoveredOnline = evaluateAutoUpdateDecision({
    results: [
      { id: 'S1', name: 'S1', collection: 'agent', is_s1: true, classification: 'verified_online' },
      { id: 'AG-X', name: 'AG-X', collection: 'agent', is_s1: false, old_status: 'rolling', classification: 'verified_online' },
    ],
    existingOverrides: afterMergeOverrides,
  });
  assert.equal(recoveredOnline.needs_pr_review, true);
  assert.deepEqual(recoveredOnline.recovered_items.map((x) => x.id), ['AG-X']);

  // 3. Manual override touching only unrelated fields (e.g. automation_api) must not suppress dead-link alert.
  const unrelatedManual = evaluateAutoUpdateDecision({
    results: [
      { id: 'S1', name: 'S1', collection: 'agent', is_s1: true, classification: 'verified_online' },
      { id: 'AUD-HG-001', name: 'AUD-HG-001', collection: 'human-global', is_s1: false, old_status: 'rolling', classification: 'dead_or_closed' },
    ],
    manualOverrides: { 'AUD-HG-001': { automation_api: 'custom text', notes: 'note' } },
  });
  assert.equal(unrelatedManual.needs_pr_review, true);
  assert.deepEqual(unrelatedManual.newly_dead_items.map((x) => x.id), ['AUD-HG-001']);

  // 4. Cross-domain redirect and policy content hash drift must trigger PR review.
  assert.equal(extractRegistrableDomain('https://docs.skillpay.alipay.com/faq'), 'alipay.com');
  assert.equal(extractRegistrableDomain('https://sub.example.com.cn/path'), 'example.com.cn');
  const h1 = hashNormalizedContent('<html><body><p>Fee is 5%</p></body></html>');
  const h2 = hashNormalizedContent('<html><body><p>Fee is 20%</p></body></html>');
  assert.notEqual(h1, h2);
  const driftDecision = evaluateAutoUpdateDecision({
    results: [
      {
        id: 'S1',
        name: 'S1',
        collection: 'agent',
        is_s1: true,
        classification: 'verified_online',
        policy_url: 'https://channel.example.com/policy',
        policy_classification: 'verified_online',
        policy_content_hash: h2,
      },
      {
        id: 'AG-REDIR',
        name: 'Redir',
        collection: 'agent',
        is_s1: false,
        classification: 'verified_online',
        expected_domain: 'oldsite.com',
        redirected_domain: 'parked-buyer.net',
        final_url: 'https://parked-buyer.net/',
      },
    ],
    existingOverrides: { S1: { policy_content_hash: h1 } },
  });
  assert.equal(driftDecision.needs_pr_review, true);
  assert.equal(driftDecision.policy_changed_items.length, 1);
  assert.equal(driftDecision.redirected_items.length, 1);
});

test('wrong release, concurrent update, stale live data or stale Worker SHA fails validation', async () => {
  const sha = 'a'.repeat(40);
  const other = 'b'.repeat(40);
  const m = read('manifest');
  const env = { RELEASE_SHA: sha, CHECKOUT_SHA: sha, MAIN_SHA: sha, EXPECTED_VERSION: m.data_version };
  verifyRelease(env, m, m);
  for (const key of Object.keys(env)) assert.throws(() => verifyRelease({ ...env, [key]: other }, m, m));
  assert.throws(() => verifyRelease(env, m, { ...m, data_version: 'old' }));

  verifyOnlineVersion(env, m, { release_sha: sha, data_version: m.data_version, content_hash: m.content_hash });
  assert.throws(
    () => verifyOnlineVersion(env, m, { release_sha: other, data_version: m.data_version, content_hash: m.content_hash }),
    /Worker release_sha mismatch/,
  );

  const prevSha = process.env.JIHUI_RELEASE_SHA;
  process.env.JIHUI_RELEASE_SHA = sha;
  try {
    const res = await getVersionRoute();
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.equal(res.headers.get('x-robots-tag'), 'noindex, nofollow');
    verifyOnlineVersion(env, m, await res.json());
  } finally {
    if (prevSha === undefined) delete process.env.JIHUI_RELEASE_SHA;
    else process.env.JIHUI_RELEASE_SHA = prevSha;
  }
});

test('catalog preserves unique IDs, references, public field allowlist and all source details', () => {
  const all = ['library', 'watchlist'].flatMap((p) =>
    ['agent-cn', 'agent-global', 'human-cn', 'human-global'].flatMap((k) => read(p + '/' + k)),
  );
  const manifest = read('manifest');
  assert.equal(new Set(all.map((x) => x.id.toLowerCase())).size, manifest.totals.library + manifest.totals.watchlist);
  assert.equal(observationAliases.get('OBS-168').id, 'AUD-HG-016');
  assert.equal(all.some(x => x.id === 'OBS-168'), false);
  const input = screenedInput(file => JSON.parse(readFileSync('app/data/' + file)));
  assert.equal(all.some(x => x.id === 'AUD-HG-016'), false);
  assert.deepEqual(new Set(input.find(x => x.id === 'AUD-HG-016').source_record_ids), new Set(['ARJ-0127','AJB-0061']));
  assert.match(publicText('{"benefit":"USD 100"}'), /USD 100/);
  assert.throws(() => publicText('{"unknown_key":"USD 100"}'));
  for (const row of all) for (const key of publicFields) assert.equal(publicText(row[key]), row[key]);

  // Unknown private/internal fields and non-string nested entries must be stripped by allowlists.
  const cleaned = cleanRecord({
    id: 'TEST-1',
    notes: '公开备注',
    evidence_urls: ['https://example.com/'],
    source_record_ids: ['SRC-1', { private_leak: 'secret' }],
    internal_secret_note: 'should-never-publish',
    policy_content_hash: 'deadbeef',
  });
  assert.equal('internal_secret_note' in cleaned, false);
  assert.equal('policy_content_hash' in cleaned, false);
  assert.deepEqual(cleaned.source_record_ids, ['SRC-1']);

  const cleanedUpdate = cleanLiveUpdate({
    id: 'u1',
    date: '2026-12-12',
    kind: 'pass',
    title: 'ok',
    summary: { private_note: 'nested-object-leak' },
    source: 'manual',
    private_note: 'must-strip',
  });
  assert.equal('private_note' in cleanedUpdate, false);
  assert.equal('summary' in cleanedUpdate, false);

  // Validator rejects tampered featured slice, tampered lifecycle total, live-update private field, and nested source_record_ids.
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'radar-deep-validate-'));
  try {
    fs.cpSync(path.resolve('public/data'), tmpDir, { recursive: true });
    const featPath = path.join(tmpDir, 'featured/human-global.json');
    const feat = JSON.parse(fs.readFileSync(featPath, 'utf8'));
    if (!feat.length) feat.push({ ...globalJobs[0] });
    feat[0].name = 'TAMPERED-FEATURED';
    const libraryPath = path.join(tmpDir, 'library/human-global.json');
    const library = JSON.parse(fs.readFileSync(libraryPath, 'utf8'));
    library[0].source_record_ids = [{ private: 'probe' }];
    fs.writeFileSync(libraryPath, JSON.stringify(library));
    fs.writeFileSync(featPath, JSON.stringify(feat, null, 2));

    const manifestPath = path.join(tmpDir, 'manifest.json');
    const manifestCopy = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    manifestCopy.totals.lifecycle.S1 = 99;
    fs.writeFileSync(manifestPath, JSON.stringify(manifestCopy, null, 2));

    const livePath = path.join(tmpDir, 'live-updates.json');
    const liveCopy = JSON.parse(fs.readFileSync(livePath, 'utf8'));
    liveCopy[0].private_note = 'leak';
    fs.writeFileSync(livePath, JSON.stringify(liveCopy, null, 2));

    const res = validateSiteData({ publicRoot: tmpDir });
    assert.equal(res.valid, false);
    assert.ok(res.errors.some((e) => e.includes('invalid source_record_ids')));
    assert.ok(res.errors.some((e) => e.includes('featured disagrees with library')));
    assert.ok(res.errors.some((e) => e.includes('manifest totals.lifecycle.S1')));
    assert.ok(res.errors.some((e) => e.includes('unapproved field private_note')));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('a homepage, a payment rail or an old review alone cannot qualify', () => {
  const sample = createEligibleSample();
  assert.ok(isTop10Eligible(sample));
  for (const change of [
    { policy_url: null },
    { confidence: 'B' },
    { recommendation: 'watch' },
    { china_access: '需核验' },
    { freshness: 'due' },
    { access_result: 'sunset_notice' },
    { access_result: 'dead_or_closed' },
    { status: 'waitlist' },
    { evidence_level: 1 },
  ]) {
    assert.equal(isTop10Eligible({ ...sample, ...change }), false);
  }
  assert.equal(scoreAgentCandidate({ ...sample, evidence_level: 2 }).breakdown.payout, 0);

  // Structural invariant on real production catalog: every agent record falls into exactly one lifecycle bucket.
  const manifest = read('manifest');
  assert.equal(
    manifest.totals.lifecycle.S1
      + manifest.totals.lifecycle.watch_all
      + manifest.totals.lifecycle.pitfall
      + manifest.totals.lifecycle.ended,
    radar.length,
  );
  assert.ok(read('top10').length <= manifest.totals.lifecycle.S1);
});

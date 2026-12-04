import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  buildTop10,
  classifyAutomation,
  classifyChinaAccess,
  classifyIncomeModel,
  isTop10Eligible,
} from '../scripts/build-site-data.mjs';
import { evaluateReleaseGate } from '../scripts/build-monitoring-report.mjs';
import {
  classifyResponse,
  evaluateAutoUpdateDecision,
} from '../scripts/auto-update-opportunities.mjs';
import { validateSiteData } from '../scripts/validate-site-data.mjs';

test('release gate blocks 175/175 read_error blindness instead of returning candidate', () => {
  const snapshot = {
    snapshot_at: '2026-09-07T03:21:21.479Z',
    data_content_hash: 'abc123',
    review: {
      data_content_hash: 'abc123',
      reviewed_count: 175,
      limited: false,
      statuses: { read_error: 175 },
      items: Array.from({ length: 175 }, (_, i) => ({
        id: `ITEM-${i}`,
        name: `Item ${i}`,
        review_status: 'read_error',
        changed_since_previous_check: null,
      })),
    },
  };
  const gate = evaluateReleaseGate(snapshot, null);
  assert.equal(gate.state, 'blocked');
  assert.equal(gate.metrics.reachable_count, 0);
  assert.equal(gate.metrics.limitation_ratio, 1);
});

test('release gate blocks partial --limit smoke runs and hash mismatch', () => {
  const limitedSnapshot = {
    snapshot_at: '2026-12-01T00:00:00Z',
    data_content_hash: 'hash-a',
    review: {
      data_content_hash: 'hash-a',
      reviewed_count: 5,
      limited: true,
      statuses: { reachable: 5 },
      items: [{ id: 'A1', review_status: 'reachable', changed_since_previous_check: false }],
    },
  };
  assert.equal(evaluateReleaseGate(limitedSnapshot, null).state, 'blocked');

  const mismatchedSnapshot = {
    snapshot_at: '2026-12-01T00:00:00Z',
    data_content_hash: 'hash-new',
    review: {
      data_content_hash: 'hash-old',
      reviewed_count: 10,
      limited: false,
      statuses: { reachable: 10 },
      items: [{ id: 'A1', review_status: 'reachable', changed_since_previous_check: false }],
    },
  };
  assert.equal(evaluateReleaseGate(mismatchedSnapshot, null).state, 'blocked');

  const healthySnapshot = {
    snapshot_at: '2026-12-01T00:00:00Z',
    data_content_hash: 'hash-ok',
    review: {
      data_content_hash: 'hash-ok',
      reviewed_count: 10,
      limited: false,
      statuses: { reachable: 9, read_error: 1 },
      items: [{ id: 'A1', review_status: 'reachable', changed_since_previous_check: false }],
    },
  };
  assert.equal(evaluateReleaseGate(healthySnapshot, null).state, 'candidate');
});

test('regex fallbacks never manufacture China access, bonus income, or autonomous API', () => {
  assert.equal(
    classifyChinaAccess({
      category: '真人国外',
      china_eligibility: 'listing_or_program_dependent；中国大陆资格、工作许可、税务与收款方式须逐条核对',
    }),
    '需核验',
  );
  assert.equal(
    classifyChinaAccess({
      category: 'Agent 国内',
      china_eligibility: '仅企业开发者可用，不接受普通个人主体',
    }),
    '需核验',
  );
  assert.equal(
    classifyIncomeModel({
      opportunity_type: '垂直职位板',
      fees_payout: 'not_found；工资、合同、平台费用或奖金以具体条目为准',
    }),
    '工资或时薪',
  );
  assert.equal(
    classifyAutomation({
      category: '真人国外',
      automation_api: 'affiliate link and approved template attribution; no autonomous earning API found',
      notes: 'Agent 可辅助制作',
    }),
    'Agent 可辅助',
  );
});

test('S1 Top 10 gate excludes stale, spend, non-withdrawable, and non-S1 items and does not pad', () => {
  const candidates = [
    {
      id: 'S1-OK-1', route_id: 'r1', is_agent_radar: true, money_direction: 'income', lifecycle_stage: 'S1',
      freshness: 'fresh', status: 'rolling', recommendation: 'priority', payout_rail_cn: '支付宝实时直达',
      liquidity_signal: '收款基建需自引流', agent_automation_role: '全自动按次或订阅收款',
      confidence: 'A', fee_model: '无前置费用', evidence_urls: ['https://example.com/1'],
    },
    {
      id: 'S1-OK-2', route_id: 'r2', is_agent_radar: true, money_direction: 'income', lifecycle_stage: 'S1',
      freshness: 'fresh', status: 'rolling', recommendation: 'priority', payout_rail_cn: 'PayPal/电汇可行',
      liquidity_signal: '成熟自带流量', agent_automation_role: '全自动按次或订阅收款',
      confidence: 'A', fee_model: '无前置费用', evidence_urls: ['https://example.com/2'],
    },
    {
      id: 'S1-DUP-ROUTE', route_id: 'r2', is_agent_radar: true, money_direction: 'income', lifecycle_stage: 'S1',
      freshness: 'fresh', status: 'rolling', recommendation: 'priority', payout_rail_cn: 'PayPal/电汇可行',
      liquidity_signal: '成熟自带流量', agent_automation_role: '全自动按次或订阅收款',
      confidence: 'B', fee_model: '无前置费用', evidence_urls: ['https://example.com/2b'],
    },
    {
      id: 'S1-STALE', route_id: 'r3', is_agent_radar: true, money_direction: 'income', lifecycle_stage: 'S1',
      freshness: 'stale', status: 'rolling', recommendation: 'priority', payout_rail_cn: '支付宝实时直达',
      evidence_urls: ['https://example.com/3'],
    },
    {
      id: 'S1-SPEND', route_id: 'r4', is_agent_radar: true, money_direction: 'spend', lifecycle_stage: 'S1',
      freshness: 'fresh', status: 'rolling', recommendation: 'priority', payout_rail_cn: '支付宝实时直达',
      evidence_urls: ['https://example.com/4'],
    },
    {
      id: 'S5-CREDITS', route_id: 'r5', is_agent_radar: true, money_direction: 'income', lifecycle_stage: 'S5',
      freshness: 'fresh', status: 'rolling', recommendation: 'avoid', payout_rail_cn: '不可提现',
      evidence_urls: ['https://example.com/5'],
    },
  ];
  assert.equal(isTop10Eligible(candidates[0]), true);
  assert.equal(isTop10Eligible(candidates[3]), false);
  assert.equal(isTop10Eligible(candidates[4]), false);
  assert.equal(isTop10Eligible(candidates[5]), false);
  const top = buildTop10(candidates);
  assert.equal(top.length, 2);
  assert.deepEqual(top.map((x) => x.id), ['S1-OK-2', 'S1-OK-1']);
});

test('validate-site-data passes real output and rejects forged Top 10 / manifest mismatch', () => {
  const real = validateSiteData();
  assert.equal(real.valid, true, real.errors.join('\n'));

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'radar-validate-neg-'));
  try {
    fs.cpSync(path.resolve('public/data'), tmpDir, { recursive: true });
    const top10Path = path.join(tmpDir, 'top10.json');
    const top10 = JSON.parse(fs.readFileSync(top10Path, 'utf8'));
    top10[0].id = 'FORGED-OUTSIDE-ID';
    top10[0].decision_score = -1;
    fs.writeFileSync(top10Path, JSON.stringify(top10, null, 2));

    const manifestPath = path.join(tmpDir, 'manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    manifest.totals.library = 999;
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

    const bad = validateSiteData({ publicRoot: tmpDir });
    assert.equal(bad.valid, false);
    assert.ok(bad.errors.some((e) => e.includes('not found in agent-radar.json')));
    assert.ok(bad.errors.some((e) => e.includes('score mismatch')));
    assert.ok(bad.errors.some((e) => e.includes('manifest totals.library')));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('auto-update classifies HTTP statuses accurately and aborts on network blindness', () => {
  assert.equal(classifyResponse({ http_status: 200, title: 'Ok', snippet: 'Active site' }), 'verified_online');
  assert.equal(classifyResponse({ http_status: 403, title: 'Just a moment...', snippet: '' }), 'access_restricted');
  assert.equal(classifyResponse({ http_status: 429, title: 'Vercel Security Checkpoint', snippet: '' }), 'access_restricted');
  assert.equal(classifyResponse({ http_status: 404, title: '', snippet: '' }), 'dead_or_closed');
  assert.equal(classifyResponse({ http_status: 410, title: '', snippet: '' }), 'dead_or_closed');
  assert.equal(classifyResponse({ http_status: 402, title: 'Deployment Paused', snippet: '' }), 'dead_or_closed');
  assert.equal(classifyResponse({ http_status: null, errText: 'TypeError: fetch failed (CERT_HAS_EXPIRED)' }), 'dead_or_closed');
  assert.equal(classifyResponse({ http_status: null, errText: 'AbortError: timeout' }), 'read_error');

  const blindRun = evaluateAutoUpdateDecision({
    results: [
      { id: 'A1', name: 'A1', collection: 'agent', is_s1: true, classification: 'read_error' },
      { id: 'A2', name: 'A2', collection: 'agent', is_s1: false, classification: 'read_error' },
      { id: 'A3', name: 'A3', collection: 'agent', is_s1: false, classification: 'verified_online' },
    ],
  });
  assert.equal(blindRun.abort, true);
});

test('auto-update routes safe diffs to auto-deploy and S1 or large dead batches to PR review', () => {
  const safeRun = evaluateAutoUpdateDecision({
    results: [
      { id: 'AG-NEW-001', name: 'SkillPay', collection: 'agent', is_s1: true, classification: 'verified_online' },
      { id: 'HC-001', name: 'A', collection: 'human-cn', is_s1: false, classification: 'verified_online' },
      { id: 'HG-001', name: 'WWR', collection: 'human-global', is_s1: false, classification: 'access_restricted' },
    ],
  });
  assert.equal(safeRun.abort, false);
  assert.equal(safeRun.needs_pr_review, false);

  const s1Down = evaluateAutoUpdateDecision({
    results: [
      { id: 'AG-NEW-001', name: 'SkillPay', collection: 'agent', is_s1: true, classification: 'dead_or_closed', http_status: 404 },
      { id: 'HC-001', name: 'A', collection: 'human-cn', is_s1: false, classification: 'verified_online' },
    ],
  });
  assert.equal(s1Down.abort, false);
  assert.equal(s1Down.needs_pr_review, true);
  assert.equal(s1Down.s1_issues.length, 1);

  const massiveDead = evaluateAutoUpdateDecision({
    results: [
      { id: 'AG-NEW-001', name: 'SkillPay', collection: 'agent', is_s1: true, classification: 'verified_online' },
      ...Array.from({ length: 11 }, (_, idx) => ({
        id: `HG-DEAD-${idx}`,
        name: `Dead ${idx}`,
        collection: 'human-global',
        is_s1: false,
        classification: 'dead_or_closed',
        http_status: 404,
      })),
    ],
  });
  assert.equal(massiveDead.abort, false);
  assert.equal(massiveDead.needs_pr_review, true);
});

test('validate-site-data rejects forged target_id in live-updates.json', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'radar-live-neg-'));
  try {
    fs.cpSync(path.resolve('public/data'), tmpDir, { recursive: true });
    const livePath = path.join(tmpDir, 'live-updates.json');
    const live = JSON.parse(fs.readFileSync(livePath, 'utf8'));
    live[0].target_id = 'NON-EXISTENT-ID';
    fs.writeFileSync(livePath, JSON.stringify(live, null, 2));
    const badLive = validateSiteData({ publicRoot: tmpDir });
    assert.equal(badLive.valid, false);
    assert.ok(badLive.errors.some((e) => e.includes('target_id NON-EXISTENT-ID not found in library')));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('auto-update classifies HTTP statuses accurately and aborts on network blindness', () => {
  assert.equal(classifyResponse({ http_status: 200, title: 'Ok', snippet: 'Active site' }), 'verified_online');
  assert.equal(classifyResponse({ http_status: 403, title: 'Just a moment...', snippet: '' }), 'access_restricted');
  assert.equal(classifyResponse({ http_status: 429, title: 'Vercel Security Checkpoint', snippet: '' }), 'access_restricted');
  assert.equal(classifyResponse({ http_status: 404, title: '', snippet: '' }), 'dead_or_closed');
  assert.equal(classifyResponse({ http_status: 410, title: '', snippet: '' }), 'dead_or_closed');
  assert.equal(classifyResponse({ http_status: 402, title: 'Deployment Paused', snippet: '' }), 'dead_or_closed');
  assert.equal(classifyResponse({ http_status: null, errText: 'TypeError: fetch failed (CERT_HAS_EXPIRED)' }), 'dead_or_closed');
  assert.equal(classifyResponse({ http_status: null, errText: 'AbortError: timeout' }), 'read_error');

  const blindRun = evaluateAutoUpdateDecision({
    results: [
      { id: 'A1', name: 'A1', collection: 'agent', is_s1: true, classification: 'read_error' },
      { id: 'A2', name: 'A2', collection: 'agent', is_s1: false, classification: 'read_error' },
      { id: 'A3', name: 'A3', collection: 'agent', is_s1: false, classification: 'verified_online' },
    ],
  });
  assert.equal(blindRun.abort, true);
});

test('auto-update routes safe diffs to auto-deploy and S1 or large dead batches to PR review', () => {
  const safeRun = evaluateAutoUpdateDecision({
    results: [
      { id: 'AG-NEW-001', name: 'SkillPay', collection: 'agent', is_s1: true, classification: 'verified_online' },
      { id: 'HC-001', name: 'A', collection: 'human-cn', is_s1: false, classification: 'verified_online' },
      { id: 'HG-001', name: 'WWR', collection: 'human-global', is_s1: false, classification: 'access_restricted' },
    ],
  });
  assert.equal(safeRun.abort, false);
  assert.equal(safeRun.needs_pr_review, false);

  const s1Down = evaluateAutoUpdateDecision({
    results: [
      { id: 'AG-NEW-001', name: 'SkillPay', collection: 'agent', is_s1: true, classification: 'dead_or_closed', http_status: 404 },
      { id: 'HC-001', name: 'A', collection: 'human-cn', is_s1: false, classification: 'verified_online' },
    ],
  });
  assert.equal(s1Down.abort, false);
  assert.equal(s1Down.needs_pr_review, true);
  assert.equal(s1Down.s1_issues.length, 1);

  const massiveDead = evaluateAutoUpdateDecision({
    results: [
      { id: 'AG-NEW-001', name: 'SkillPay', collection: 'agent', is_s1: true, classification: 'verified_online' },
      ...Array.from({ length: 11 }, (_, idx) => ({
        id: `HG-DEAD-${idx}`,
        name: `Dead ${idx}`,
        collection: 'human-global',
        is_s1: false,
        classification: 'dead_or_closed',
        http_status: 404,
      })),
    ],
  });
  assert.equal(massiveDead.abort, false);
  assert.equal(massiveDead.needs_pr_review, true);
});

test('zero-tx shells are reclassified to S5 and ended campaigns stay separate from true pitfalls', () => {
  const manifest = JSON.parse(fs.readFileSync(path.resolve('public/data/manifest.json'), 'utf8'));
  const radar = JSON.parse(fs.readFileSync(path.resolve('public/data/agent-radar.json'), 'utf8'));
  const byId = new Map(radar.map((item) => [item.id, item]));

  for (const id of ['AG-005', 'AG-013', 'AG-014', 'AG-037', 'AG-038']) {
    const item = byId.get(id);
    assert.ok(item, `Missing ${id}`);
    assert.equal(item.lifecycle_stage, 'S5');
    assert.equal(item.lifecycle_reason, 'zero_tx_shell');
  }

  assert.equal(manifest.totals.lifecycle.ended, 32);
  assert.equal(manifest.totals.lifecycle.pitfall, 18);
  assert.ok(manifest.totals.lifecycle.watch_all >= 20);
  assert.ok(typeof manifest.latest_checked === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(manifest.latest_checked));
});

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const stages = ['onboarding', 'order', 'payout'];
const allowedOrigins = ['自有流量', '平台分发', '主动接单', '客户转介', '其他', '暂无客户'];
const readProof = name => readFileSync(new URL('../public/proofs/' + name, import.meta.url), 'utf8');

function exactFields(record, names) {
  assert.deepEqual(Object.keys(record).sort(), [...names].sort(), 'Unexpected or missing case field');
}
function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

// Manual review establishes authenticity. The build checks the approved redacted
// files, their digests and chronology. Never join stages across different cases.
export function reviewCases(cases, opportunities, day, load = readProof) {
  assert.ok(Array.isArray(cases) && validDate(day));
  const channels = new Map(opportunities.map(x => [x.id, x]));
  const ids = new Set();
  const digests = new Set();
  const levels = new Map();
  for (const row of cases) {
    exactFields(row, ['id', 'channel', 'origin', 'currency', 'cost_minor', 'reviewed_at', 'approved', 'steps']);
    assert.ok(typeof row.id === 'string' && /^case-[a-z0-9-]{1,48}$/.test(row.id) && !ids.has(row.id), 'Invalid or duplicate case');
    ids.add(row.id);
    const channel = channels.get(row.channel);
    assert.ok(channel && channel.money_direction !== 'spend', 'Invalid earning channel');
    assert.ok(validDate(channel.policy_checked_at) && channel.policy_checked_at <= day
      && channel.policy_url?.startsWith('https://') && channel.evidence_urls?.includes(channel.policy_url), 'Missing policy review');
    assert.ok(row.approved === true && validDate(row.reviewed_at) && row.reviewed_at <= day, 'Review required');
    assert.ok(allowedOrigins.includes(row.origin) && ['CNY', 'USD', 'EUR', 'HKD'].includes(row.currency));
    assert.ok(row.cost_minor === null || (Number.isSafeInteger(row.cost_minor) && row.cost_minor >= 0));
    assert.ok(Array.isArray(row.steps) && row.steps.length >= 1 && row.steps.length <= 3);
    if (row.steps.length > 1) assert.notEqual(row.origin, '暂无客户');
    let previous = '';
    for (const [index, step] of row.steps.entries()) {
      exactFields(step, ['stage', 'date', 'amount_minor', 'sha256']);
      assert.equal(step.stage, stages[index], 'Missing or unordered stage');
      assert.ok(validDate(step.date) && step.date >= previous && step.date <= row.reviewed_at, 'Invalid evidence date');
      previous = step.date;
      if (index === 0) assert.equal(step.amount_minor, null);
      else assert.ok(Number.isSafeInteger(step.amount_minor) && step.amount_minor > 0, 'Positive amount required');
      const proof = load(row.id + '-' + step.stage + '.txt');
      assert.ok(proof.trim() && proof.includes(row.id) && proof.includes(row.channel)
        && proof.includes(step.stage) && proof.includes(step.date), 'Incorrect proof reference');
      if (index > 0) assert.ok(proof.split(/\r?\n/).includes(row.currency + ' ' + step.amount_minor), 'Amount mismatch');
      assert.equal(createHash('sha256').update(proof).digest('hex'), step.sha256, 'Proof changed');
      assert.ok(!digests.has(step.sha256), 'Reused proof');
      digests.add(step.sha256);
    }
    levels.set(row.channel, Math.max(levels.get(row.channel) ?? 0, 2 + row.steps.length));
  }
  return levels;
}

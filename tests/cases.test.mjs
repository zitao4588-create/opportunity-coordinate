import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { reviewCases } from '../scripts/verified-cases.mjs';
import { isTop10Eligible } from '../scripts/build-site-data.mjs';

// In-memory test values only. Never write to app/data, public/ or analytics.
const day = '2026-12-12';
const catalog = [{ id: 'fixture', policy_checked_at: day, policy_url: 'https://example.org', evidence_urls: ['https://example.org'] }];
const proof = file => {
  const stage = file.split('-').at(-1).split('.')[0];
  return ['case-test', 'fixture', stage, day, 'CNY 1'].join('\n');
};
function sample(n) {
  const steps = ['onboarding', 'order', 'payout'].slice(0,n).map((stage,index) => ({
    stage, date: day, amount_minor: index === 0 ? null : 1,
    sha256: createHash('sha256').update(proof('case-test-' + stage + '.txt')).digest('hex'),
  }));
  return { id:'case-test', channel:'fixture', origin:'自有流量', currency:'CNY', cost_minor:null,
    approved:true, reviewed_at:day, steps };
}
test('no case means no upgrade and each single case advances one stage at a time', () => {
  assert.equal(reviewCases([],catalog,day,proof).size,0);
  for (const n of [1,2,3]) {
    const level = reviewCases([sample(n)], catalog, day, proof).get('fixture');
    assert.equal(level, 2+n);
    assert.equal(isTop10Eligible({...catalog[0],evidence_level:level}),false);
  }
});
test('unreviewed, incomplete, invalid, inconsistent or personal data is rejected', () => {
  for (const mutate of [
    r=>r.approved=false, r=>r.reviewed_at='2027-01-01', r=>r.channel='other', r=>r.email='private',
    r=>r.steps.shift(), r=>r.steps[1].date='2026-12-11', r=>r.steps[0].date='2026-02-31',
    r=>r.steps[2].amount_minor=0, r=>r.steps[2].amount_minor=99,
    r=>r.steps[0].sha256='', r=>r.steps[1].raw_image='private',
  ]) {
    const row=sample(3);
    mutate(row);
    assert.throws(()=>reviewCases([row],catalog,day,proof));
  }
  assert.throws(()=>reviewCases([sample(1),sample(2)],catalog,day,proof));
  assert.throws(()=>reviewCases([sample(2)],catalog,day,()=> ''));
  assert.throws(()=>reviewCases([sample(2)],catalog,day,name=>proof(name)+' changed'));
  assert.throws(()=>reviewCases([sample(2)],[{id:'fixture'}],day,proof));
});

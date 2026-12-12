import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildTop10, buildLiveUpdates} from '../scripts/build-site-data.mjs';
const read = file => JSON.parse(readFileSync('public/data/'+file+'.json','utf8'));
const radar=read('agent-radar'), globalJobs=read('library/human-global');

test('rankings allow attrition, never pad, deduplicate and cap at ten',()=>{
  const sample=radar.find(t=>t.id==='AG-NEW-001');
  for(const n of [0,1,7,8,10,11]){
    const rows=Array.from({length:n},(_,i)=>({...sample, lifecycle_stage:'S1', freshness:'fresh', id:String(i), route_id:String(i)}));
    assert.equal(buildTop10([...rows,...rows]).length,Math.min(10,n));
  }
});
test('denials, regional limits and sunset survive generation',()=>{
  for (const id of ['HG-031','HG-033']) assert.equal(globalJobs.find(t=>t.id===id).china_access,'不可参与');
  const lookup=n=>radar.find(t=>t.id==='AG-NEW-00'+n);
  assert.equal(lookup(8).lifecycle_reason,'sunset_announced');
  assert.match(lookup(5).fees_payout,/Stripe Connect/);
  assert.match(lookup(6).fees_payout,/25%.*仅支持 PayPal/);
  assert.match(lookup(2).china_eligibility,/获批/);
  for(let n=2;n<=8;n++) assert.equal(lookup(n).top10_rank,null);
  assert.deepEqual(buildLiveUpdates({agentRadar:radar,referenceDateText:'2026-12-12'}),[]);
});

import {applyOverrides,classifyResponse,evaluateAutoUpdateDecision} from '../scripts/auto-update-opportunities.mjs';
import {verifyRelease} from '../scripts/verify-release.mjs';

test('access is independent from policy, failed reads do not refresh it',()=>{
  const results=[{id:'X',classification:'verified_online'}];
  const options={results,decision:{abort:false},dateText:'2026-12-11'};
  const once=applyOverrides(options).payload;
  const next=applyOverrides({...options,existingPayload:once,dateText:'2026-12-12'}).payload;
  assert.deepEqual(next.overrides.X,{access_checked_at:'2026-12-12',access_result:'verified_online'});
  for(const http_status of [403,429,500,503]){
    const classification=classifyResponse({http_status,title:'Unavailable'});
    assert.deepEqual(applyOverrides({...options,existingPayload:once,results:[{id:'X',classification}]}).payload,once);
  }
  const classification=classifyResponse({http_status:200,title:'文心智能体平台停服公告',snippet:'将于2026年12月31日0点停止运营'});
  assert.equal(classification,'sunset_notice');
  assert.equal(evaluateAutoUpdateDecision({results:[...results,{id:'Y',classification}]}).needs_pr_review,true);
  assert.ok(radar.find(t=>t.id==='AG-001').access_checked_at >= '2026-12-10');
});
test('wrong release, concurrent update or stale live data fails validation',()=>{
  const sha='a'.repeat(40),other='b'.repeat(40),m=read('manifest');
  const env={RELEASE_SHA:sha,CHECKOUT_SHA:sha,MAIN_SHA:sha,EXPECTED_VERSION:m.data_version};
  verifyRelease(env,m,m);
  for(const key of Object.keys(env)) assert.throws(()=>verifyRelease({...env,[key]:other},m,m));
  assert.throws(()=>verifyRelease(env,m,{...m,data_version:'old'}));
});

import {publicText,publicFields} from '../scripts/public-record.mjs';
test('catalog preserves unique IDs, references and all source details',()=>{
  const all=['library','watchlist'].flatMap(p=>['agent-cn','agent-global','human-cn','human-global'].flatMap(k=>read(p+'/'+k)));
  const manifest=read('manifest');
  assert.equal(new Set(all.map(x=>x.id.toLowerCase())).size,manifest.totals.library+manifest.totals.watchlist);
  assert.equal(all.find(x=>x.id==='OBS-168').related_library_id,'AUD-HG-016');
  assert.match(publicText('{"benefit":"USD 100"}'),/USD 100/);
  assert.throws(()=>publicText('{"unknown_key":"USD 100"}'));
  for(const row of all) for(const key of publicFields) assert.equal(publicText(row[key]),row[key]);
});

import {isTop10Eligible,scoreAgentCandidate} from '../scripts/build-site-data.mjs';
test('a homepage, a payment rail or an old review alone cannot qualify',()=>{
  const sample={...radar.find(t=>t.id==='AG-NEW-001'),lifecycle_stage:'S1',freshness:'fresh'};
  assert.ok(isTop10Eligible(sample));
  for(const change of [{policy_url:null},{confidence:'B'},{recommendation:'watch'},{china_access:'需核验'},
    {freshness:'due'},{access_result:'sunset_notice'},{status:'waitlist'},{evidence_level:1}]) {
    assert.equal(isTop10Eligible({...sample,...change}),false);
  }
  assert.equal(scoreAgentCandidate({...sample,evidence_level:2}).breakdown.payout,0);
  assert.equal(read('top10').length+read('manifest').totals.lifecycle.watch_all+
    read('manifest').totals.lifecycle.pitfall+read('manifest').totals.lifecycle.ended,radar.length);
});

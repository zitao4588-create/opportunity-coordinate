import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_AFFILIATE_DISCLOSURE,
  findOutboundTool,
  getToolsForOpportunity,
  outboundTools,
  resolveOutboundTarget,
} from '../lib/outbound-tools.mjs';
import { getQuickstartGuide, quickstartGuides } from '../lib/quickstart-guides.mjs';

const siteRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const top10 = JSON.parse(fs.readFileSync(path.join(siteRoot, 'public/data/top10.json'), 'utf8'));

test('every S1 cashable channel has a verified 3-step quickstart guide', () => {
  assert.ok(Array.isArray(top10) && top10.length >= 8);
  for (const item of top10) {
    const guide = getQuickstartGuide(item.id);
    assert.ok(guide, `Missing quickstart guide for ${item.id}`);
    assert.ok(guide.prerequisite.length > 10, `Empty prerequisite for ${item.id}`);
    assert.equal(guide.steps.length, 3, `Expected 3 quickstart steps for ${item.id}`);
    for (const step of guide.steps) {
      assert.ok(typeof step === 'string' && step.trim().length > 12);
    }
  }
  assert.equal(Object.keys(quickstartGuides).length, top10.length);
  assert.equal(getQuickstartGuide('DOES-NOT-EXIST'), null);
});

test('outbound tools default to safe HTTPS official links with zero fake affiliates', () => {
  assert.ok(Array.isArray(outboundTools) && outboundTools.length >= 6);
  const slugs = new Set();
  for (const tool of outboundTools) {
    assert.match(tool.slug, /^[a-z0-9-]+$/);
    assert.equal(slugs.has(tool.slug), false, `Duplicate slug ${tool.slug}`);
    slugs.add(tool.slug);
    assert.equal(tool.is_affiliate, false);
    assert.equal(tool.affiliate_url, null);
    const resolved = resolveOutboundTarget(tool);
    assert.ok(resolved);
    assert.equal(resolved.isAffiliate, false);
    assert.equal(resolved.rel, 'noopener noreferrer');
    assert.ok(resolved.url.startsWith('https://'));
  }

  assert.ok(findOutboundTool('PAYONEER'));
  assert.equal(findOutboundTool('../etc/passwd'), null);
  assert.equal(findOutboundTool('nonexistent-tool'), null);
});

test('resolveOutboundTarget activates affiliate URL & rel=sponsored only when valid HTTPS and enabled', () => {
  const sample = {
    slug: 'sample',
    name: 'Sample',
    official_url: 'https://official.example.com/',
    affiliate_url: 'https://official.example.com/?ref=jihui',
    is_affiliate: true,
    disclosure: '',
  };
  const active = resolveOutboundTarget(sample);
  assert.deepEqual(active, {
    url: 'https://official.example.com/?ref=jihui',
    isAffiliate: true,
    rel: 'noopener noreferrer nofollow sponsored',
    disclosure: DEFAULT_AFFILIATE_DISCLOSURE,
  });

  const insecure = resolveOutboundTarget({
    ...sample,
    affiliate_url: 'http://insecure.example.com/?ref=jihui',
  });
  assert.equal(insecure?.url, 'https://official.example.com/');
  assert.equal(insecure?.isAffiliate, false);
  assert.equal(insecure?.rel, 'noopener noreferrer');
});

test('getToolsForOpportunity pairs overseas vs domestic channels cleanly', () => {
  const overseasTools = getToolsForOpportunity({ category: 'Agent 国外', payout_rail_cn: 'PayPal/电汇可行' });
  assert.equal(overseasTools[0]?.category, 'payout');
  assert.ok(overseasTools.length <= 3);

  const domesticTools = getToolsForOpportunity({ category: 'Agent 国内', payout_rail_cn: '支付宝实时直达' });
  assert.ok(domesticTools.every((tool) => tool.category === 'infra'));
  assert.ok(domesticTools.length >= 2);
});

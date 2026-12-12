import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_AFFILIATE_DISCLOSURE,
  extractHostname,
  findOutboundTool,
  getToolsForOpportunity,
  outboundTools,
  resolveOutboundTarget,
} from '../lib/outbound-tools.mjs';
import { getQuickstartGuide, quickstartGuides } from '../lib/quickstart-guides.mjs';

const siteRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const top10 = JSON.parse(fs.readFileSync(path.join(siteRoot, 'public/data/top10.json'), 'utf8'));

test('every S1 cashable channel has a verified 3-step quickstart guide', () => {
  assert.ok(Array.isArray(top10) && top10.length <= 10);
  for (const item of top10) {
    const guide = getQuickstartGuide(item.id);
    assert.ok(guide, `Missing quickstart guide for ${item.id}`);
    assert.ok(guide.prerequisite.length > 10, `Empty prerequisite for ${item.id}`);
    assert.equal(guide.steps.length, 3, `Expected 3 quickstart steps for ${item.id}`);
    for (const step of guide.steps) {
      assert.ok(typeof step === 'string' && step.trim().length > 12);
    }
  }
  assert.ok(top10.every(({ id }) => Object.hasOwn(quickstartGuides, id)));
  assert.equal(getQuickstartGuide('DOES-NOT-EXIST'), null);
});

test('outbound tools enforce strict HTTPS & truthful affiliate disclosures', () => {
  assert.ok(Array.isArray(outboundTools) && outboundTools.length >= 6);
  const slugs = new Set();
  const bySlug = new Map();
  for (const tool of outboundTools) {
    assert.match(tool.slug, /^[a-z0-9-]+$/);
    assert.equal(slugs.has(tool.slug), false, `Duplicate slug ${tool.slug}`);
    slugs.add(tool.slug);
    bySlug.set(tool.slug, tool);
    assert.ok(typeof tool.official_url === 'string' && tool.official_url.startsWith('https://'));

    const resolved = resolveOutboundTarget(tool);
    assert.ok(resolved);
    assert.ok(resolved.url.startsWith('https://'));

    if (tool.is_affiliate === true) {
      assert.ok(
        typeof tool.affiliate_url === 'string' && tool.affiliate_url.startsWith('https://'),
        `Active affiliate ${tool.slug} must have valid HTTPS affiliate_url`,
      );
      assert.equal(resolved.url, new URL(tool.affiliate_url).href);
      assert.equal(resolved.isAffiliate, true);
      assert.equal(resolved.rel, 'noopener noreferrer nofollow sponsored');
      assert.ok(resolved.disclosure.length > 0);
    } else {
      assert.equal(tool.is_affiliate, false);
      assert.equal(tool.affiliate_url, null);
      assert.equal(resolved.url, new URL(tool.official_url).href);
      assert.equal(resolved.isAffiliate, false);
      assert.equal(resolved.rel, 'noopener noreferrer');
      assert.equal(resolved.disclosure, '官方网站直达，无推广关系。');
    }
    assert.ok(resolved.hostname.length > 3, `Missing hostname for ${tool.slug}`);
  }

  const aliyunResolved = resolveOutboundTarget(bySlug.get('aliyun'));
  assert.equal(aliyunResolved?.isAffiliate, true);
  assert.ok(aliyunResolved?.url.startsWith('https://www.aliyun.com/') && aliyunResolved.url.includes('userCode='));

  const tencentResolved = resolveOutboundTarget(bySlug.get('tencent-cloud'));
  assert.equal(tencentResolved?.isAffiliate, true);
  assert.ok(
    tencentResolved?.url.startsWith('https://cloud.tencent.com/act/cps/redirect')
      && tencentResolved.url.includes('cps_key='),
  );

  for (const nonAffiliateSlug of ['payoneer', 'wise', 'pingpong', 'cloudflare']) {
    const resolved = resolveOutboundTarget(bySlug.get(nonAffiliateSlug));
    assert.equal(resolved?.isAffiliate, false, `${nonAffiliateSlug} must remain non-affiliate until enrolled`);
  }

  assert.ok(findOutboundTool('PAYONEER'));
  assert.equal(findOutboundTool('../etc/passwd'), null);
  assert.equal(findOutboundTool('nonexistent-tool'), null);
});

test('resolveOutboundTarget activates affiliate URL & rel=sponsored only when valid HTTPS and enabled', () => {
  assert.equal(extractHostname('https://www.aliyun.com/minisite/goods?userCode=bzxj79gd'), 'aliyun.com');
  assert.equal(extractHostname('not-a-url'), '');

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
    hostname: 'official.example.com',
    isAffiliate: true,
    rel: 'noopener noreferrer nofollow sponsored',
    disclosure: DEFAULT_AFFILIATE_DISCLOSURE,
  });

  const insecure = resolveOutboundTarget({
    ...sample,
    affiliate_url: 'http://insecure.example.com/?ref=jihui',
  });
  assert.equal(insecure?.url, 'https://official.example.com/');
  assert.equal(insecure?.hostname, 'official.example.com');
  assert.equal(insecure?.isAffiliate, false);
  assert.equal(insecure?.rel, 'noopener noreferrer');
});

test('getToolsForOpportunity pairs targeted S1, overseas, and empty-pitfall channels cleanly', () => {
  const targetedSkillPay = getToolsForOpportunity({ id: 'AG-NEW-001', category: 'Agent 国内', payout_rail_cn: '支付宝实时直达' });
  assert.deepEqual(targetedSkillPay.map((tool) => tool.slug), ['cloudflare']);

  const domesticHuman = getToolsForOpportunity({ id: 'HC-001', category: '真人国内', china_access: '可参与' });
  assert.deepEqual(domesticHuman, []);

  const zeroTxPitfall = getToolsForOpportunity({ id: 'AG-005', category: 'Agent 国外', lifecycle_stage: 'S5', payout_rail_cn: '仅链上加密' });
  assert.deepEqual(zeroTxPitfall, []);

  const overseasTools = getToolsForOpportunity({ category: 'Agent 国外', payout_rail_cn: 'PayPal/电汇可行' });
  assert.equal(overseasTools[0]?.category, 'payout');
  assert.ok(overseasTools.length <= 3);

  const domesticTools = getToolsForOpportunity({ category: 'Agent 国内', payout_rail_cn: '支付宝实时直达' });
  assert.ok(domesticTools.every((tool) => tool.category === 'infra'));
  assert.equal(domesticTools[0]?.slug, 'cloudflare');
});

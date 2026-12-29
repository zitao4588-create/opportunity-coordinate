import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  extractHostname,
  findOutboundTool,
  getToolsForOpportunity,
  outboundTools,
  projectTool,
  resolveOutboundTarget,
} from '../lib/outbound-tools.mjs';
import { getQuickstartGuide, quickstartGuides } from '../lib/quickstart-guides.mjs';

const siteRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const top10 = JSON.parse(fs.readFileSync(path.join(siteRoot, 'public/data/top10.json'), 'utf8'));
const feedback = JSON.parse(fs.readFileSync(path.join(siteRoot, 'app/data/tool-feedback.json'), 'utf8'));

test('tool feedback has traceable personal accounts, limits and separate license links', () => {
  const sources = new Set();
  for (const [slug, info] of Object.entries(feedback)) {
    const tool = findOutboundTool(slug);
    assert.equal(tool?.is_affiliate, false);
    assert.ok(info.limit.length > 10 && info.notes.length > 0);
    if (info.license) assert.match(info.source, /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/blob\/(main|master)\/LICENSE$/);
    for (const note of info.notes) {
      assert.match(note.url, /^https:\/\/(x\.com\/\w+\/status\/\d+|v2ex\.com\/t\/\d+(#r\d+)?|github\.com\/[\w.-]+\/[\w.-]+\/issues\/\d+)$/);
      assert.ok(note.author.trim() && note.summary.length > 12 && !sources.has(note.url));
      assert.equal(new Date(note.date).toISOString().slice(0, 10), note.date);
      sources.add(note.url);
    }
  }
  for (const slug of ['t3-code', 'orca', 'pi', 'hermes-agent']) {
    assert.ok(feedback[slug].source && feedback[slug].notes.some(n => n.url.startsWith('https://x.com/')));
  }
});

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

test('outbound tools use HTTPS, regional order and correct merchant parameters', () => {
  const groups = name => outboundTools.filter(t => t.category === name).map(t => t.slug);
  assert.deepEqual(groups('domestic'), ['aliyun', 'tencent-cloud', 'qoder', 'workbuddy', 'trae', 'cloudbase', 'cherry-studio', 'astrbot']);
  assert.deepEqual(groups('overseas'), ['fiverr', 'google-cloud', 't3-code', 'orca', 'pi', 'hermes-agent', 'supabase', 'vercel', 'cloudflare']);
  assert.equal(outboundTools.length, groups('domestic').length + groups('overseas').length);
  assert.deepEqual(outboundTools.slice(0, 4).map(t => t.slug), ['aliyun','tencent-cloud','qoder','fiverr']);
  assert.ok(outboundTools.slice(0, 4).every(t => resolveOutboundTarget(t).isAffiliate));
  assert.match(findOutboundTool('aliyun').name, /云小站/);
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
      assert.equal(resolved.rel, 'noopener nofollow sponsored');
    } else {
      assert.equal(tool.is_affiliate, false);
      assert.equal(tool.affiliate_url, null);
      assert.equal(resolved.url, new URL(tool.official_url).href);
      assert.equal(resolved.isAffiliate, false);
      assert.equal(resolved.rel, 'noopener');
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

  const buyer = resolveOutboundTarget(bySlug.get('fiverr'));
  assert.equal(buyer?.isAffiliate, true);
  assert.match(buyer?.url, /^https:\/\/go\.fiverr\.com\/visit\/\?bta=\d+&brand=fiverrmarketplace$/);
  assert.equal(bySlug.get('fiverr')?.category, 'overseas');
  assert.ok(!outboundTools.some(t => t.slug === 'apify' && t.is_affiliate));
  for (const nonAffiliateSlug of ['cloudbase', 'google-cloud', 'cloudflare']) {
    const resolved = resolveOutboundTarget(bySlug.get(nonAffiliateSlug));
    assert.equal(resolved?.isAffiliate, false, `${nonAffiliateSlug} must remain non-affiliate until enrolled`);
  }

  for (const removed of ['payoneer', 'wise', 'pingpong', 'workbuddy-code', 'codex', 'claude-code', 'github', 'gitee', 'lingma', 'google-cloud-code', 'openclaw']) assert.equal(findOutboundTool(removed), null);
  assert.ok(findOutboundTool('WORKBUDDY'));
  assert.equal(new URL(findOutboundTool('google-cloud').official_url).hostname, 'cloud.google.com');
  assert.equal(new URL(findOutboundTool('qoder').official_url).hostname, 'www.aliyun.com');
  assert.equal(findOutboundTool('../etc/passwd'), null);
  assert.equal(findOutboundTool('nonexistent-tool'), null);
});

test('resolveOutboundTarget activates affiliate URL & rel=sponsored only when valid HTTPS and enabled', () => {
  assert.equal(extractHostname('https://www.aliyun.com/minisite/goods?userCode=bzxj79gd'), 'aliyun.com');
  assert.equal(extractHostname('not-a-url'), '');

  const sample = {
    slug: 'aliyun',
    name: 'Sample',
    official_url: 'https://www.aliyun.com/',
    affiliate_url: 'https://www.aliyun.com/minisite/goods?userCode=sample',
    is_affiliate: true,
  };
  const active = resolveOutboundTarget(sample);
  assert.deepEqual(active, {
    url: 'https://www.aliyun.com/minisite/goods?userCode=sample',
    hostname: 'aliyun.com',
    isAffiliate: true,
    rel: 'noopener nofollow sponsored',
  });

  const insecure = resolveOutboundTarget({
    ...sample,
    affiliate_url: 'http://insecure.example.com/?ref=jihui',
  });
  assert.equal(insecure?.url, 'https://www.aliyun.com/');
  assert.equal(insecure?.hostname, 'aliyun.com');
  assert.equal(insecure?.isAffiliate, false);
  assert.equal(insecure?.rel, 'noopener');
});

test('getToolsForOpportunity pairs targeted S1, overseas, and empty-pitfall channels cleanly', () => {
  const targetedSkillPay = getToolsForOpportunity({ id: 'AG-NEW-001', category: 'Agent 国内', payout_rail_cn: '支付宝实时直达' });
  assert.deepEqual(targetedSkillPay.map((tool) => tool.slug), ['cloudflare']);

  const domesticHuman = getToolsForOpportunity({ id: 'HC-001', category: '真人国内', china_access: '可参与' });
  assert.deepEqual(domesticHuman, []);

  const zeroTxPitfall = getToolsForOpportunity({ id: 'AG-005', category: 'Agent 国外', lifecycle_stage: 'S5', payout_rail_cn: '仅链上加密' });
  assert.deepEqual(zeroTxPitfall, []);

  for (const category of ['Agent 国内', 'Agent 国外','真人国外']) {
    assert.deepEqual(getToolsForOpportunity({ category, payout_rail_cn: 'PayPal/电汇可行' }), []);
  }
  assert.deepEqual(getToolsForOpportunity({id:'AG-NEW-006'}).map(t=>t.slug), ['supabase','vercel']);
  assert.deepEqual(getToolsForOpportunity({id:'AG-NEW-019'}).map(t=>t.slug), ['trae','cloudbase']);
  assert.deepEqual(getToolsForOpportunity({id:'AG-NEW-019',recommendation:'avoid'}), []);
  assert.deepEqual(getToolsForOpportunity({id:'HG-044'},outboundTools,{ 'HG-044':{tool_slugs:['fiverr','wise']}}), []);
});


test('buyer links preserve the issuer URL and reject missing, duplicate or foreign tracking fields', () => {
  const active = outboundTools.filter(t => t.is_affiliate);
  assert.deepEqual(active.map(t => t.slug).sort(), ['aliyun', 'fiverr', 'qoder', 'tencent-cloud']);
  for (const tool of active) {
    assert.equal(resolveOutboundTarget(tool).url, tool.affiliate_url);
    assert.equal(resolveOutboundTarget({ ...tool, is_affiliate: false }).isAffiliate, false);
    const original = new URL(tool.affiliate_url);
    const key = { 'tencent-cloud': 'cps_key', aliyun: 'userCode', qoder: 'userCode', fiverr: 'bta' }[tool.slug];
    for (const mutate of [
      url => url.searchParams.delete(key),
      url => url.searchParams.append(key, 'fake'),
      url => url.searchParams.set('extra', 'unexpected'),
      url => { url.hostname = 'invalid.example.com'; },
      url => { url.protocol = 'http:'; },
    ]) {
      const url = new URL(original);
      mutate(url);
      const result = resolveOutboundTarget({ ...tool, affiliate_url: url.href });
      assert.equal(result.isAffiliate, false);
      assert.equal(result.url, new URL(tool.official_url).href);
    }
  }
  assert.equal(resolveOutboundTarget({ ...active[0], slug: 'apify' }).isAffiliate, false);
});

test('Qoder CN requires the issued product URL and the same ambassador as the cloud link', () => {
  const tool = findOutboundTool('qoder');
  const primary = findOutboundTool('aliyun');
  const saved = primary.affiliate_url;
  try {
    primary.affiliate_url = 'invalid-url';
    assert.equal(resolveOutboundTarget(tool).url, tool.official_url);
  } finally {
    primary.affiliate_url = saved;
  }
  const original = new URL(tool.affiliate_url);
  assert.equal(original.origin + original.pathname, tool.official_url);
  assert.equal(original.searchParams.get('userCode'), new URL(findOutboundTool('aliyun').affiliate_url).searchParams.get('userCode'));
  for (const mutate of [
    u => u.searchParams.delete('source'), u => u.searchParams.append('source', '1'),
    u => u.searchParams.set('source', '0'), u => u.searchParams.set('userCode', 'another'),
    u => { u.pathname = '/product/qoder'; },
  ]) {
    const url = new URL(original);
    mutate(url);
    const resolved = resolveOutboundTarget({ ...tool, affiliate_url: url.href });
    assert.equal(resolved.url, tool.official_url);
    assert.equal(resolved.isAffiliate, false);
  }
  assert.deepEqual(getToolsForOpportunity({ id: 'AG-NEW-009', china_access: '需核验' }), []);
});

test('suggest optional tools only alongside a matching current project', () => {
  const item = { id: 'AG-NEW-017', recommendation: 'priority', china_access: '可参与', status: 'rolling',
    access_result: 'verified_online', freshness: 'fresh', money_direction: 'income' };
  for (const [id, slug] of [['AG-NEW-007','tencent-cloud'],['AG-NEW-009','qoder'],['AG-NEW-017','tencent-cloud'],
    ['AG-NEW-018','aliyun'],['HG-055','fiverr'],['HC-041','fiverr']]) {
    const candidate = { ...item, id };
    assert.equal(projectTool(candidate).slug, slug);
    assert.equal(getToolsForOpportunity(candidate)[0].slug, slug);
    assert.equal(projectTool(candidate, []), null);
    assert.deepEqual(getToolsForOpportunity({ ...candidate, category: 'Agent 国内', review_hold: true }), []);
  }
  for (const change of [{ status: 'closed' }, { recommendation: 'avoid' }, { review_hold: true },
    { access_result: 'read_error' }, { freshness: 'stale' }, { money_direction: 'spend' },
    { china_access: '需核验' }, { lifecycle_stage: 'S5' },
    ...['HG-043','HC-042','HC-043','HG-044','HC-033'].map(id => ({ id }))]) {
    assert.equal(projectTool({ ...item, ...change }), null);
  }
});

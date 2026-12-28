import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { resolveMonitoringConfig } from '../lib/monitoring-config.mjs';
import {
  CloudflareWebAnalyticsScript,
  SearchConsoleVerification,
  UmamiScript,
} from '../lib/monitoring-components.mjs';
import {
  MONITORING_EVENTS,
  getQueryLengthBucket,
  prepareMonitoringEvent,
  trackMonitoringEvent,
} from '../lib/monitoring.mjs';
import { resolveMonitoringDefines } from '../build/monitoring-env.mjs';

test('monitoring stays disabled without explicit configuration', () => {
  const config = resolveMonitoringConfig({});
  assert.deepEqual(config, { cloudflare: null, umami: null, googleVerification: null });
  assert.equal(renderToStaticMarkup(createElement(CloudflareWebAnalyticsScript, { cloudflare: config.cloudflare })), '');
  assert.equal(renderToStaticMarkup(createElement(UmamiScript, { umami: config.umami })), '');
  assert.equal(renderToStaticMarkup(createElement(SearchConsoleVerification, { token: config.googleVerification })), '');
  assert.equal(trackMonitoringEvent('opportunity_open', { opportunity_id: 'example' }, {}), false);
});

test('valid explicit configuration renders privacy-safe tags', () => {
  const config = resolveMonitoringConfig({
    NEXT_PUBLIC_CLOUDFLARE_WEB_ANALYTICS_TOKEN: 'cloudflare-test-token',
    NEXT_PUBLIC_UMAMI_SCRIPT_URL: 'https://analytics.example.test/script.js',
    NEXT_PUBLIC_UMAMI_WEBSITE_ID: 'test-website-id',
    GOOGLE_SITE_VERIFICATION: 'test_google_token',
  });
  const cloudflareScript = renderToStaticMarkup(createElement(CloudflareWebAnalyticsScript, {
    cloudflare: config.cloudflare,
  }));
  const script = renderToStaticMarkup(createElement(UmamiScript, { umami: config.umami }));
  const verification = renderToStaticMarkup(createElement(SearchConsoleVerification, { token: config.googleVerification }));
  assert.match(cloudflareScript, /static\.cloudflareinsights\.com\/beacon\.min\.js/);
  assert.match(cloudflareScript, /type="module"/);
  assert.match(cloudflareScript, /&quot;spa&quot;:true/);
  assert.equal(script, '');
  assert.match(verification, /name="google-site-verification"/);
});

test('Umami remains an explicit fallback when Cloudflare is absent', () => {
  const config = resolveMonitoringConfig({
    NEXT_PUBLIC_UMAMI_SCRIPT_URL: 'https://analytics.example.test/script.js',
    NEXT_PUBLIC_UMAMI_WEBSITE_ID: 'test-website-id',
  });
  const script = renderToStaticMarkup(createElement(UmamiScript, { umami: config.umami }));
  assert.match(script, /data-do-not-track="true"/);
  assert.match(script, /data-exclude-search="true"/);
});

test('invalid Cloudflare token is rejected instead of injected', () => {
  const config = resolveMonitoringConfig({
    NEXT_PUBLIC_CLOUDFLARE_WEB_ANALYTICS_TOKEN: '\"/><script>alert(1)</script>',
  });
  assert.equal(config.cloudflare, null);
});

test('Vite exposes only the four approved public monitoring variables', () => {
  const envDir = fs.mkdtempSync(path.join(os.tmpdir(), 'opportunity-monitoring-env-'));
  try {
    fs.writeFileSync(path.join(envDir, '.env.local'), [
      'NEXT_PUBLIC_CLOUDFLARE_WEB_ANALYTICS_TOKEN=file-cloudflare-token',
      'NEXT_PUBLIC_UMAMI_SCRIPT_URL=https://analytics.example.test/script.js',
      'NEXT_PUBLIC_UMAMI_WEBSITE_ID=file-website-id',
      'GOOGLE_SITE_VERIFICATION=file_google_token',
      'UNRELATED_PRIVATE_VALUE=must-not-be-defined',
      '',
    ].join('\n'));
    const defines = resolveMonitoringDefines({
      mode: 'production',
      envDir,
      processEnv: { NEXT_PUBLIC_UMAMI_WEBSITE_ID: 'process-website-id' },
    });
    assert.deepEqual(Object.keys(defines).sort(), [
      'process.env.GOOGLE_SITE_VERIFICATION',
      'process.env.NEXT_PUBLIC_CLOUDFLARE_WEB_ANALYTICS_TOKEN',
      'process.env.NEXT_PUBLIC_UMAMI_SCRIPT_URL',
      'process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID',
    ]);
    assert.equal(JSON.stringify(defines).includes('must-not-be-defined'), false);
  } finally {
    fs.rmSync(envDir, { recursive: true, force: true });
  }
});

test('search text and unapproved properties are never emitted', () => {
  assert.equal(getQueryLengthBucket('开源'), '1-3');
  assert.equal(getQueryLengthBucket('1234'), '4-10');
  assert.equal(getQueryLengthBucket('12345678901'), '11-30');
  assert.equal(getQueryLengthBucket('x'.repeat(31)), '31+');
  const event = prepareMonitoringEvent('search_used', {
    query: 'alice@example.com secret',
    query_length_bucket: '31+',
    result_count: 3,
    user_id: 'private-user',
  });
  assert.deepEqual(event, {
    eventName: 'search_used',
    data: { query_length_bucket: '31+', result_count: 3 },
  });
  assert.equal(JSON.stringify(event).includes('alice'), false);
});

test('all approved events emit only allow-listed properties', () => {
  const calls = [];
  const target = { umami: { track: (name, data) => calls.push({ name, data }) } };
  const samples = {
    opportunity_open: { opportunity_id: 'A-1', category: '真人国外', email: 'private@example.com' },
    search_used: { query_length_bucket: '4-10', result_count: 8, query: 'private' },
    filter_apply: { filter: 'freshness', value: 'fresh', result_count: 3, user_id: 'private' },
    source_click: { opportunity_id: 'A-1', source_type: 'official', entry: 'detail', url: 'https://private.example' },
    tab_switch: { view: 'human', query: 'private' },
    tool_click: { tool: 'sample', entry: 'home', url: 'private' },
    correction_click: { entry: 'footer', email: 'private' },
    save_toggle: { opportunity_id: 'A-1', state: 'added', entry: 'detail', account: 'private' },
  };
  for (const eventName of MONITORING_EVENTS) {
    assert.equal(trackMonitoringEvent(eventName, samples[eventName], target), true);
  }
  assert.deepEqual(calls.map((call) => call.name), MONITORING_EVENTS);
  assert.ok(calls.every((call) => !Object.keys(call.data).some((key) => ['query', 'url', 'email', 'user_id', 'account'].includes(key))));
});

import { POST } from '../app/metrics/[event]/route.ts';

function counterTarget(calls, hash = '') {
  return {
    location: { origin: 'https://jihui.fyi', hash },
    document: { documentElement: { dataset: { eventCounter: 'edge' } } },
    fetch: async (path, options) => { calls.push({ path, options }); },
  };
}

test('edge analytics sends only fixed event paths and isolates checks', () => {
  const calls = [];
  for (const name of MONITORING_EVENTS) {
    const target = counterTarget(calls);
    assert.ok(trackMonitoringEvent(name, {query:'secret', value:'secret'}, target));
    const {path,options} = calls.at(-1);
    assert.equal(path, '/metrics/' + name);
    assert.equal(options.body, undefined);
    assert.equal(options.credentials, 'omit');
    assert.equal(options.referrerPolicy, 'origin');
    assert.ok(trackMonitoringEvent(name, {}, counterTarget(calls, '#verify-events')));
    assert.equal(calls.at(-1).path, '/metrics/qa-' + name);
  }
  assert.ok(!JSON.stringify(calls).includes('secret'));
});

test('opt out, invalid names and nonproduction origins emit no events', () => {
  const calls = [];
  for (const navigator of [{doNotTrack:'1'},{globalPrivacyControl:true}]) {
    assert.equal(trackMonitoringEvent('source_click', {}, {...counterTarget(calls),navigator}), false);
  }
  assert.equal(trackMonitoringEvent('source_click', {}, {...counterTarget(calls),location:{origin:'https://example.org'}}), false);
  assert.equal(trackMonitoringEvent('unknown', {}, counterTarget(calls)), false);
  assert.equal(calls.length, 0);
});

test('event route accepts only same-origin allowlisted empty counts', async () => {
  const origin = 'https://jihui.fyi';
  async function status(event, headers = {}, query = '') {
    const request = new Request(origin+'/metrics/'+event+query, { method:'POST', headers:{origin,'x-jihui-event':'1', ...headers} });
    return (await POST(request, {params:Promise.resolve({event})})).status;
  }
  for (const event of MONITORING_EVENTS) {
    assert.equal(await status(event),204);
    assert.equal(await status('qa-'+event),204);
  }
  assert.equal(await status('bad'),400);
  const { outboundTools } = await import('../lib/outbound-tools.mjs');
  const paths = outboundTools.flatMap(({slug}) => ['home','pick','detail'].map(entry => slug+'--'+entry));
  for (const suffix of paths) {
    assert.equal(await status('tool_click--' + suffix),204);
    assert.equal(await status('qa-tool_click--' + suffix),204);
  }
  for (const suffix of ['wise--home','pingpong--detail','payoneer--pick','unknown--home','fiverr--private','fiverr--home--1','aliyun--pick%20']) {
    assert.equal(await status('tool_click--' + suffix),400);
  }
  assert.equal(await status('tool_click',{origin:'https://example.org'}),400);
  assert.equal(await status('tool_click',{'content-length':'4'}),400);
  assert.equal(await status('tool_click',{},'?q=secret'),400);
  assert.equal(await status('tool_click',{'sec-gpc':'1'}),400);
  const event = 'tool_click--aliyun--home';
  const withBody = new Request(origin+'/metrics/'+event, {
    method: 'POST', headers: { origin, 'x-jihui-event': '1' }, body: 'data',
  });
  assert.equal(withBody.headers.has('content-length'), false);
  assert.equal((await POST(withBody, { params: Promise.resolve({ event }) })).status, 400);
});

import { buildAnalyticsQueries, resolveWindow, summarizeAnalyticsReport } from '../scripts/query-analytics.mjs';

test('Cloudflare GraphQL analytics builder separates QA vs production events and ranks outbound & channel hits', () => {
  const win = resolveWindow(7, new Date('2026-12-13T12:00:00Z'));
  assert.equal(win.until, '2026-12-13T12:00:00.000Z');
  assert.equal(win.since, '2026-12-06T12:00:00.000Z');
  assert.throws(() => resolveWindow(45), /1 and 31/);

  const built = buildAnalyticsQueries({ zoneId: 'zone-123', since: win.since, until: win.until });
  assert.equal(built.variables.zoneTag, 'zone-123');
  assert.equal(built.variables.metricsFilter.edgeResponseStatus, 204);
  assert.equal(built.variables.outboundFilter.edgeResponseStatus, 302);
  assert.equal(built.variables.opportunitiesFilter.edgeResponseStatus, 200);

  const summary = summarizeAnalyticsReport({
    data: {
      viewer: {
        zones: [
          {
            metrics: [
              { count: 14, dimensions: { clientRequestPath: '/metrics/opportunity_open' } },
              { count: 3, dimensions: { clientRequestPath: '/metrics/qa-opportunity_open' } },
              { count: 5, dimensions: { clientRequestPath: '/metrics/tool_click' } },
            ],
            outbound: [
              { count: 9, dimensions: { clientRequestPath: '/go/aliyun' } },
              { count: 4, dimensions: { clientRequestPath: '/go/cloudflare' } },
            ],
            opportunities: [
              { count: 31, dimensions: { clientRequestPath: '/opportunities/AG-NEW-001' } },
              { count: 19, dimensions: { clientRequestPath: '/opportunities/AUD-HG-001' } },
            ],
          },
        ],
      },
    },
  });

  assert.equal(summary.production_events.opportunity_open, 14);
  assert.equal(summary.production_events.tool_click, 5);
  assert.equal(summary.qa_events.opportunity_open, 3);
  assert.equal(summary.production_total, 19);
  assert.equal(summary.qa_total, 3);
  assert.deepEqual(summary.outbound_tools.map((t) => [t.slug, t.clicks]), [
    ['aliyun', 9],
    ['cloudflare', 4],
  ]);
  assert.equal(summary.outbound_total, 13);
  assert.deepEqual(summary.top_opportunities.map((o) => [o.id, o.views]), [
    ['AG-NEW-001', 31],
    ['AUD-HG-001', 19],
  ]);
});

test('one delivery per click, limited to known tools and placements, with no production credit for tests', () => {
  const calls = [];
  for (const [tool, entry, qa] of [
    ['tencent-cloud', 'home', false], ['tencent-cloud', 'pick', false],
    ['fiverr', 'detail', false], ['fiverr', 'detail', true], ['unexpected', 'home', false],
  ]) {
    assert.ok(trackMonitoringEvent('tool_click', { tool, entry, url: 'sensitive' },
      counterTarget(calls, qa ? '#verify-events' : '')));
  }
  assert.deepEqual(calls.map(c => c.path), [
    '/metrics/tool_click--tencent-cloud--home', '/metrics/tool_click--tencent-cloud--pick',
    '/metrics/tool_click--fiverr--detail', '/metrics/qa-tool_click--fiverr--detail', '/metrics/tool_click',
  ]);
  assert.ok(!JSON.stringify(calls).includes('sensitive'));
  assert.ok(calls.every(({ options }) => !options.body && options.credentials === 'omit'));
  const metrics = calls.map(c => ({ count: 1, dimensions: {clientRequestPath: c.path} }));
  const summary = summarizeAnalyticsReport({ data: { viewer: { zones: [{ metrics }] } } });
  assert.equal(summary.production_total, 4);
  assert.equal(summary.production_events.tool_click, 4);
  assert.equal(summary.qa_events.tool_click, 1);
  assert.equal(summary.outbound_total, 0);
  assert.deepEqual(summary.direct_tool_clicks, [
    { slug: 'tencent-cloud', home: 1, pick: 1, detail: 0, total: 2 },
    { slug: 'fiverr', home: 0, pick: 0, detail: 1, total: 1 },
  ]);
});

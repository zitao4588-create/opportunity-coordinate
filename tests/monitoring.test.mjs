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
  assert.equal(await status('tool_click',{origin:'https://example.org'}),400);
  assert.equal(await status('tool_click',{'content-length':'4'}),400);
  assert.equal(await status('tool_click',{},'?q=secret'),400);
  assert.equal(await status('tool_click',{'sec-gpc':'1'}),400);
});

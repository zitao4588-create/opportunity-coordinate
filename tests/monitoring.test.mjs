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

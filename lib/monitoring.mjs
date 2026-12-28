import directory from '../app/data/outbound-tools.json' with { type: 'json' };

export const MONITORING_EVENTS = Object.freeze([
  'opportunity_open',
  'search_used',
  'filter_apply',
  'source_click',
  'save_toggle',
  'tab_switch',
  'tool_click',
  'correction_click',
]);

// One POST per click. Only these literal combinations may be used in a path.
// Neither a merchant tracking code nor a page URL belongs in the counter.
const counterPaths = new Map();
for (const { slug: tool } of directory) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(tool)) continue;
  for (const entry of ['home', 'pick', 'detail']) {
    counterPaths.set('tool_click--' + tool + '--' + entry, Object.freeze({ tool, entry }));
  }
}

export function toolCounter(name) {
  return counterPaths.get(name);
}

const allowedProperties = Object.freeze({
  opportunity_open: ['opportunity_id', 'category', 'evidence_layer', 'entry'],
  search_used: ['query_length_bucket', 'result_count'],
  filter_apply: ['filter', 'value', 'result_count'],
  source_click: ['opportunity_id', 'source_type', 'entry'],
  tab_switch: ['view'],
  tool_click: ['tool', 'entry'],
  correction_click: ['entry'],
  save_toggle: ['opportunity_id', 'state', 'entry'],
});
const queryLengthBuckets = new Set(['1-3', '4-10', '11-30', '31+']);

export function getQueryLengthBucket(value) {
  if (typeof value !== 'string') return null;
  const length = Array.from(value.trim()).length;
  if (length === 0) return null;
  if (length <= 3) return '1-3';
  if (length <= 10) return '4-10';
  if (length <= 30) return '11-30';
  return '31+';
}

function safePropertyValue(key, value) {
  if (key === 'query_length_bucket') return queryLengthBuckets.has(value) ? value : undefined;
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value !== 'string') return undefined;
  const normalized = value.trim();
  return normalized ? normalized.slice(0, 128) : undefined;
}

export function prepareMonitoringEvent(eventName, properties = {}) {
  if (!MONITORING_EVENTS.includes(eventName)) return null;
  const keys = allowedProperties[eventName];
  if (!keys || !properties || typeof properties !== 'object') return null;
  const data = {};
  for (const key of keys) {
    const value = safePropertyValue(key, properties[key]);
    if (value !== undefined && value !== '') data[key] = value;
  }
  return { eventName, data };
}

// Remember the initial fragment before the radar synchronizes its search URL.
const verificationPage = globalThis.window?.location?.hash === '#verify-events';

export function trackMonitoringEvent(eventName, properties = {}, target = globalThis.window) {
  const event = prepareMonitoringEvent(eventName, properties);
  if (!event || !target || target.navigator?.doNotTrack === '1' ||
      target.navigator?.globalPrivacyControl === true) return false;
  try {
    const qa = verificationPage || target.location?.hash === '#verify-events';
    if (!qa && typeof target.umami?.track === 'function') {
      target.umami.track(event.eventName, event.data);
      return true;
    }
    if (target.document?.documentElement?.dataset?.eventCounter !== 'edge') return false;
    const localTest = qa && ['127.0.0.1', 'localhost'].includes(target.location?.hostname);
    if (!localTest && target.location?.origin !== 'https://jihui.fyi') return false;

    // No payload, query string, account ID, full referrer or cookie.
    const candidate = event.eventName === 'tool_click'
      ? 'tool_click--' + event.data.tool + '--' + event.data.entry : '';
    const path = '/metrics/' + (qa ? 'qa-' : '') + (toolCounter(candidate) ? candidate : event.eventName);
    void target.fetch(path, {
      method: 'POST', mode: 'same-origin', credentials: 'omit', referrerPolicy: 'origin',
      keepalive: true, headers: { 'X-Jihui-Event': '1' },
    }).catch(() => {});
    return true;
  } catch {
    return false;
  }
}

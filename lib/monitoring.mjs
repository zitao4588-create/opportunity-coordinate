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

export function trackMonitoringEvent(eventName, properties = {}, target = globalThis.window) {
  const event = prepareMonitoringEvent(eventName, properties);
  const track = target?.umami?.track;
  if (!event || typeof track !== 'function') return false;
  try {
    track(event.eventName, event.data);
    return true;
  } catch {
    return false;
  }
}

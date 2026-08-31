import { createElement } from 'react';
import {
  getCloudflareScriptAttributes,
  getUmamiScriptAttributes,
} from './monitoring-config.mjs';

export function SearchConsoleVerification({ token }) {
  if (!token) return null;
  return createElement('meta', {
    name: 'google-site-verification',
    content: token,
  });
}

export function UmamiScript({ umami }) {
  const attributes = getUmamiScriptAttributes(umami);
  return attributes ? createElement('script', attributes) : null;
}

export function CloudflareWebAnalyticsScript({ cloudflare }) {
  const attributes = getCloudflareScriptAttributes(cloudflare);
  return attributes ? createElement('script', attributes) : null;
}

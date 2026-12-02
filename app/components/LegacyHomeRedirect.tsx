'use client';

import { useEffect } from 'react';

const LEGACY_WORKSPACE_KEYS = [
  'view',
  'agentView',
  'category',
  'q',
  'selected',
  'region',
  'cnPay',
  's1',
  'evidenceA',
  'fav',
];

export default function LegacyHomeRedirect() {
  useEffect(() => {
    if (!window.location.search) return;
    const params = new URLSearchParams(window.location.search);
    if (LEGACY_WORKSPACE_KEYS.some((key) => params.has(key))) {
      window.location.replace(`/radar${window.location.search}${window.location.hash}`);
    }
  }, []);

  return null;
}

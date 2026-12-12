'use client';

import { useEffect } from 'react';
import { trackMonitoringEvent } from '../../lib/monitoring.mjs';

export default function LinkEvents() {
  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest<HTMLAnchorElement>('a[data-event]');
      if (!link) return;
      const { event: name, entry, tool, source, record } = link.dataset;
      trackMonitoringEvent(name, { entry, tool, source_type: source, opportunity_id: record });
    }
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);
  return null;
}

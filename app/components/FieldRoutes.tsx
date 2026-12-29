'use client';

import { useState } from 'react';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import type { SharedAccount } from '../../lib/shared-accounts';
import type { FieldRoute } from '../../lib/opportunity-schema';
import MeasureText from './MeasureText';

export function SharedAccountLink({ group }: { group?: SharedAccount }) {
  return group ? (
    <a className="shared-account" href={group.href}>
      对照 {group.author} 文中提到的 {group.count} 项
      <ArrowRight aria-hidden="true" size={15} />
    </a>
  ) : null;
}

export default function FieldRoutes({ id, items, entry, initialIndex = 0 }: {
  id: string;
  items?: FieldRoute[];
  initialIndex?: number;
  entry: 'detail' | 'home';
}) {
  const [active, choose] = useState(items?.[initialIndex] ? initialIndex : 0);
  if (!items?.length) return null;
  return (
    <div className="earning-routes">
    {items.length > 1 && <div role="group" aria-label="选择赚钱方式">
      {items.map((route, index) => <button type="button" key={route.name} aria-pressed={index === active}
        onClick={() => choose(index)}>{route.name}</button>)}
    </div>}
    <ol aria-live="polite" className="field-routes" aria-label="具体做法与计酬">
      {items.map((route, index) => (
        <li hidden={index !== active} key={route.name}>
          <a href={route.source} data-event="source_click" data-source="evidence" data-entry={entry}
            data-record={id} target="_blank" rel="noopener noreferrer nofollow">
            {route.name}<ArrowUpRight size={15} aria-hidden="true" />
          </a>
          <span>{route.gate}</span>
          <p><MeasureText value={route.work} /></p>
          <p className="route-pay"><MeasureText value={route.pay} /></p>
        </li>
      ))}
    </ol>
    </div>
  );
}

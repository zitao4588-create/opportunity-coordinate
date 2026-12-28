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

export default function FieldRoutes({ id, items, entry }: {
  id: string;
  items?: FieldRoute[];
  entry: 'detail' | 'home';
}) {
  if (!items?.length) return null;
  return (
    <ol className="field-routes" aria-label="具体做法与计酬">
      {items.map((route) => (
        <li key={route.name}>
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
  );
}

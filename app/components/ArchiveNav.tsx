'use client';

import { useSyncExternalStore } from 'react';
import { ArrowLeft } from 'lucide-react';
import ThemeToggle from './ThemeToggle';

// A same-origin referrer carries the filter and page in the current tab. Never
// copy them onto the public detail URL, or trust an arbitrary return URL.
function previousList() {
  if (!document.referrer) return '';
  const source = new URL(document.referrer);
  return source.origin === location.origin && source.pathname === '/radar'
    ? source.pathname + source.search : '';
}
const subscribe = () => () => {};
const serverList = () => '';

export default function ArchiveNav({ meta, fallback = '/radar' }: { meta?: string; fallback?: string }) {
  const list = useSyncExternalStore(subscribe, previousList, serverList);
  return (
    <nav className="archive-nav" aria-label="返回导航">
      <div className="archive-nav-links">
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" className="archive-brand">机会坐标</a>
        <a href={list || fallback} className="archive-back-link">
          <ArrowLeft size={16} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
          返回机会库
        </a>
      </div>
      {meta && <span className="tabular archive-checked-meta">{meta}</span>}
      <ThemeToggle />
    </nav>
  );
}

'use client';

import { useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { liveUpdateKindLabels, type LiveUpdateItem } from '../../lib/opportunity-schema';
import { SlidingSegmentedRail } from './MotionPrimitives';

type UpdateFilter = 'all' | 'alert' | 'pass';

const UPDATE_FILTER_OPTIONS = [
  { id: 'all', label: '全部动态' },
  { id: 'alert', label: '避坑与停服' },
  { id: 'pass', label: '规则与观望' },
] as const;

export default function LiveUpdatesFeed({
  items,
}: {
  items: LiveUpdateItem[];
}) {
  const [filter, setFilter] = useState<UpdateFilter>('all');

  const visibleItems = useMemo(() => {
    const filtered =
      filter === 'alert'
        ? items.filter((item) => item.kind === 'warning' || item.kind === 'closed')
        : filter === 'pass'
          ? items.filter((item) => item.kind === 'pass' || item.kind === 'watch')
          : items;
    return filtered.slice(0, 6);
  }, [items, filter]);

  return (
    <div className="s1-ledger-section">
      <div className="s1-header-row">
        <h2 id="updates-heading">最新实测动态</h2>

        <SlidingSegmentedRail
          ariaLabel="按动态类型筛选"
          options={UPDATE_FILTER_OPTIONS}
          value={filter}
          onChange={setFilter}
        />
      </div>

      <div className="live-updates-list">
        {visibleItems.length === 0 ? (
          <p className="live-updates-empty">当前筛选暂无动态，可切换其它分类或进入全部机会库查看。</p>
        ) : (
          visibleItems.map((item) => {
            const href = item.target_id
              ? `/opportunities/${encodeURIComponent(item.target_id)}`
              : '/radar?view=agent&agentView=top&sort=latest';
            return (
              <a
                key={item.id}
                href={href}
                className="live-update-row"
                {...(item.target_id
                  ? { 'data-event': 'opportunity_open', 'data-entry': 'home_updates', 'data-record': item.target_id }
                  : {})}
              >
                <span className="live-update-date tabular">{item.date.slice(5)}</span>
                <span className={`live-update-kind kind-${item.kind}`}>
                  {liveUpdateKindLabels[item.kind]}
                </span>
                <div className="live-update-main">
                  <span className="live-update-title">{item.title}</span>
                  <span className="live-update-summary">{item.summary}</span>
                </div>
                <ArrowRight size={16} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
              </a>
            );
          })
        )}
      </div>

      <div className="s1-band-foot">
        <span>
          最近编辑 {items[0]?.date ?? '暂无记录'} · 仅展示人工核对的变化
        </span>
        <a href="/radar?view=agent&agentView=top&sort=latest" className="s1-workbench-link">
          查看规则精选
          <ArrowRight size={16} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}

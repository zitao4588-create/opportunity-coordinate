'use client';

import { useMemo, useState } from 'react';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { liveUpdateKindLabels, type LiveUpdateItem } from '../../lib/opportunity-schema';

type UpdateFilter = 'all' | 'alert' | 'pass';

export default function LiveUpdatesFeed({
  items,
  referenceDate,
  freshCount,
}: {
  items: LiveUpdateItem[];
  referenceDate: string;
  freshCount: number;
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

        <div className="segmented-rail" role="group" aria-label="按动态类型筛选">
          {(
            [
              { id: 'all', label: '全部动态' },
              { id: 'alert', label: '避坑与停服' },
              { id: 'pass', label: '可提现与观望' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              aria-pressed={filter === opt.id}
              className={`segmented-rail-btn btn-press ${filter === opt.id ? 'is-active' : ''}`}
              onClick={() => setFilter(opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="live-updates-list">
        {visibleItems.map((item) => {
          const href = item.target_id
            ? `/opportunities/${encodeURIComponent(item.target_id)}`
            : '/radar?view=agent&agentView=top&sort=latest';
          return (
            <a key={item.id} href={href} className="live-update-row reveal-on-scroll">
              <span className="live-update-date tabular">{item.date.slice(5)}</span>
              <span className={`live-update-kind kind-${item.kind}`}>
                {liveUpdateKindLabels[item.kind]}
              </span>
              <div className="live-update-main">
                <span className="live-update-title">{item.title}</span>
                <span className="live-update-summary">{item.summary}</span>
              </div>
              <ArrowUpRight size={16} strokeWidth={1.5} aria-hidden="true" />
            </a>
          );
        })}
      </div>

      <div className="s1-band-foot">
        <span>
          最近巡检 <span className="tabular">{referenceDate}</span>（本轮实测{' '}
          <span className="tabular">{freshCount}</span> 个平台）· 每次巡检自动同步
        </span>
        <a href="/radar?view=agent&agentView=top&sort=latest" className="s1-workbench-link">
          按最新实测查看全部
          <ArrowRight size={15} strokeWidth={1.5} aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}

'use client';

import { useMemo, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import {
  outboundTools,
  resolveOutboundTarget,
} from '../../lib/outbound-tools.mjs';
import { SlidingSegmentedRail } from './MotionPrimitives';

type OutboundToolCategory = 'payout' | 'infra';

const TOOL_CATEGORY_OPTIONS = [
  { id: 'payout', label: '海外收款与结汇' },
  { id: 'infra', label: '建站与云服务' },
] as const;

export default function OutboundToolkitBand() {
  const [category, setCategory] = useState<OutboundToolCategory>('payout');

  const visibleTools = useMemo(
    () => outboundTools.filter((tool) => tool.category === category),
    [category],
  );

  const hasAnyAffiliate = visibleTools.some((tool) => Boolean(resolveOutboundTarget(tool)?.isAffiliate));

  return (
    <div className="s1-ledger-section">
      <div className="s1-header-row">
        <h2 id="tools-heading">收款与建站常用工具</h2>

        <SlidingSegmentedRail
          ariaLabel="按工具用途切换"
          options={TOOL_CATEGORY_OPTIONS}
          value={category}
          onChange={setCategory}
        />
      </div>

      <div className="tools-ledger-list">
        {visibleTools.map((tool) => {
          const resolved = resolveOutboundTarget(tool);
          if (!resolved) return null;
          return (
            <a
              key={tool.slug}
              href={`/go/${encodeURIComponent(tool.slug)}`}
              target="_blank"
              rel={resolved.rel}
              className="tools-ledger-row reveal-on-scroll"
            >
              <div className="tools-ledger-identity">
                <span className="tools-ledger-name">{tool.name}</span>
                <span className="tools-ledger-req">{tool.requirement}</span>
              </div>
              <p className="tools-ledger-use">{tool.use_case}</p>
              <span className={`tools-ledger-badge ${resolved.isAffiliate ? 'is-affiliate' : ''}`}>
                {resolved.isAffiliate ? '含推荐' : '官网直达'}
                <ArrowUpRight size={15} strokeWidth={1.5} aria-hidden="true" />
              </span>
            </a>
          );
        })}
      </div>

      <div className="s1-band-foot">
        <span>
          {hasAnyAffiliate
            ? '标有「含推荐」的工具含站长推广链接（不影响实测评分），其余均为官方网站直达。'
            : '当前所有工具均直接跳转至官方网站主页，无推广返佣关系；后续如接入合作链接将在此显式标注。'}
        </span>
      </div>
    </div>
  );
}

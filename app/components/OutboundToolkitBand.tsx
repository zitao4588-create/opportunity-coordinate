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
  { id: 'infra', label: '建站与云服务' },
  { id: 'payout', label: '海外收款与结汇' },
] as const;

export default function OutboundToolkitBand() {
  const [category, setCategory] = useState<OutboundToolCategory>('infra');

  const visibleTools = useMemo(
    () => outboundTools.filter((tool) => tool.category === category),
    [category],
  );

  const hasAnyAffiliate = visibleTools.some((tool) => Boolean(resolveOutboundTarget(tool)?.isAffiliate));

  return (
    <div className="s1-ledger-section">
      <div className="s1-header-row">
        <h2 id="tools-heading">建站与收款常用工具</h2>

        <SlidingSegmentedRail
          ariaLabel="按工具用途切换"
          options={TOOL_CATEGORY_OPTIONS}
          value={category}
          onChange={setCategory}
        />
      </div>

      <p className="tools-ledger-disclosure">
        {hasAnyAffiliate
          ? '说明：标有「推广链接」的条目含站长返佣参数，不影响本站资料结论与评分；其余均为官方网站直达。'
          : '说明：当前全部为官方网站直达入口，无推广返佣关系；按需自助开通并核实个人适用条款。'}
      </p>

      <div className="tools-ledger-list">
        {visibleTools.map((tool) => {
          const resolved = resolveOutboundTarget(tool);
          if (!resolved) return null;
          return (
            <a
              key={tool.slug}
              data-event="tool_click" data-entry="home" data-tool={tool.slug} href={`/go/${encodeURIComponent(tool.slug)}`}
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
                {resolved.isAffiliate ? `推广 · ${resolved.hostname}` : `官网 · ${resolved.hostname}`}
                <ArrowUpRight size={16} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
              </span>
            </a>
          );
        })}
      </div>
    </div>
  );
}

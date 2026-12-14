'use client';

import { useMemo, useState } from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { SlidingSegmentedRail } from './MotionPrimitives';

export type ShowcaseChannelItem = {
  id: string;
  shortName: string;
  detailTag: string | null;
  rankLabel: string;
  rightLabel: string;
  current_supply: string;
  level?: number;
  accessLabel?: string;
  decision_score?: number | null;
  quickstart?: {
    prerequisite: string;
    steps: string[];
  } | null;
};

type ScenarioMode = 'ai' | 'cn' | 'global';

const SCENARIO_OPTIONS = [
  { id: 'ai', label: 'AI 自动赚钱' },
  { id: 'cn', label: '真人 · 国内' },
  { id: 'global', label: '真人 · 海外' },
] as const;

export default function HeroGateExperience({
  aiItems,
  cnHumanItems,
  globalHumanItems,
  totalAgent,
  cnHumanTotal,
  globalHumanTotal,
}: {
  aiItems: ShowcaseChannelItem[];
  cnHumanItems: ShowcaseChannelItem[];
  globalHumanItems: ShowcaseChannelItem[];
  totalAgent: number;
  cnHumanTotal: number;
  globalHumanTotal: number;
}) {
  const [scenario, setScenario] = useState<ScenarioMode>('ai');
  const [expandedId, setExpandedId] = useState<string>('');

  const visibleRows = useMemo(() => {
    if (scenario === 'cn') return cnHumanItems;
    if (scenario === 'global') return globalHumanItems;
    return aiItems;
  }, [scenario, aiItems, cnHumanItems, globalHumanItems]);

  const footerMeta = useMemo(() => {
    if (scenario === 'cn') {
      return {
        hint: `国内远程与外包接单（精选 ${cnHumanItems.length} 个）`,
        href: '/radar?view=human&category=human-cn',
        cta: `浏览分类 · 共 ${cnHumanTotal} 个国内接单平台`,
      };
    }
    if (scenario === 'global') {
      return {
        hint: `逐岗核对地区和工作许可（精选 ${globalHumanItems.length} 个）`,
        href: '/radar?view=human&category=human-global',
        cta: `浏览分类 · 共 ${globalHumanTotal} 个海外远程与接单`,
      };
    }
    return {
      hint: `按公开规则筛选，请另查到账凭证（共 ${aiItems.length} 个渠道）`,
      href: '/radar?view=agent&agentView=top',
      cta: `浏览分类 · 共 ${totalAgent} 个 AI 自动赚钱渠道`,
    };
  }, [scenario, aiItems.length, cnHumanItems.length, globalHumanItems.length, totalAgent, cnHumanTotal, globalHumanTotal]);

  return (
    <div className="s1-ledger-section">
      <div className="s1-header-row">
        <h2 id="s1-heading">按条件选择渠道</h2>

        <SlidingSegmentedRail
          ariaLabel="按赚钱场景切换"
          options={SCENARIO_OPTIONS}
          value={scenario}
          onChange={(next) => {
            setScenario(next);
            setExpandedId('');
          }}
        />
      </div>

      <div className="s1-list">
        {!visibleRows.length && <p className="empty-selection">暂无符合近期核验条件的精选。可浏览分类，逐项核对资格与日期。</p>}
        {visibleRows.map((item) => {
          const expanded = expandedId === item.id;
          const panelId = `s1-panel-${item.id}`;
          const hasScore = typeof item.decision_score === 'number';
          return (
            <div key={item.id} className={`s1-row-item ${expanded ? 'is-expanded' : ''}`}>
              <button
                type="button"
                className={`s1-row-trigger ${hasScore ? '' : 'is-human-row'}`}
                aria-expanded={expanded}
                aria-controls={panelId}
                onClick={() => setExpandedId((prev) => (prev === item.id ? '' : item.id))}
              >
                <span className="s1-row-rank tabular">{item.rankLabel}</span>

                <span className="s1-row-identity">
                  <span className="s1-row-short">{item.shortName}</span>
                  {item.detailTag ? <span className="s1-row-tag">{item.detailTag}</span> : null}
                </span>

                <span className="s1-row-rail">{item.rightLabel}</span>

                {hasScore ? (
                  <span className="s1-row-score tabular" title="证据完整度">L{item.level}</span>
                ) : (
                  <span className="s1-row-pill-meta" title={item.level !== undefined ? `L${item.level} · 已核规则` : undefined}>
                    {item.accessLabel ?? '国内可参与'}
                  </span>
                )}

                <span className={`s1-chevron ${expanded ? 'rotated' : ''}`} aria-hidden="true">
                  <ChevronDown size={16} strokeWidth={1.5} absoluteStrokeWidth />
                </span>
              </button>

              <div id={panelId} className="accordion-collapse" data-open={expanded ? 'true' : 'false'} inert={!expanded}>
                <div className="accordion-inner">
                  <div className="s1-expanded-box">
                    <div className="s1-expanded-main">
                      <p>{item.current_supply}</p>
                      {item.quickstart ? (
                        <div className="s1-quickstart">
                          <div className="s1-quickstart-prereq">
                            <strong>前置条件：</strong>
                            <span>{item.quickstart.prerequisite}</span>
                          </div>
                          <ol className="s1-quickstart-steps tabular">
                            {item.quickstart.steps.map((step, index) => (
                              <li key={index}>{step}</li>
                            ))}
                          </ol>
                        </div>
                      ) : null}
                    </div>
                    <a
                      href={`/opportunities/${encodeURIComponent(item.id)}`}
                      data-event="opportunity_open"
                      data-entry="home"
                      data-record={item.id}
                      className="s1-detail-link"
                    >
                      查看详细资料与官网入口
                      <ArrowRight size={16} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
                    </a>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="s1-band-foot">
        <span>{footerMeta.hint}</span>
        <a href={footerMeta.href} className="s1-workbench-link">
          {footerMeta.cta}
          <ArrowRight size={16} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}

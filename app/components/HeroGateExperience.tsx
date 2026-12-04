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
        hint: `挑出国内口碑较稳的远程与外包接单平台（共精选 ${cnHumanItems.length} 个）`,
        href: '/radar?view=human&category=human-cn',
        cta: `查看全部 ${cnHumanTotal} 个国内接单平台`,
      };
    }
    if (scenario === 'global') {
      return {
        hint: `挑出明确写明不限地区、国内可直接申请的海外平台（共精选 ${globalHumanItems.length} 个）`,
        href: '/radar?view=human&category=human-global',
        cta: `查看全部 ${globalHumanTotal} 个海外远程与接单`,
      };
    }
    return {
      hint: `已剔除需海外公司、链上加密或停服的平台（共 ${aiItems.length} 个可直接上手）`,
      href: '/radar?view=agent&agentView=top',
      cta: `查看全部 ${totalAgent} 个 AI 自动赚钱渠道`,
    };
  }, [scenario, aiItems.length, cnHumanItems.length, globalHumanItems.length, totalAgent, cnHumanTotal, globalHumanTotal]);

  return (
    <div className="s1-ledger-section">
      <div className="s1-header-row">
        <h2 id="s1-heading">精选能直接上手的渠道</h2>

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
                  <span className="s1-row-score tabular">{item.decision_score}</span>
                ) : (
                  <span className="s1-row-pill-meta">国内可参与</span>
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
                      className="s1-detail-link"
                    >
                      查看详细实测与官网入口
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

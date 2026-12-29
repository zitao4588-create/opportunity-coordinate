'use client';

import type { OutboundTool } from '../../lib/outbound-tools.mjs';
import ToolLink from './ToolLink';
import { profile } from '../../lib/participation';
import { useState } from 'react';
import { ArrowRight, ArrowUpRight, ChevronDown, SlidersHorizontal } from 'lucide-react';
import { categorySlugs, opportunityPath, type Category, type FieldReview, type FieldSource } from '../../lib/opportunity-schema';
import { SlidingSegmentedRail, useSwappingList } from './MotionPrimitives';
import FieldRoutes, { SharedAccountLink } from './FieldRoutes';
import type { SharedAccount } from '../../lib/shared-accounts';
import MeasureText from './MeasureText';
import { OpportunitySummary, ReadingFilters } from './OpportunityMarks';
import { trackMonitoringEvent } from '../../lib/monitoring.mjs';

export type ShowcaseChannelItem = Pick<FieldReview, 'test' | 'routes'> & {
  tool: OutboundTool | null;
  id: string;
  name: string;
  category: Category;
  eligibility: string;
  work: string;
  pay: string;
  policy: string;
  voice?: FieldSource;
  shared?: SharedAccount;
  caution: string;
  quickstart: { prerequisite: string; steps: string[] } | null;
};

type Scenario = 'all' | Category;

const scenarios = [
  { id: 'all', label: '全部精选' },
  { id: '真人国内', label: '国内机会' },
  { id: '真人国外', label: '海外机会' },
  { id: 'Agent 国内', label: '国内 AI' },
  { id: 'Agent 国外', label: '海外 AI' },
] as const;

function browse(category: Scenario) {
  if (category === 'all') return '/radar';
  if (category.startsWith('Agent')) return '/radar?view=agent&agentView=all&region=' + categorySlugs[category];
  return '/radar?view=human&category=' + categorySlugs[category];
}

function RowBody({ item }: { item: ShowcaseChannelItem }) {
  const { id, voice, quickstart } = item;
  return (
    <div className="s1-expanded-box">
      <div className="s1-expanded-main">
        <dl className="pick-facts">
          <div><dt>我能做吗</dt><dd><MeasureText value={item.eligibility} /></dd></div>
          <div><dt>钱怎么到手</dt><dd><MeasureText value={item.pay} /></dd></div>
          <div><dt>先做哪一步</dt><dd><MeasureText value={item.test} /></dd></div>
          <div><dt>先别投入</dt><dd><MeasureText value={item.caution} /></dd></div>
          <div><dt>具体做什么</dt><dd><MeasureText value={item.work} /></dd></div>
        </dl>
        <FieldRoutes id={id} items={item.routes} entry="home" />
        {voice && (
          <div className="voice-preview">
            <a href={voice.url} target="_blank" rel="noopener noreferrer nofollow"
              data-event="source_click" data-source="evidence" data-entry="home" data-record={id}>
              <span>{voice.by}</span>
              {voice.date && <time className="tabular" dateTime={voice.date}>{voice.date}</time>}
              <ArrowUpRight aria-hidden="true" size={15} />
            </a>
            <p><MeasureText value={voice.summary} /></p>
            <small>{voice.disclosure}</small>
          </div>
        )}
        {quickstart && (
          <div className="s1-quickstart">
            <div className="s1-quickstart-prereq"><strong>开始前　</strong>{quickstart.prerequisite}</div>
            <ol className="s1-quickstart-steps tabular">
              {quickstart.steps.map(step => <li key={step}>{step}</li>)}
            </ol>
          </div>
        )}
        <div className="pick-links">
          <a href={opportunityPath(id)} data-event="opportunity_open" data-entry="home"
            data-record={id} className="s1-detail-link">
            看完整档案与入口 <ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />
          </a>
          <a href={item.policy} target="_blank" rel="noopener noreferrer nofollow" data-event="source_click"
            data-source="evidence" data-entry="home" data-record={id}>查阅规则 <ArrowUpRight size={14} aria-hidden="true" /></a>
          <SharedAccountLink group={item.shared} />
        </div>
        {item.tool && <ToolLink tool={item.tool} placement="pick" />}
      </div>
    </div>
  );
}

// Render long notes only on demand. Independent rows keep the next tapped
// heading in place even when a previously opened story is taller than a screen.
function PickRow({ item, index }: { item: ShowcaseChannelItem; index: number }) {
  const [open, setOpen] = useState<boolean | null>(null);
  const panelId = 's1-panel-' + item.id;
  function toggle(trigger: HTMLButtonElement) {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen) {
      trackMonitoringEvent('opportunity_open', {
        opportunity_id: item.id,
        category: item.category,
        evidence_layer: 'home_pick',
        entry: 'home',
      });
    }
    if (open) return;
    const rect = trigger.getBoundingClientRect();
    const pinned = trigger.closest('.pick-ledger')?.querySelector('.pick-controls')?.clientHeight ?? 0;
    if (rect.top >= pinned && rect.bottom < window.innerHeight - 180) return;
    // A disclosure tapped near the bottom should reveal its first few lines.
    const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
    requestAnimationFrame(() => {
      if (trigger.isConnected && trigger.getAttribute('aria-expanded') === 'true') {
        trigger.scrollIntoView({block:'start', behavior});
      }
    });
  }
  return (
    <div className={'s1-row-item' + (open ? ' is-expanded' : '')} data-pick={item.id}>
      <button type="button" className="s1-row-trigger opportunity-line" aria-expanded={Boolean(open)}
        aria-controls={panelId} onClick={event => toggle(event.currentTarget)}>
        <OpportunitySummary rank={index + 1} id={item.id} name={item.name} voice={item.voice} />
        <span className={'s1-chevron' + (open ? ' rotated' : '')} aria-hidden="true">
          <ChevronDown size={16} strokeWidth={1.5} />
        </span>
      </button>
      <div id={panelId} className="accordion-collapse" data-open={Boolean(open)} inert={!open}>
        <div className="accordion-inner">{open !== null && <RowBody item={item} />}</div>
      </div>
    </div>
  );
}

export default function HeroGateExperience({ items, counts, total, checked }: {
  items: ShowcaseChannelItem[];
  counts: Record<Category, number>;
  total: number;
  checked: string;
}) {
  const [scenario, select, panel] = useSwappingList<Scenario>('all');
  const [voicesOnly, setVoicesOnly] = useState(false);
  const [audience, setAudience] = useState('');
  const list = items.filter(item => (scenario === 'all' || item.category === scenario)
    && (!audience || profile(item.id).tags.includes(audience)));
  const [path, query] = browse(scenario).split('?');
  const params = new URLSearchParams(query);
  if (audience) params.set('audience', audience);
  if (voicesOnly) params.set('feedback', '1');
  const withVoices = list.filter(item => item.voice);
  const rows = voicesOnly ? withVoices : list;
  const available = scenario === 'all' ? total : counts[scenario];
  function showFirstMatch() {
    const list = panel.current;
    if (!list) return;
    const offset = list.getBoundingClientRect().top - (list.previousElementSibling?.clientHeight ?? 0);
    if (offset < -2) window.scrollBy({top:offset,behavior:'instant'});
  }
  return (
    <div className="s1-ledger-section pick-ledger">
      <div className="s1-header-row">
        <h2 id="s1-heading">本期精选</h2>
        <details className="pick-method">
          <summary><SlidersHorizontal size={14} aria-hidden="true" />怎么选的</summary>
          <p>先看是否有实际需求或可用的销售渠道，再查参与资格、交付要求、付款方与成本。无法确认的项目不进机会库。</p>
          <p>先看这条赚钱方式适合多少人，再看门槛、成本、结算和实际经历。不同职业和收入方式穿插展示，序号不代表收入高低。</p>
          <p>小白友好指初次尝试成本低，不保证有收入。作者自述与平台报价分开记录，推广关系不影响排序。最近核对于 {checked}。</p>
        </details>
      </div>
      <div className="pick-controls">
        <SlidingSegmentedRail ariaLabel="按赚钱场景切换" options={scenarios} value={scenario} onChange={next => { if (scenario !== next) { showFirstMatch(); select(next); } }} />
        <div className="pick-actions">
          <ReadingFilters audience={audience} feedback={voicesOnly}
            onAudience={value => {
              showFirstMatch();
              setAudience(value);
              trackMonitoringEvent('filter_apply', { filter: 'audience', value: value || 'all', result_count: rows.length });
            }}
            onToggle={() => {
              showFirstMatch();
              const next = !voicesOnly;
              setVoicesOnly(next);
              trackMonitoringEvent('filter_apply', { filter: 'feedback', value: next, result_count: rows.length });
            }} />
          <span className="pick-count tabular" role="status">{rows.length} 项</span>
        </div>
      </div>
      <div ref={panel} className="switch-viewport">
        <div className="s1-list switch-surface" key={scenario + audience + Number(voicesOnly)}>
          {rows.map((item, index) => <PickRow key={item.id} item={item} index={index} />)}
          {!rows.length && <p className="empty-selection">{voicesOnly ? '这组暂时没有可引用的真人经历。关闭反馈筛选可查看其他项目。' : '这组暂时没有符合近期核对条件的精选。'}</p>}
        </div>
      </div>
      <div className="s1-band-foot">
        <a className="s1-workbench-link" href="#picks">回到筛选 ↑</a>
        <a href={path + (params.size ? "?" + params : "")} className="s1-workbench-link">
          {audience || voicesOnly ? '在机会库继续筛选' : '浏览' + (scenario === 'all' ? '机会库' : '该分类') + '全部 ' + available + ' 项'}
          <ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}

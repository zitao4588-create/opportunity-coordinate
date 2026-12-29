'use client';

import { ArrowUpRight, MessageCircle } from 'lucide-react';
import { useState } from 'react';
import { outboundTools, type OutboundTool, type OutboundToolCategory } from '../../lib/outbound-tools.mjs';
import feedback from '../data/tool-feedback.json';
import { EditorialDialog, SlidingSegmentedRail, useSwappingList } from './MotionPrimitives';
import ToolLink from './ToolLink';

const categories = [
  { id: 'all', label: '全部' },
  { id: 'domestic', label: '国内' },
  { id: 'overseas', label: '国外' },
] as const;

type Feedback = {
  license?: string;
  source?: string;
  limit: string;
  notes: { author: string; date: string; url: string; summary: string }[];
};
const byTool: Partial<Record<string, Feedback>> = feedback;

function ToolFeedback({ details }: { details: Feedback }) {
  return (
    <>
      {details.notes.map(note => (
        <article key={note.url} className="tool-feedback-note">
          <header>
            <strong>{note.author}</strong>
            <time dateTime={note.date}>{note.date}</time>
          </header>
          <p>{note.summary}</p>
          <a href={note.url} target="_blank" rel="noopener noreferrer">
            {note.url.startsWith('https://x.com/') ? '查看 X 原帖' : '查看原帖'}
            <ArrowUpRight size={14} aria-hidden="true" />
          </a>
        </article>
      ))}
      <div className="tool-feedback-limit">
        <strong>使用前留意</strong>
        <p>{details.limit}</p>
        {details.source && (
          <a href={details.source} target="_blank" rel="noopener noreferrer">
            {details.license} 开源许可 <ArrowUpRight size={14} aria-hidden="true" />
          </a>
        )}
      </div>
    </>
  );
}

export default function OutboundToolkitBand() {
  const [category, setCategory, panel] = useSwappingList<OutboundToolCategory | 'all'>('all');
  const [selected, select] = useState<OutboundTool | null>(null);
  const details = selected && byTool[selected.slug];
  return (
    <div className="s1-ledger-section">
      <div className="s1-header-row">
        <h2 id="tools-heading">开工工具</h2>
        <SlidingSegmentedRail ariaLabel="按工具地区切换" options={categories}
          value={category} onChange={setCategory} />
      </div>
      <div ref={panel} className="switch-viewport">
        <div className="tools-ledger-list switch-surface" key={category}>
          {outboundTools.filter(tool => category === 'all' || tool.category === category).map(tool => {
            const info = byTool[tool.slug];
            return (
              <div key={tool.slug} className="tool-entry reveal-on-scroll">
                <ToolLink tool={tool} placement="home" />
                {info && (
                  <button type="button" className="tool-feedback-trigger btn-press"
                    aria-label={`查看 ${tool.name} 的 ${info.notes.length} 条使用反馈`}
                    aria-haspopup="dialog" onClick={() => select(tool)}>
                    <MessageCircle size={14} aria-hidden="true" />
                    使用反馈
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <EditorialDialog open={!!details} sheet onRequestClose={() => select(null)}
        title={selected ? `${selected.name} · 使用反馈` : '使用反馈'}>
        {details && <ToolFeedback details={details} />}
      </EditorialDialog>
    </div>
  );
}

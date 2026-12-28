'use client';

import { useId, useState } from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { opportunityPath } from '../../lib/opportunity-schema';

// Wrap short instructions at punctuation, conjunctions or the next action.
// Keep the original characters, and let very long phrases break if needed.
function GuideCopy({ text }: { text: string }) {
  const phrases = text.match(/.{2,}?(?:[，、后]|(?=与|确认))|[\s\S]+/gu) ?? [text];
  return phrases.map((phrase, index) => (
    <span key={index} className="guide-phrase">{phrase}</span>
  ));
}

// Draw the waterway once and reuse its curves for the banks and the glint.
// The illustration is part of the card, so it needs no second photo download.
function GuideMap() {
  const course = useId();
  const ref = `#${course}`;
  return (
    <span className="stack-map" aria-hidden="true">
      <svg viewBox="0 0 320 180" fill="none" focusable="false">
        <defs>
          <path id={course} pathLength="1"
            d="M-56 319C69 246 24 203 97 172Q131 159 134 142C143 106 211 128 206 89S261 78 267 37C273 4 308 7 315-30S389-82 441-126" />
        </defs>
        <g stroke="currentColor">
          <use href={ref} strokeWidth="224" opacity=".04" />
          <use href={ref} strokeWidth="112" opacity=".055" />
          <use href={ref} strokeWidth="52" opacity=".075" />
          <g opacity=".27" strokeWidth=".85">
            {[-124, -88, -72, -43, -35, 32, 45, 78, 96, 142].map((x) => (
              <use key={x} href={ref} transform={`translate(${x})`} />
            ))}
          </g>
          <use href={ref} strokeWidth="17" opacity=".24" />
          <use href={ref} strokeWidth="7" opacity=".82" />
          <use href={ref} stroke="var(--surface)" strokeWidth="1.5" opacity=".82" />
          <use href={ref} className="stack-current" strokeWidth="3" strokeLinecap="round" />
          {[[134, 142], [206, 89], [267, 37]].map(([x, y]) => (
            <g key={x} transform={`translate(${x} ${y})`} className="stack-point">
              <circle r="17" fill="currentColor" opacity=".16" />
              <circle r="9" strokeWidth="2" fill="var(--surface)" />
              <circle r="4" fill="currentColor" />
            </g>
          ))}
        </g>
      </svg>
    </span>
  );
}

export default function QuickstartStack({ id, name, guide }: {
  id: string;
  name: string;
  guide: { prerequisite: string; steps: string[] };
}) {
  const [expanded, setExpanded] = useState(false);
  const panel = useId();
  return (
    <section className="step-stack" aria-label={`${name}上手指南`} data-expanded={expanded}>
      <button
        type="button" className="stack-cover"
        aria-expanded={expanded} aria-controls={panel}
        onClick={() => setExpanded(!expanded)}
      >
        <GuideMap />
        <span className="stack-title">{name}<span>{guide.steps.length} 步上手</span></span>
        <span className="stack-prerequisite"><GuideCopy text={guide.prerequisite} /></span>
        <span className="stack-disclosure">
          {expanded ? '收起步骤' : '展开步骤'}
          <ChevronDown size={16} absoluteStrokeWidth strokeWidth={1.5} aria-hidden="true" />
        </span>
      </button>
      <div id={panel} className="accordion-collapse" data-open={expanded} inert={!expanded}>
        <div className="accordion-inner">
          <ol className="stack-pages">
            {guide.steps.map((step, index) => (
              <li key={step}>
                <span className="tabular" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                <span className="stack-step"><GuideCopy text={step} /></span>
              </li>
            ))}
          </ol>
          <a className="s1-detail-link" href={opportunityPath(id)}
            data-event="opportunity_open" data-entry="radar" data-record={id}>
            核对参与条件和参考链接
            <ArrowRight size={16} absoluteStrokeWidth strokeWidth={1.5} aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}

'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Info } from 'lucide-react';

type Notice = { message: string; info: boolean; id: number };

// A manual popover can sit above an open native sheet without stealing focus.
function FeedbackIsland({ notice }: { notice: Notice | null }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !notice) return;
    if (el.showPopover && !el.matches(':popover-open')) el.showPopover();
    return () => { el.hidePopover?.(); };
  }, [notice]);

  return (
    <div ref={ref} popover="manual" role="status" aria-atomic="true" className="feedback-island">
      {notice && (
        <div key={notice.id} className="feedback-pill">
          {notice.info
            ? <Info size={18} absoluteStrokeWidth strokeWidth={1.5} aria-hidden="true" />
            : <Check size={18} absoluteStrokeWidth strokeWidth={2} aria-hidden="true" />}
          <span>{notice.message}</span>
        </div>
      )}
    </div>
  );
}

export function useActionFeedback() {
  const [notice, setNotice] = useState<Notice | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const show = useCallback((message: string, info = false) => {
    window.clearTimeout(timer.current);
    setNotice({ message, info, id: performance.now() });
    timer.current = window.setTimeout(() => setNotice(null), 2400);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return { show, feedback: <FeedbackIsland notice={notice} /> };
}

// Only run on explicit removal. The origin may unmount in the same click.
export function dissolve(target: HTMLElement) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !target.animate) return;
  const bounds = target.getBoundingClientRect();
  const layer = document.createElement('span');
  layer.setAttribute('aria-hidden', 'true');
  layer.className = 'dissolve-origin';
  layer.style.left = `${bounds.left + bounds.width / 2}px`;
  layer.style.top = `${bounds.top + bounds.height / 2}px`;
  layer.setAttribute('popover', 'manual');
  document.body.appendChild(layer);
  layer.showPopover?.();

  const flight = Array.from({ length: 12 }, (_, i) => {
    const particle = document.createElement('i');
    layer.appendChild(particle);
    const angle = (i / 12) * Math.PI * 2;
    const radius = 24 + i % 4 * 6;
    const x = Math.cos(angle);
    const y = Math.sin(angle);
    return particle.animate([
      { opacity: 0, transform: `translate(${x * 6}px, ${y * 6}px) scale(.4)` },
      { opacity: .92, offset: .18 },
      { opacity: 0, transform: `translate(${x * radius}px, ${y * radius - 14}px) scale(.15)` },
    ], { duration: 360 + (i % 3) * 52, easing: 'cubic-bezier(.16,.65,.38,1)', fill: 'both' }).finished;
  });
  Promise.allSettled(flight).then(() => layer.remove());
}

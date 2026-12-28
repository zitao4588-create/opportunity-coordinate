'use client';

import {
  memo,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { X } from 'lucide-react';

// Keep the moving highlight, keyboard focus and scrolled position together.
function navigateOptions(event: KeyboardEvent<HTMLElement>) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  const options = Array.from(event.currentTarget.querySelectorAll('button:not(:disabled)')) as HTMLButtonElement[];
  const current = options.indexOf(event.target as HTMLButtonElement);
  if (current === -1) return;
  event.preventDefault();
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1
    : (current + (event.key === 'ArrowRight' ? 1 : -1) + options.length) % options.length;
  options[next].focus({ preventScroll: true });
  options[next].click();
}

function revealOption(container: HTMLElement, option: HTMLElement) {
  if (container.scrollWidth <= container.clientWidth) return;
  const x = option.offsetLeft;
  if (x >= container.scrollLeft && x + option.offsetWidth <= container.scrollLeft + container.clientWidth) return;
  container.scrollTo({ left: x + (option.offsetWidth - container.clientWidth) / 2,
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
}

/** Capture the visible height on a tab change, including interrupted transitions.
 *  The list returns to intrinsic sizing as soon as the animation completes. */
export function useSwappingList<T extends string>(initial: T) {
  const [key, setKey] = useState(initial);
  const root = useRef<HTMLDivElement>(null);
  const from = useRef<number | null>(null);
  const select = (next: T) => {
    from.current = root.current?.offsetHeight ?? null;
    setKey(next);
  };
  useLayoutEffect(() => {
    const list = root.current;
    const oldHeight = from.current;
    from.current = null;
    if (!list?.animate || oldHeight === null || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const height = list.offsetHeight;
    if (Math.abs(height - oldHeight) < 2) return;
    const resize = list.animate([
      { height: `${oldHeight}px`, overflow: 'clip' },
      { height: `${height}px`, overflow: 'clip' },
    ], { duration: 270, easing: 'cubic-bezier(.22,.84,.18,1)' });
    return () => resize.cancel();
  }, [key]);
  return [key, select, root] as const;
}

/** Interruptible smooth numeric roll respecting prefers-reduced-motion. */
export function AnimatedNumber({
  value,
  className = '',
}: {
  value: number;
  className?: string;
}) {
  const [display, setDisplay] = useState(value);
  const currentRef = useRef(value);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      currentRef.current = value;
      const t = window.setTimeout(() => setDisplay(value), 0);
      return () => window.clearTimeout(t);
    }

    const from = currentRef.current;
    if (from === value) return;
    const duration = 240;
    const start = performance.now();

    const step = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(from + (value - from) * eased);
      currentRef.current = next;
      setDisplay(next);
      if (progress < 1) {
        rafRef.current = window.requestAnimationFrame(step);
      } else {
        currentRef.current = value;
      }
    };

    rafRef.current = window.requestAnimationFrame(step);
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, [value]);

  return <span className={`tabular ${className}`}>{String(display)}</span>;
}

/** Shared-element gliding underline tab container driven purely by GPU transform. */
export function SlidingTabList({
  role = 'tablist',
  ariaLabel,
  className = '',
  activeKey,
  children,
}: {
  role?: 'tablist' | 'navigation';
  ariaLabel: string;
  className?: string;
  activeKey: string;
  children: ReactNode;
}) {
  const containerRef = useRef<HTMLElement | null>(null);
  const [indicator, setIndicator] = useState<{ x: number; w: number; ready: boolean; animate: boolean }>({
    x: 0,
    w: 0,
    ready: false,
    animate: false,
  });

  const measure = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const active = el.querySelector<HTMLElement>('[aria-selected="true"], [aria-pressed="true"]');
    if (!active) {
      setIndicator((prev) => (prev.ready ? { ...prev, ready: false, animate: false } : prev));
      return;
    }
    const x = active.offsetLeft + 8;
    const w = Math.max(16, active.offsetWidth - 16);
    revealOption(el, active);
    setIndicator((prev) =>
      prev.ready && prev.x === x && prev.w === w
        ? prev
        : { x, w, ready: true, animate: prev.animate },
    );
  }, []);

  useLayoutEffect(() => {
    measure();
  }, [activeKey, measure]);

  useEffect(() => {
    if (!indicator.ready || indicator.animate) return;
    const raf = window.requestAnimationFrame(() => {
      setIndicator((prev) => (prev.ready && !prev.animate ? { ...prev, animate: true } : prev));
    });
    return () => window.cancelAnimationFrame(raf);
  }, [indicator.ready, indicator.animate]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(el);
    Array.from(el.children).forEach((child) => {
      if (child instanceof HTMLElement && !child.classList.contains('tab-glide-indicator')) {
        ro.observe(child);
      }
    });
    return () => ro.disconnect();
  }, [measure, ariaLabel]);

  const indicatorEl = (
    <span
      className="tab-glide-indicator"
      data-ready={indicator.ready ? 'true' : 'false'}
      aria-hidden="true"
      style={{
        opacity: indicator.ready ? 1 : 0,
        transform: `translate3d(${indicator.x}px, 0, 0) scaleX(${indicator.w})`,
      }}
    />
  );

  if (role === 'navigation') {
    return (
      <nav
        ref={(node) => {
          containerRef.current = node;
        }}
        aria-label={ariaLabel}
        onKeyDown={navigateOptions}
        data-glide-ready={indicator.ready ? 'true' : 'false'}
        data-glide-animate={indicator.animate ? 'true' : 'false'}
        className={`sliding-tablist ${className}`}
      >
        {children}
        {indicatorEl}
      </nav>
    );
  }

  return (
    <div
      ref={(node) => {
        containerRef.current = node;
      }}
      role="tablist"
      aria-label={ariaLabel}
      onKeyDown={navigateOptions}
      data-glide-ready={indicator.ready ? 'true' : 'false'}
      data-glide-animate={indicator.animate ? 'true' : 'false'}
      className={`sliding-tablist ${className}`}
    >
      {children}
      {indicatorEl}
    </div>
  );
}

// Hold the last render through the exit, including when Back changes the selected row.
const DialogContents = memo(function DialogContents({ children }: { open: boolean; children: ReactNode }) {
  return children;
}, (_, next) => !next.open);

/** Native focus trapping, a reversible exit, and direct manipulation on touch screens. */
export function EditorialDialog({
  open,
  title,
  sheet = false,
  onRequestClose,
  children,
}: {
  open: boolean;
  title: string;
  sheet?: boolean;
  onRequestClose: () => void;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
  const backdropDown = useRef(false);
  const dragStateRef = useRef<{
    active: boolean;
    startY: number;
    lastY: number;
    lastTime: number;
    velocity: number;
    dy: number;
  }>({ active: false, startY: 0, lastY: 0, lastTime: 0, velocity: 0, dy: 0 });

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.style.transition = '';
    dialog.style.transform = '';
    if (open) {
      dialog.removeAttribute('data-closing');
      if (!dialog.open) dialog.showModal();
      dialog.scrollTop = 0;
      return;
    }
    if (!dialog.open) return;
    // Keep the native top layer until the content and scrim finish animating.
    dialog.setAttribute('data-closing', '');
    let cancelled = false;
    const finish = () => {
      if (!cancelled && dialog.open) dialog.close();
    };
    const timer = window.setTimeout(finish, 380);
    Promise.allSettled(dialog.getAnimations().map((a) => a.finished)).then(finish);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, title]);

  function onBackdrop(event: ReactPointerEvent<HTMLDialogElement>) {
    if (event.target !== event.currentTarget) return false;
    const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
    return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
  }

  function onHeaderPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!sheet || !event.isPrimary || event.button !== 0 || window.innerWidth >= 1120) return;
    if ((event.target as HTMLElement).closest('button')) return;
    const dialog = dialogRef.current;
    if (!dialog) return;

    dragStateRef.current = {
      active: true,
      startY: event.clientY,
      lastY: event.clientY,
      lastTime: performance.now(),
      velocity: 0,
      dy: 0,
    };
    dialog.style.transition = 'none';
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onHeaderPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!sheet || !dragStateRef.current.active) return;
    const dialog = dialogRef.current;
    if (!dialog) return;

    const now = performance.now();
    const rawDy = event.clientY - dragStateRef.current.startY;
    const dt = Math.max(8, now - dragStateRef.current.lastTime);
    const instantV = (event.clientY - dragStateRef.current.lastY) / dt;

    dragStateRef.current.velocity = dragStateRef.current.velocity * 0.4 + instantV * 0.6;
    dragStateRef.current.lastY = event.clientY;
    dragStateRef.current.lastTime = now;

    const mappedY = rawDy >= 0 ? rawDy : -Math.pow(Math.abs(rawDy), 0.72);
    dragStateRef.current.dy = mappedY;
    dialog.style.transform = `translate3d(0, ${mappedY.toFixed(1)}px, 0)`;
  }

  function onHeaderPointerEnd(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragStateRef.current;
    if (!drag.active || !event.isPrimary) return;
    const dialog = dialogRef.current;
    drag.active = false;
    if (!dialog) return;

    const flick = drag.dy > 16 && drag.velocity > 0.55 && performance.now() - drag.lastTime < 100;
    if (event.type !== 'pointercancel' && (drag.dy > 110 || flick)) {
      onRequestClose();
    } else {
      dialog.style.transition = '';
      dialog.style.transform = '';
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className={`editorial-dialog ${sheet ? 'sheet-dialog' : ''}`}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        if (open) onRequestClose();
      }}
      onClose={(event) => {
        if (event.currentTarget.open) return;
        setMounted(false);
        if (open) onRequestClose();
      }}
      onPointerDown={(event) => { backdropDown.current = onBackdrop(event); }}
      onPointerUp={(event) => {
        if (open && backdropDown.current && onBackdrop(event)) onRequestClose();
        backdropDown.current = false;
      }}
    >
      {mounted && (
        <DialogContents open={open}>
          <div
            className={`dialog-header ${sheet ? 'is-draggable' : ''}`}
            onPointerDown={onHeaderPointerDown}
            onPointerMove={onHeaderPointerMove}
            onPointerUp={onHeaderPointerEnd}
            onPointerCancel={onHeaderPointerEnd}
          >
            {sheet ? <span className="sheet-grabber" aria-hidden="true" /> : null}
            <div className="dialog-header-row">
              <h2>{title}</h2>
              <button
                type="button"
                className="dialog-close-btn btn-press"
                aria-label="关闭窗口"
                onClick={onRequestClose}
              >
                <X size={18} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
              </button>
            </div>
          </div>
          <div className="dialog-body">{children}</div>
        </DialogContents>
      )}
    </dialog>
  );
}

/** Shared-element gliding pill segmented control driven purely by GPU transform & width. */
export function SlidingSegmentedRail<T extends string>({
  ariaLabel,
  options,
  value,
  onChange,
  className = '',
}: {
  ariaLabel: string;
  options: ReadonlyArray<{ id: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  const railRef = useRef<HTMLDivElement | null>(null);
  const [thumb, setThumb] = useState<{ x: number; w: number; ready: boolean; animate: boolean }>({
    x: 0,
    w: 0,
    ready: false,
    animate: false,
  });

  const measure = useCallback(() => {
    const el = railRef.current;
    if (!el) return;
    const active = el.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!active) return;
    const x = active.offsetLeft;
    const w = active.offsetWidth;
    revealOption(el, active);
    setThumb((prev) =>
      prev.ready && prev.x === x && prev.w === w
        ? prev
        : { x, w, ready: true, animate: prev.animate },
    );
  }, []);

  useLayoutEffect(() => {
    measure();
  }, [value, measure]);

  useEffect(() => {
    if (!thumb.ready || thumb.animate) return;
    const raf = window.requestAnimationFrame(() => {
      setThumb((prev) => (prev.ready && !prev.animate ? { ...prev, animate: true } : prev));
    });
    return () => window.cancelAnimationFrame(raf);
  }, [thumb.ready, thumb.animate]);

  useEffect(() => {
    const el = railRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(el);
    Array.from(el.children).forEach((child) => {
      if (child instanceof HTMLButtonElement) {
        ro.observe(child);
      }
    });
    return () => ro.disconnect();
  }, [measure, options]);

  return (
    <div
      ref={railRef}
      className={`segmented-rail ${className}`.trim()}
      role="group"
      aria-label={ariaLabel}
      onKeyDown={navigateOptions}
      data-glide-ready={thumb.ready ? 'true' : 'false'}
      data-glide-animate={thumb.animate ? 'true' : 'false'}
    >
      <span className="liquid-track" aria-hidden="true"
        style={{ '--thumb-x': `${thumb.x}px`, '--thumb-width': `${thumb.w}px` } as CSSProperties}>
        <span className="segmented-thumb" />
        <span className="liquid-tail" />
      </span>
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          aria-pressed={value === opt.id}
          data-label={opt.label}
          className={`segmented-rail-btn btn-press ${value === opt.id ? 'is-active' : ''}`}
          onClick={() => { if (value !== opt.id) onChange(opt.id); }}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

'use client';

import {
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { X } from 'lucide-react';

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
    if (!active) return;
    const x = active.offsetLeft + 8;
    const w = Math.max(16, active.offsetWidth - 16);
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
  }, [measure, children]);

  const indicatorEl = (
    <span
      className="tab-glide-indicator"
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
      data-glide-ready={indicator.ready ? 'true' : 'false'}
      data-glide-animate={indicator.animate ? 'true' : 'false'}
      className={`sliding-tablist ${className}`}
    >
      {children}
      {indicatorEl}
    </div>
  );
}

let cachedCanTransitionDisplay: boolean | undefined;
function canTransitionDisplay(): boolean {
  if (cachedCanTransitionDisplay !== undefined) return cachedCanTransitionDisplay;
  if (typeof window === 'undefined' || !window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  void window.getComputedStyle(probe).display;
  probe.style.display = 'none';
  cachedCanTransitionDisplay = window.getComputedStyle(probe).display === 'block';
  probe.remove();
  return cachedCanTransitionDisplay;
}

function supportsTopLayerExit(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay());
}

/** Top-layer native <dialog> with @starting-style, Safari/Firefox exit settle, and 1:1 mobile sheet drag. */
export function EditorialDialog({
  open,
  title,
  sheet = false,
  onClose,
  onRequestClose,
  children,
}: {
  open: boolean;
  title: string;
  sheet?: boolean;
  onClose: () => void;
  onRequestClose?: () => void;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const closingRef = useRef(false);
  const dragStateRef = useRef<{
    active: boolean;
    startY: number;
    lastY: number;
    lastTime: number;
    velocity: number;
    dy: number;
  }>({ active: false, startY: 0, lastY: 0, lastTime: 0, velocity: 0, dy: 0 });

  const finishClose = useCallback(async () => {
    const dialog = dialogRef.current;
    if (!dialog || !dialog.open || closingRef.current) return;
    closingRef.current = true;
    dialog.style.transition = '';
    dialog.style.transform = '';

    if (!supportsTopLayerExit()) {
      dialog.setAttribute('data-closing', '');
      const animations = dialog.getAnimations({ subtree: true });
      if (animations.length > 0) {
        await Promise.race([
          Promise.allSettled(animations.map((a) => a.finished)),
          new Promise<void>((resolve) => window.setTimeout(resolve, 380)),
        ]);
      }
      dialog.removeAttribute('data-closing');
    }

    closingRef.current = false;
    if (dialog.open) dialog.close();
  }, []);

  const requestDismiss = useCallback(() => {
    if (onRequestClose) {
      onRequestClose();
      return;
    }
    finishClose();
  }, [onRequestClose, finishClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.removeAttribute('data-closing');
      dialog.style.transition = '';
      dialog.style.transform = '';
      dialog.scrollTop = 0;
      dialog.showModal();
    } else if (!open && dialog.open) {
      finishClose();
    }
  }, [open, finishClose]);

  useEffect(() => {
    if (open && dialogRef.current) {
      dialogRef.current.scrollTop = 0;
    }
  }, [open, title]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleCancel = (event: Event) => {
      event.preventDefault();
      requestDismiss();
    };
    dialog.addEventListener('cancel', handleCancel);

    let handleClickFallback: ((e: MouseEvent) => void) | null = null;
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      handleClickFallback = (event: MouseEvent) => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        const inside =
          rect.top <= event.clientY &&
          event.clientY <= rect.top + rect.height &&
          rect.left <= event.clientX &&
          event.clientX <= rect.left + rect.width;
        if (!inside) requestDismiss();
      };
      dialog.addEventListener('click', handleClickFallback);
    }

    return () => {
      dialog.removeEventListener('cancel', handleCancel);
      if (handleClickFallback) dialog.removeEventListener('click', handleClickFallback);
    };
  }, [requestDismiss]);

  function onHeaderPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!sheet) return;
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

  function onHeaderPointerEnd() {
    if (!sheet || !dragStateRef.current.active) return;
    const dialog = dialogRef.current;
    dragStateRef.current.active = false;
    if (!dialog) return;

    const { dy, velocity } = dragStateRef.current;
    dialog.style.transition = '';
    dialog.style.transform = '';
    if (dy > 110 || velocity > 0.55) {
      requestDismiss();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className={`editorial-dialog ${sheet ? 'sheet-dialog' : ''}`}
      aria-label={title}
      onClose={onClose}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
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
            onClick={() => requestDismiss()}
          >
            <X size={18} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className="dialog-body">{open ? children : null}</div>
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
      if (child instanceof HTMLElement && !child.classList.contains('segmented-thumb')) {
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
      data-glide-ready={thumb.ready ? 'true' : 'false'}
      data-glide-animate={thumb.animate ? 'true' : 'false'}
    >
      <span
        className="segmented-thumb"
        aria-hidden="true"
        style={{
          opacity: thumb.ready ? 1 : 0,
          width: `${thumb.w}px`,
          transform: `translate3d(${thumb.x}px, 0, 0)`,
        }}
      />
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          aria-pressed={value === opt.id}
          data-label={opt.label}
          className={`segmented-rail-btn btn-press ${value === opt.id ? 'is-active' : ''}`}
          onClick={() => onChange(opt.id)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

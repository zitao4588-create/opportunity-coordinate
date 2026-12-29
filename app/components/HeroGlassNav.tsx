'use client';

import type { SyntheticEvent } from 'react';
import ThemeToggle from './ThemeToggle';

// Only measure when the active link changes, never on pointermove.
function moveLens({ currentTarget }: SyntheticEvent<HTMLAnchorElement>) {
  const nav = currentTarget.parentElement;
  if (!nav) return;
  nav.style.setProperty('--lens-x', `${currentTarget.offsetLeft}px`);
  nav.style.setProperty('--lens-w', `${currentTarget.offsetWidth}px`);
  nav.dataset.tracking = 'true';
}

function hideLens({ currentTarget }: SyntheticEvent<HTMLElement>) {
  delete currentTarget.dataset.tracking;
}

export default function HeroGlassNav() {
  return (
    <div className="landing-nav-glass">
      <nav className="landing-nav-links" aria-label="主导航" onPointerLeave={hideLens} onBlur={hideLens}>
        <span className="nav-lens" aria-hidden="true" />
        <a href="/radar" className="landing-nav-catalog" onPointerEnter={moveLens} onFocus={moveLens}>机会库</a>
        <a href="/radar?view=agent" className="landing-nav-desktop" onPointerEnter={moveLens} onFocus={moveLens}>AI 渠道</a>
        <a href="/radar?view=human" className="landing-nav-desktop" onPointerEnter={moveLens} onFocus={moveLens}>个人机会</a>
        <span className="landing-nav-divider landing-nav-desktop" aria-hidden="true" />
        <a href="/radar?view=risk" className="landing-nav-muted landing-nav-pitfall" onPointerEnter={moveLens} onFocus={moveLens}>避坑<span className="nav-long">名单</span></a>
      </nav>
      <span className="landing-nav-divider" aria-hidden="true" />
      <ThemeToggle />
    </div>
  );
}

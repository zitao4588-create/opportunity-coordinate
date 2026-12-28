'use client';

import { useSyncExternalStore } from 'react';
import { Moon, Sun } from 'lucide-react';
import { themeKey } from '../theme';

function isDark() {
  return document.documentElement.dataset.theme === 'dark';
}

function subscribe(callback: () => void) {
  function sync(event: StorageEvent | PageTransitionEvent) {
    if ('key' in event && event.key !== null && event.key !== themeKey) return;
    try {
      document.documentElement.dataset.theme = localStorage.getItem(themeKey) === 'dark' ? 'dark' : 'light';
    } catch { /* Keep the in-memory choice when storage is unavailable. */ }
  }
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  window.addEventListener('storage', sync);
  window.addEventListener('pageshow', sync);
  return () => {
    observer.disconnect();
    window.removeEventListener('storage', sync);
    window.removeEventListener('pageshow', sync);
  };
}

export default function ThemeToggle() {
  const dark = useSyncExternalStore(subscribe, isDark, () => false);

  function toggle() {
    // Switch the ink and its surface together. CSS can reverse the river
    // and icon transitions immediately, without a document snapshot.
    const next = isDark() ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem(themeKey, next); } catch { /* session-only */ }
  }

  return (
    <button
      className="theme-toggle btn-press"
      type="button"
      aria-label="深色模式"
      aria-pressed={dark}
      title={dark ? '切换到浅色' : '切换到深色'}
      onClick={toggle}
    >
      <Moon className="theme-moon" size={19} absoluteStrokeWidth strokeWidth={1.6} aria-hidden="true" />
      <Sun className="theme-sun" size={20} absoluteStrokeWidth strokeWidth={1.6} aria-hidden="true" />
    </button>
  );
}

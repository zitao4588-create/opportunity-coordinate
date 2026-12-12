'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, Share2 } from 'lucide-react';
import { SITE_URL } from '../../lib/opportunity-schema';

function fallbackCopy(text: string) {
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.left = '-9999px';
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(textarea);
  return ok;
}

export default function FooterUtilityBar() {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  async function handleShare() {
    const shareUrl = `${SITE_URL}/`;
    let success = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        success = true;
      } else {
        success = fallbackCopy(shareUrl);
      }
    } catch {
      try {
        success = fallbackCopy(shareUrl);
      } catch {
        success = false;
      }
    }

    if (success) {
      setCopied(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 2000);
    }
  }

  return (
    <div className="landing-footer-utilities">
      <button
        type="button"
        onClick={handleShare}
        className={`footer-utility-btn btn-press ${copied ? 'is-copied' : ''}`}
      >
        {copied ? (
          <Check size={16} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
        ) : (
          <Share2 size={16} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
        )}
        <span>{copied ? '已复制链接' : '分享本站'}</span>
      </button>

      <a
        href="https://x.com/QZTTT3"
        target="_blank"
        rel="noopener noreferrer"
        className="footer-utility-link"
      >
        <span>作者 X (@QZTTT3)</span>
        <ArrowUpRight size={16} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
      </a>

      <a
        data-event="correction_click" data-entry="footer"
        href="https://github.com/zitao4588-create/opportunity-coordinate/issues/new"
        target="_blank"
        rel="noopener noreferrer"
        className="footer-utility-link"
      >
        <span>推荐新渠道 / 纠错</span>
        <ArrowUpRight size={16} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
      </a>

      <span className="sr-only" aria-live="polite">
        {copied ? '已复制本站链接 https://jihui.fyi/' : ''}
      </span>
    </div>
  );
}

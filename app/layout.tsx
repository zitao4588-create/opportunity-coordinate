import LinkEvents from './components/LinkEvents';
import type { Metadata } from 'next';
import {
  CloudflareWebAnalyticsScript,
  SearchConsoleVerification,
  UmamiScript,
} from '../lib/monitoring-components.mjs';
import { resolveMonitoringConfig } from '../lib/monitoring-config.mjs';
import { SITE_URL } from '../lib/opportunity-schema';
import { themeInit } from './theme';
import './fonts/display.css';
import './globals.css';
import './surfaces.css';
import './field-notes.css';
import './motion.css';

const monitoringConfig = resolveMonitoringConfig({
  NEXT_PUBLIC_CLOUDFLARE_WEB_ANALYTICS_TOKEN:
    process.env.NEXT_PUBLIC_CLOUDFLARE_WEB_ANALYTICS_TOKEN,
  NEXT_PUBLIC_UMAMI_SCRIPT_URL: process.env.NEXT_PUBLIC_UMAMI_SCRIPT_URL,
  NEXT_PUBLIC_UMAMI_WEBSITE_ID: process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID,
  GOOGLE_SITE_VERIFICATION: process.env.GOOGLE_SITE_VERIFICATION,
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: '机会坐标｜AI 赚钱渠道与国内外远程接单规则导航',
  description: '按准入条件、收款规则和证据查询 AI 变现与远程机会。',
  alternates: { canonical: '/' },
  icons: [{ url: '/favicon.png', type: 'image/png' }],
  openGraph: {
    type: 'website',
    locale: 'zh_CN',
    url: '/',
    siteName: '机会坐标',
    title: '机会坐标｜AI 赚钱渠道与国内外远程接单规则导航',
    description: '按准入条件、收款规则和证据查询 AI 变现与远程机会。',
    images: [{
      url: '/og.png?v=20261204',
      width: 1200,
      height: 630,
      alt: '机会坐标：在 AI 时代的浪潮里，普通人的赚钱坐标',
    }],
  },
  twitter: {
    card: 'summary_large_image',
    title: '机会坐标｜AI 赚钱渠道与国内外远程接单规则导航',
    description: '按准入条件、收款规则和证据查询 AI 变现与远程机会。',
    images: ['/og.png?v=20261204'],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" data-event-counter={monitoringConfig.umami ? undefined : 'edge'} data-theme="light" suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="light dark" />
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
        <SearchConsoleVerification token={monitoringConfig.googleVerification} />
      </head>
      <body className="antialiased">
        <svg className="motion-filters" width="0" height="0" aria-hidden="true" focusable="false">
          <defs>
            <filter id="liquid-join" colorInterpolationFilters="sRGB" x="-15%" y="-50%" width="130%" height="200%">
              <feGaussianBlur in="SourceGraphic" stdDeviation="3.2" result="soft" />
              <feColorMatrix in="soft" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -8" />
            </filter>
          </defs>
        </svg>
        <LinkEvents />
        {children}
        <CloudflareWebAnalyticsScript cloudflare={monitoringConfig.cloudflare} />
        <UmamiScript umami={monitoringConfig.umami} />
      </body>
    </html>
  );
}

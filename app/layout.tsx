import LinkEvents from './components/LinkEvents';
import type { Metadata } from 'next';
import { Geist, Instrument_Serif, Noto_Serif_SC } from 'next/font/google';
import {
  CloudflareWebAnalyticsScript,
  SearchConsoleVerification,
  UmamiScript,
} from '../lib/monitoring-components.mjs';
import { resolveMonitoringConfig } from '../lib/monitoring-config.mjs';
import { SITE_URL } from '../lib/opportunity-schema';
import './globals.css';

const monitoringConfig = resolveMonitoringConfig({
  NEXT_PUBLIC_CLOUDFLARE_WEB_ANALYTICS_TOKEN:
    process.env.NEXT_PUBLIC_CLOUDFLARE_WEB_ANALYTICS_TOKEN,
  NEXT_PUBLIC_UMAMI_SCRIPT_URL: process.env.NEXT_PUBLIC_UMAMI_SCRIPT_URL,
  NEXT_PUBLIC_UMAMI_WEBSITE_ID: process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID,
  GOOGLE_SITE_VERIFICATION: process.env.GOOGLE_SITE_VERIFICATION,
});

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const instrumentSerif = Instrument_Serif({
  variable: '--font-instrument-serif',
  subsets: ['latin'],
  weight: '400',
  style: ['normal', 'italic'],
});

const notoSerifSc = Noto_Serif_SC({
  variable: '--font-noto-serif-sc',
  subsets: ['latin'],
  weight: ['400', '500', '600'],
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
    <html lang="zh-CN" data-event-counter={monitoringConfig.umami ? undefined : 'edge'} data-theme="light" className={`${geistSans.variable} ${instrumentSerif.variable} ${notoSerifSc.variable}`}>
      <head>
        <meta name="color-scheme" content="light" />
        <SearchConsoleVerification token={monitoringConfig.googleVerification} />
      </head>
      <body className="antialiased">
        <LinkEvents />
        {children}
        <CloudflareWebAnalyticsScript cloudflare={monitoringConfig.cloudflare} />
        <UmamiScript umami={monitoringConfig.umami} />
      </body>
    </html>
  );
}

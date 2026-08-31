import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import {
  CloudflareWebAnalyticsScript,
  SearchConsoleVerification,
  UmamiScript,
} from '../lib/monitoring-components.mjs';
import { resolveMonitoringConfig } from '../lib/monitoring-config.mjs';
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

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  metadataBase: new URL('https://opportunity-coordinate.zitao4588.chatgpt.site'),
  title: '机会坐标｜真人与 Agent 机会验证地图',
  description: '369 条真人与 Agent 正式核验机会，以及 261 条独立观察项的证据优先地图。',
  alternates: { canonical: '/' },
  icons: [{ url: '/favicon.png', type: 'image/png' }],
  openGraph: {
    type: 'website',
    locale: 'zh_CN',
    url: '/',
    siteName: '机会坐标',
    title: '机会坐标｜真人与 Agent 机会验证地图',
    description: '369 条真人与 Agent 正式核验机会，以及 261 条独立观察项的证据优先地图。',
    images: [{
      url: '/og.png',
      width: 1200,
      height: 630,
      alt: '机会坐标：真人 × Agent · 国内 × 国外',
    }],
  },
  twitter: {
    card: 'summary_large_image',
    title: '机会坐标｜真人与 Agent 机会验证地图',
    description: '369 条真人与 Agent 正式核验机会，以及 261 条独立观察项的证据优先地图。',
    images: ['/og.png'],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <head>
        <SearchConsoleVerification token={monitoringConfig.googleVerification} />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {children}
        <CloudflareWebAnalyticsScript cloudflare={monitoringConfig.cloudflare} />
        <UmamiScript umami={monitoringConfig.umami} />
      </body>
    </html>
  );
}

import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';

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
  description: '136 个真人与 Agent 工作、接单、比赛和市场的证据优先验证清单。',
  alternates: { canonical: '/' },
  icons: [{ url: '/favicon.png', type: 'image/png' }],
  openGraph: {
    type: 'website',
    locale: 'zh_CN',
    url: '/',
    siteName: '机会坐标',
    title: '机会坐标｜真人与 Agent 机会验证地图',
    description: '136 个真人与 Agent 工作、接单、比赛和市场的证据优先验证清单。',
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
    description: '136 个真人与 Agent 工作、接单、比赛和市场的证据优先验证清单。',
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
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}

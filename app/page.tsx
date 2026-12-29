import { projectTool } from '../lib/outbound-tools.mjs';
import { casesPath } from '../lib/opportunity-schema';
import type { Metadata } from 'next';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import FooterUtilityBar from './components/FooterUtilityBar';
import HeroGateExperience, { type ShowcaseChannelItem } from './components/HeroGateExperience';
import HeroGlassNav from './components/HeroGlassNav';
import LegacyHomeRedirect from './components/LegacyHomeRedirect';
import OutboundToolkitBand from './components/OutboundToolkitBand';
import RiverLight from './components/RiverLight';
import { currentCatalog, opportunityPath, SITE_URL } from '../lib/opportunity-data';
import { getQuickstartGuide } from '../lib/quickstart-guides.mjs';
import { primaryAccount } from '../lib/opportunity-schema';
import { sharedAccounts } from '../lib/shared-accounts';

export const metadata: Metadata = {
  title: '机会坐标｜国内外个人赚钱机会与 AI 变现指南',
  description:
    '从内容创作、技能接单到 AI 变现，查个人准入、结算规则和真实经历。',
  alternates: { canonical: '/' },
};

export const dynamic = 'force-dynamic';

// Compact titles and one consequence per row. Each key is the reviewed pitch:
// when the facts change, fall back to the new review instead of an old warning.
const shortAlerts: Record<string, [string, string]> = {
  '一毛钱卖资料，真正影响收入的是有效拉新数': ['任推邦 · 网盘拉新', '按有效新客计酬，订单数不能当收入'],
  '月费 29.90 美元，至少 60 次合格下载才抵月费': ['GenFootage', '每月要有 60 次有效下载才够抵月费'],
  '“可领取”的 3,000 元其实是设备押金': ['友数 AI', '3000 元是你要交的设备押金'],
  '文心智能体独立平台将于 12 月 31 日零点停服': ['文心智能体独立平台', '12 月 31 日停服，余额需另行提现'],
  '招普通话评估员，实际签约平台却限制地区': ['Gridnaut · 音乐评估', '签约平台不接受中国大陆居民'],
  '腾讯元器已停服，2027 年 1 月 9 日起不再受理导出': ['腾讯元器', '2027 年 1 月 9 日起无法导出'],
  '两种余额分开算，任务完成了也可能一分提不出': ['薪火 · 互助任务', '互助积分只能站内用，不能提现'],
  '礼券能折算，不等于人人能提到银行卡': ['百度众测', '礼券直提仅限非中国大陆居民'],
};

export default function LandingPage() {
  const { manifest, riskSpotlight, spotlight, opportunities } = currentCatalog();
  const shared = sharedAccounts(opportunities);
  const { totals } = manifest;
  const latestChecked = manifest.latest_checked ?? manifest.reference_date;
  const featuredItems: ShowcaseChannelItem[] = spotlight.map((item) => {
    const review = item.field_review!;
    return {
      id: item.id, name: item.name, category: item.category,
      test: review.test, work: item.current_supply,
      eligibility: item.china_eligibility, pay: item.fees_payout, caution: item.notes,
      voice: primaryAccount(review), policy: item.policy_url!,
      shared: shared.get(item.id),
      routes: review.routes, tool: projectTool(item),
      quickstart: getQuickstartGuide(item.id),
    };
  });
  const pitfallSpotlight = riskSpotlight;

  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        name: '机会坐标',
        url: SITE_URL,
        inLanguage: 'zh-CN',
        description:
          '从内容创作、技能接单到 AI 变现，查个人准入、结算规则和真实经历。',
      },
      {
        '@type': 'ItemList',
        name: '按参与条件与报酬筛选的机会',
        numberOfItems: featuredItems.length,
        itemListElement: featuredItems.map((item, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: item.name,
          url: `${SITE_URL}${opportunityPath(item.id)}`,
        })),
      },
    ],
  };

  return (
    <div className="landing-root" id="top">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replaceAll('<', '\\u003c') }}
      />
      <LegacyHomeRedirect />

      <main>
        {/* Band 1: Full-Bleed Aerial Glacial River Photography Hero */}
        <section className="landing-hero">
          <RiverLight />

          <header className="landing-nav">
            <div className="landing-nav-inner">
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a href="/" className="landing-brand" aria-current="page">
                机会坐标
              </a>
              <HeroGlassNav />
            </div>
          </header>

          <div className="landing-hero-content">
            <div className="hero-title-lockup">
              <h1 className="hero-title-display">
                <span className="hero-title-line">在 AI 时代的浪潮里，</span>
                <span className="hero-title-line">
                  普通人的<span className="hero-title-accent">赚钱坐标</span>
                </span>
              </h1>
            </div>
            <p className="landing-hero-copy">
              <span className="hero-copy-phrase">先看靠什么赚钱，</span>
              <span className="hero-copy-phrase">再看你能不能做、钱怎么收。</span>
            </p>
            <div className="landing-hero-cta-wrap">
              <a href="#picks" className="landing-primary-cta btn-press">
                浏览本期精选
                <span className="icon-box" aria-hidden="true">
                  <ArrowRight size={18} strokeWidth={1.5} absoluteStrokeWidth />
                </span>
              </a>
            </div>
            <nav className="intent-links" aria-label="按需求查找">
              <a href="/radar?view=all&audience=小白友好">小白入门</a>
              <a href="/radar?view=all&audience=内容创作者">内容创作</a>
              <a href="/radar?view=agent&agentView=top">产品收款</a>
              <a href="/radar?view=human&category=human-cn">技能接单</a>
              <a href="/radar?view=all&type=推荐佣金">推广佣金</a>
              <a href="#tools">开工工具</a>
            </nav>
            <p className="landing-hero-status tabular">
              <ShieldCheck size={16} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
              筛过 {totals.screened} 条 · 入选 {totals.opportunities} 项 · 避坑 {totals.risks} 条
            </p>
          </div>
        </section>

        <section id="picks" className="landing-s1-band" aria-labelledby="s1-heading">
          <div className="landing-narrow-container">
            <HeroGateExperience items={featuredItems} counts={manifest.counts.opportunities}
              total={totals.opportunities} checked={latestChecked} />
          </div>
        </section>

        <section className="landing-pitfall-band" aria-labelledby="pitfall-heading">
          <div className="landing-narrow-container">
            <div className="s1-ledger-section">
              <div className="s1-header-row reveal-on-scroll">
                <h2 id="pitfall-heading">
                  开工前先避坑
                </h2>
              </div>

              {!pitfallSpotlight.length && <p className="empty-selection">本期没有通过交叉核对的重点提醒，可前往完整档案查看历史记录。</p>}
              <div className="landing-pitfall-list">
                {pitfallSpotlight.map((item) => {
                  const { pitch } = item.field_review!;
                  const [shortName, reason] = shortAlerts[pitch] ?? [item.name, pitch];
                  return (
                    <a
                      key={item.id}
                      href={`/opportunities/${encodeURIComponent(item.id)}`}
                      data-event="opportunity_open"
                      data-entry="home"
                      data-record={item.id}
                      className="landing-pitfall-row reveal-on-scroll"
                    >
                      <span className="landing-pitfall-name">{shortName}</span>
                      <span className="landing-pitfall-reason">{reason}</span>
                      <ArrowRight size={16} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
                    </a>
                  );
                })}
              </div>

              <div className="s1-band-foot">
                <span className="tabular">
                  共 {totals.risks} 条避坑记录
                </span>
                <a href="/radar?view=risk" className="s1-workbench-link">
                  查看全部避坑记录
                  <ArrowRight size={16} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        </section>

        <section id="tools" className="landing-tools-band" aria-labelledby="tools-heading">
          <div className="landing-narrow-container">
            <OutboundToolkitBand />
          </div>
        </section>
      </main>

      {/* Streamlined Closing & Archive Footer */}
      <footer className="landing-footer">
        <div className="landing-narrow-container">
          <div className="landing-footer-closing reveal-on-scroll">
            <div className="landing-footer-brand">
              <strong>机会坐标</strong>
              <p className="landing-footer-summary tabular">
                已筛选 {totals.screened} 条 · 入选 {totals.opportunities} 项
                <time dateTime={latestChecked}>更新于 {latestChecked}</time>
              </p>
            </div>
            <a href="/radar" className="landing-inline-link">
              打开全部机会库
              <ArrowRight size={16} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
            </a>
          </div>

          <div className="landing-footer-bottom">
            <nav className="landing-footer-links" aria-label="页脚导航">
              <a href={casesPath}>亲历反馈与到账记录</a>
              <a href="/radar">全部机会库</a>
              <a href="/radar?view=agent&agentView=top">AI 渠道</a>
              <a href="/radar?view=risk">避坑名单</a>
              <a href="/radar?view=human">个人机会</a>
              <a href="#picks">本期精选</a>
            </nav>

            <FooterUtilityBar />
          </div>
          <p className="landing-footer-summary">
            本站汇总搜索、筛选、收藏和点击次数。操作计数不发送搜索内容和账号，可通过浏览器的“请勿跟踪”设置关闭。
          </p>
        </div>
      </footer>
    </div>
  );
}

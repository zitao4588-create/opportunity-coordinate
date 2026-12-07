import type { Metadata } from 'next';
import { ArrowRight } from 'lucide-react';
import FooterUtilityBar from './components/FooterUtilityBar';
import HeroGateExperience, { type ShowcaseChannelItem } from './components/HeroGateExperience';
import HeroGlassNav from './components/HeroGlassNav';
import LegacyHomeRedirect from './components/LegacyHomeRedirect';
import LiveUpdatesFeed from './components/LiveUpdatesFeed';
import OutboundToolkitBand from './components/OutboundToolkitBand';
import { agentRadar, liveUpdates, manifest, opportunities, opportunityPath, SITE_URL } from '../lib/opportunity-data';
import { getQuickstartGuide } from '../lib/quickstart-guides.mjs';
import {
  lifecycleReasonLabels,
  payoutDisplayLabels,
  plainDetailTag,
  splitOpportunityName,
} from '../lib/opportunity-schema';

export const metadata: Metadata = {
  title: '机会坐标｜AI 赚钱渠道与国内外远程接单实测导航',
  description:
    '实测 84 个 AI 赚钱渠道，整理 301 个国内外远程与接单平台。直接告诉你哪些现在就能提现、哪些刚停服踩坑，随巡检持续更新。',
  alternates: { canonical: '/' },
};

export default function LandingPage() {
  const { lifecycle } = manifest.totals;
  const latestChecked = manifest.latest_checked ?? manifest.reference_date;
  const truePitfallTotal = lifecycle.pitfall ?? (lifecycle.S5 + lifecycle.spend);
  const watchTotal = lifecycle.watch_all ?? (lifecycle.S2 + lifecycle.S3 + lifecycle.pending_review);
  const endedTotal = lifecycle.ended ?? 0;
  const freshCheckedCount = agentRadar.filter(
    (item) => item.last_checked === latestChecked,
  ).length;

  const aiItems: ShowcaseChannelItem[] = agentRadar
    .filter((item) => item.lifecycle_stage === 'S1' && item.money_direction === 'income')
    .sort((a, b) => (a.top10_rank ?? 99) - (b.top10_rank ?? 99))
    .map((item) => {
      const { shortName, detailTag } = splitOpportunityName(item.name);
      return {
        id: item.id,
        shortName,
        detailTag: plainDetailTag(item.id, detailTag),
        rankLabel: `#${item.top10_rank ?? 0}`,
        rightLabel: payoutDisplayLabels[item.payout_rail_cn ?? '待核验'] ?? '收款方式待核实',
        current_supply: item.current_supply,
        decision_score: item.decision_score ?? 0,
        quickstart: getQuickstartGuide(item.id),
      };
    });

  const cnHumanItems: ShowcaseChannelItem[] = opportunities
    .filter((item) => item.category === '真人国内' && item.recommendation === 'priority')
    .sort((a, b) => Number(b.china_access === '可参与') - Number(a.china_access === '可参与'))
    .slice(0, 6)
    .map((item, idx) => {
      const { shortName } = splitOpportunityName(item.name);
      return {
        id: item.id,
        shortName,
        detailTag: item.facet_type,
        rankLabel: String(idx + 1).padStart(2, '0'),
        rightLabel: item.income_model,
        current_supply: item.current_supply,
        decision_score: null,
      };
    });

  const globalHumanItems: ShowcaseChannelItem[] = opportunities
    .filter(
      (item) =>
        item.category === '真人国外' &&
        item.recommendation === 'priority' &&
        item.china_access === '可参与',
    )
    .slice(0, 6)
    .map((item, idx) => {
      const { shortName } = splitOpportunityName(item.name);
      return {
        id: item.id,
        shortName,
        detailTag: item.facet_type,
        rankLabel: String(idx + 1).padStart(2, '0'),
        rightLabel: item.income_model,
        current_supply: item.current_supply,
        decision_score: null,
      };
    });

  const pitfallSpotlight = ['AG-002', 'AG-NEW-015', 'AG-026']
    .map((id) => opportunities.find((item) => item.id === id))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        name: '机会坐标',
        url: SITE_URL,
        inLanguage: 'zh-CN',
        description:
          '实测 84 个 AI 赚钱渠道，整理 301 个国内外远程与接单平台。直接告诉你哪些现在就能提现、哪些刚停服踩坑，随巡检持续更新。',
      },
      {
        '@type': 'ItemList',
        name: '精选可提现 AI 自动赚钱渠道',
        numberOfItems: aiItems.length,
        itemListElement: aiItems.map((item, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: item.shortName,
          url: `${SITE_URL}${opportunityPath(item.id)}`,
        })),
      },
    ],
  };

  return (
    <div className="landing-root">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replaceAll('<', '\\u003c') }}
      />
      <LegacyHomeRedirect />

      {/* Band 1: Full-Bleed Aerial Glacial River Photography Hero */}
      <section className="landing-hero">
        <div className="hero-art-layer" aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/glacial-river-dawn.webp"
            alt=""
            width={1376}
            height={768}
            fetchPriority="high"
            decoding="async"
            data-glisse-backdrop=""
            className="hero-art"
          />
          <div className="hero-horizon-fade" />
        </div>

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
            <span className="hero-copy-phrase">AI 自动赚钱、真人远程接单，</span>
            <span className="hero-copy-phrase">先帮你测清怎么收钱、避开哪些坑。</span>
          </p>
          <div className="landing-hero-cta-wrap">
            <a href="/radar" className="landing-primary-cta btn-press">
              浏览全部机会库
              <span className="icon-box" aria-hidden="true">
                <ArrowRight size={18} strokeWidth={1.5} absoluteStrokeWidth />
              </span>
            </a>
          </div>
          <p className="landing-hero-status tabular">
            最新实测 {latestChecked}
          </p>
        </div>
      </section>

      {/* Band 2: Living Verification Feed (Continuously Updated) */}
      <section className="landing-updates-band" aria-labelledby="updates-heading">
        <div className="landing-narrow-container">
          <LiveUpdatesFeed
            items={liveUpdates}
            referenceDate={latestChecked}
            freshCount={freshCheckedCount}
            verifiedTotal={agentRadar.length}
          />
        </div>
      </section>

      {/* Band 3: Curated Channels Across AI + Domestic Freelance + Global Remote */}
      <section className="landing-s1-band" aria-labelledby="s1-heading">
        <div className="landing-narrow-container">
          <HeroGateExperience
            aiItems={aiItems}
            cnHumanItems={cnHumanItems}
            globalHumanItems={globalHumanItems}
            totalAgent={manifest.totals.agent_radar}
            cnHumanTotal={manifest.counts.library['真人国内']}
            globalHumanTotal={manifest.counts.library['真人国外']}
          />
        </div>
      </section>

      {/* Band 4: Concise 3-Row Pitfall Contrast */}
      <section className="landing-pitfall-band" aria-labelledby="pitfall-heading">
        <div className="landing-narrow-container">
          <div className="s1-ledger-section">
            <div className="s1-header-row reveal-on-scroll">
              <h2 id="pitfall-heading">
                为什么排除了 <span className="tabular">{truePitfallTotal}</span> 个避坑平台？
              </h2>
            </div>

            <div className="landing-pitfall-list">
              {pitfallSpotlight.map((item) => {
                const { shortName } = splitOpportunityName(item.name);
                const label =
                  item.money_direction === 'spend'
                    ? '花钱雇人'
                    : item.lifecycle_reason === 'platform_discontinued'
                      ? '已停服'
                      : '提不出钱';
                const reason = item.lifecycle_reason
                  ? (lifecycleReasonLabels[item.lifecycle_reason] ?? item.lifecycle_reason)
                  : item.notes;
                return (
                  <a
                    key={item.id}
                    href={`/opportunities/${encodeURIComponent(item.id)}`}
                    className="landing-pitfall-row reveal-on-scroll"
                  >
                    <span className="landing-pitfall-name">{shortName}</span>
                    <span className="landing-pitfall-reason">{reason}</span>
                    <span className="landing-pitfall-status">{label}</span>
                    <ArrowRight size={16} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
                  </a>
                );
              })}
            </div>

            <div className="s1-band-foot">
              <span className="tabular">
                其余 {watchTotal} 个平台有门槛或观望中 · 另有 {endedTotal} 个已结束赛事按历史存档
              </span>
              <a href="/radar?view=agent&agentView=pitfall" className="s1-workbench-link">
                查看全部 {truePitfallTotal} 个避坑名单
                <ArrowRight size={16} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Band 5: Practical Hosting & Payout Toolkit */}
      <section className="landing-tools-band" aria-labelledby="tools-heading">
        <div className="landing-narrow-container">
          <OutboundToolkitBand />
        </div>
      </section>

      {/* Streamlined Closing & Archive Footer */}
      <footer className="landing-footer">
        <div className="landing-narrow-container">
          <div className="landing-footer-closing reveal-on-scroll">
            <div className="landing-footer-brand">
              <strong>机会坐标</strong>
              <p className="landing-footer-summary tabular">
                AI 自动赚钱 {manifest.totals.agent_radar} · 真人远程接单 {manifest.totals.human} · 待核实{' '}
                {manifest.totals.watchlist} · 实测于 {latestChecked}
              </p>
            </div>
            <a href="/radar" className="landing-inline-link">
              打开全部机会库
              <ArrowRight size={16} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
            </a>
          </div>

          <div className="landing-footer-bottom">
            <nav className="landing-footer-links" aria-label="页脚导航">
              <a href="/radar">全部机会库</a>
              <a href="/radar?view=agent&agentView=top">能直接提现</a>
              <a href="/radar?view=agent&agentView=pitfall">避坑名单</a>
              <a href="/radar?view=human">真人远程接单</a>
              <a href="/radar?view=watchlist">待核实</a>
            </nav>

            <FooterUtilityBar />
          </div>
        </div>
      </footer>
    </div>
  );
}

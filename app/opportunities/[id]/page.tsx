import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowUpRight, Compass } from 'lucide-react';
import {
  SITE_URL,
  categorySlug,
  findOpportunity,
  opportunityPath,
  sourceUrls,
} from '../../../lib/opportunity-data';
import {
  categoryDisplayLabels,
  confidenceLabels,
  isSpendOrPitfall,
  lifecycleLabels,
  lifecycleReasonLabels,
  liquidityDisplayLabels,
  paradigmDisplayLabels,
  payoutDisplayLabels,
  recommendationLabels,
  statusLabels,
} from '../../../lib/opportunity-schema';

type PageProps = { params: Promise<{ id: string }> };

function displayText(value: string | undefined) {
  if (!value || value === 'not_found') return '公开页面未找到明确说明。';
  return value;
}

function descriptionFor(item: NonNullable<ReturnType<typeof findOpportunity>>) {
  return `${item.name}：${item.opportunity_type}。${displayText(item.current_supply)}`.slice(0, 150);
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const item = findOpportunity(id);
  if (!item) return { title: '机会未找到' };
  const description = descriptionFor(item);
  const url = opportunityPath(item.id);
  const titlePrefix = item.lifecycle_stage === 'S5' ? '【避坑/停服实测】' : '';
  return {
    title: `${titlePrefix}${item.name}｜机会核验`,
    description,
    alternates: { canonical: url },
    openGraph: { title: `${titlePrefix}${item.name}｜机会核验`, description, url, type: 'article', images: [] },
    twitter: { card: 'summary', title: `${titlePrefix}${item.name}｜机会核验`, description, images: [] },
  };
}

export default async function OpportunityPage({ params }: PageProps) {
  const { id } = await params;
  const item = findOpportunity(id);
  if (!item) notFound();

  const sources = sourceUrls(item);
  const workspaceUrl = item.is_agent_radar
    ? `/radar?view=agent&agentView=${isSpendOrPitfall(item) ? 'pitfall' : item.lifecycle_stage === 'S1' ? 'top' : 'watch'}&selected=${encodeURIComponent(item.id)}`
    : `/radar?view=human&category=${categorySlug(item.category)}&selected=${encodeURIComponent(item.id)}`;
  const stageLabel = item.lifecycle_stage ? lifecycleLabels[item.lifecycle_stage] : null;
  const stageReason = item.lifecycle_reason
    ? (lifecycleReasonLabels[item.lifecycle_reason] ?? item.lifecycle_reason)
    : null;
  const pitfall = isSpendOrPitfall(item);

  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: `${item.name}｜机会核验`,
    description: descriptionFor(item),
    url: `${SITE_URL}${opportunityPath(item.id)}`,
    dateModified: item.last_checked,
    about: { '@type': 'Thing', name: item.name },
  };

  return (
    <main className="archive-page">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replaceAll('<', '\\u003c') }}
      />

      <div className="archive-container">
        <nav className="archive-nav" aria-label="返回导航">
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <a href="/radar" className="archive-back-link">
              <span className="icon-box" aria-hidden="true">
                <ArrowLeft size={18} strokeWidth={1.5} />
              </span>
              返回全部机会库
            </a>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" className="archive-back-link" style={{ color: 'var(--tx-muted)' }}>
              首页
            </a>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span className="tabular" style={{ fontSize: 'var(--fs-sm)', color: 'var(--tx-muted)' }}>
              最近巡检 {item.last_checked} · {item.freshness_label}
            </span>
          </div>
        </nav>

        {pitfall ? (
          <div className="archive-pitfall-banner" role="note">
            {item.money_direction === 'spend'
              ? '非赚钱平台提示：这里是花钱请人干活的地方，不是自己赚钱的渠道。'
              : `避坑实测提醒：${stageReason ?? '该平台已停服、提不出钱或存在较高风险，请不要轻易投入时间或资金。'}`}
          </div>
        ) : null}

        <header className="archive-masthead">
          <div>
            <div className="archive-meta-line tabular">
              <span>{categoryDisplayLabels[item.category]}</span>
              <span>·</span>
              <span>{item.id}</span>
              {stageLabel ? (
                <>
                  <span>·</span>
                  <span
                    className={`stage-tag stage-${item.money_direction === 'spend' ? 'spend' : (item.lifecycle_stage ?? 'pending_review')}`}
                  >
                    {item.money_direction === 'spend' ? '花钱雇人' : stageLabel}
                  </span>
                </>
              ) : null}
              <span>·</span>
              <span>{statusLabels[item.status]}</span>
              <span>·</span>
              <span className={`grade-text grade-${item.confidence}`}>{confidenceLabels[item.confidence]}</span>
            </div>

            <h1>{item.lifecycle_stage === 'S5' ? `避坑实测：${item.name}` : item.name}</h1>
            <p className="archive-lead">{item.opportunity_type}</p>

            <div className="archive-cta-row">
              <a className="cta-primary btn-press" href={item.url} target="_blank" rel="noreferrer">
                访问官网原页
                <span className="icon-box" aria-hidden="true">
                  <ArrowUpRight size={18} strokeWidth={1.5} />
                </span>
              </a>
              <a className="cta-secondary btn-press" href={workspaceUrl}>
                <span className="icon-box" aria-hidden="true">
                  <Compass size={18} strokeWidth={1.5} />
                </span>
                去全部机会库对比
              </a>
            </div>
          </div>

          {item.top10_rank && typeof item.decision_score === 'number' ? (
            <div className="archive-score-stamp" aria-label="综合推荐评分">
              <span className="tabular">推荐 #{item.top10_rank}</span>
              <strong className="tabular">{item.decision_score}</strong>
              <small className="tabular">/ 100</small>
            </div>
          ) : null}
        </header>

        <section className="archive-section">
          <h2>实测现状与参与条件</h2>
          <p className="archive-summary-text">{displayText(item.current_supply)}</p>
          <dl className="archive-spec-grid">
            {item.is_agent_radar ? (
              <>
                <div className="archive-spec-cell">
                  <dt>赚钱方式</dt>
                  <dd>{displayText(item.monetization_paradigm ? (paradigmDisplayLabels[item.monetization_paradigm] ?? item.monetization_paradigm) : undefined)}</dd>
                </div>
                <div className="archive-spec-cell">
                  <dt>怎么收钱</dt>
                  <dd>{displayText(item.payout_rail_cn ? (payoutDisplayLabels[item.payout_rail_cn] ?? item.payout_rail_cn) : undefined)}</dd>
                </div>
                <div className="archive-spec-cell">
                  <dt>单量与活跃度</dt>
                  <dd>{displayText(item.liquidity_signal ? (liquidityDisplayLabels[item.liquidity_signal] ?? item.liquidity_signal) : undefined)}</dd>
                </div>
                <div className="archive-spec-cell">
                  <dt>适合怎么运作</dt>
                  <dd>{displayText(item.agent_automation_role)}</dd>
                </div>
              </>
            ) : null}
            <div className="archive-spec-cell">
              <dt>国内能不能做</dt>
              <dd>{displayText(item.china_eligibility)}</dd>
            </div>
            <div className="archive-spec-cell">
              <dt>身份与执照要求</dt>
              <dd>{displayText(item.identity_requirements)}</dd>
            </div>
            <div className="archive-spec-cell">
              <dt>费用与提现规则</dt>
              <dd>{displayText(item.fees_payout)}</dd>
            </div>
            <div className="archive-spec-cell">
              <dt>AI 支持与接口</dt>
              <dd>{displayText(item.ai_policy)} {displayText(item.automation_api)}</dd>
            </div>
          </dl>
        </section>

        <section className="archive-section">
          <h2>{stageLabel ? `${stageLabel} · ${recommendationLabels[item.recommendation]}` : recommendationLabels[item.recommendation]}</h2>
          {stageReason ? <p className="archive-summary-text">实测依据：{stageReason}</p> : null}
          {item.top10_reason ? <p className="archive-summary-text">推荐理由：{item.top10_reason}</p> : null}
          <div className="dossier-risk-callout">
            <strong style={{ display: 'block', marginBottom: 4 }}>踩坑与限制提醒</strong>
            <p className="dossier-fact-body">{displayText(item.notes)}</p>
          </div>
          <p className="dossier-fact-note">
            标签对照：{item.facet_type} · {item.income_model} · {item.china_access} · {item.fee_model} · {item.automation_level}
          </p>
        </section>

        <section className="archive-section">
          <h2>动手前顺手核对三件事</h2>
          <ol className="archive-checklist">
            <li>点上方「访问官网原页」，核对最新费用比例、收款方式与本站记录是否一致。</li>
            <li>确认国内个人是否支持直接提现，还是需要公司营业执照或海外账号。</li>
            <li>任何要求提前充值、缴保证金或上传私有密钥的操作，先小额或测试账号验证。</li>
          </ol>
        </section>

        <section className="archive-section" style={{ borderBottom: 0 }}>
          <h2>官网参考链接</h2>
          <ol className="archive-sources">
            {sources.map((url) => (
              <li key={url}>
                <a href={url} target="_blank" rel="noreferrer">{url}</a>
              </li>
            ))}
          </ol>
          <p className="dossier-fact-note">
            以上核验深度仅代表我们读取公开官网页面的实际程度，不构成收益保证或合作背书。
          </p>
        </section>
      </div>
    </main>
  );
}

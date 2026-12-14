import { casesPath, directoryGroup } from '../../../lib/opportunity-schema';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight, ArrowUpRight, Compass } from 'lucide-react';
import {
  SITE_URL,
  categorySlug,
  findOpportunity,
  manifest,
  opportunities,
  opportunityPath,
  sourceUrls,
} from '../../../lib/opportunity-data';
import { getToolsForOpportunity, resolveOutboundTarget } from '../../../lib/outbound-tools.mjs';
import { getQuickstartGuide } from '../../../lib/quickstart-guides.mjs';
import {
  categoryDisplayLabels,
  getStageDisplay,
  isCampaignEnded,
  isTruePitfall,
  isUnreachableSite,
  lifecycleReasonLabels,
  liquidityDisplayLabels,
  paradigmDisplayLabels,
  payoutDisplayLabels,
  recommendationLabels,
  evidenceLabels,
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
  const ended = isCampaignEnded(item);
  const titlePrefix = ended
    ? '【已结束存档】'
    : item.lifecycle_stage === 'S5'
      ? '【避坑/停服提醒】'
      : '';
  const pageTitle = `${titlePrefix}${item.name}｜机会坐标`;
  const indexable = directoryGroup(item) !== null;
  return {
    title: pageTitle,
    description,
    alternates: { canonical: url },
    ...(indexable ? {} : { robots: { index: false, follow: true } }),
    openGraph: {
      title: pageTitle,
      description,
      url,
      siteName: '机会坐标',
      type: 'article',
      images: [
        {
          url: '/og.png?v=20261204',
          width: 1200,
          height: 630,
          alt: `${item.name}｜机会坐标档案`,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: pageTitle,
      description,
      images: ['/og.png?v=20261204'],
    },
  };
}

export default async function OpportunityPage({ params }: PageProps) {
  const { id } = await params;
  const item = findOpportunity(id);
  if (!item) notFound();

  const sources = sourceUrls(item);
  const ended = isCampaignEnded(item);
  const pitfall = isTruePitfall(item);
  const unreachable = isUnreachableSite(item);
  const stage = getStageDisplay(item);
  const stageReason = item.lifecycle_reason
    ? (lifecycleReasonLabels[item.lifecycle_reason] ?? item.lifecycle_reason)
    : null;

  const agentView = pitfall
    ? 'pitfall'
    : ended
      ? 'ended'
      : item.lifecycle_stage === 'S1'
        ? 'top'
        : 'watch';
  const workspaceUrl = item.is_agent_radar
    ? `/radar?view=agent&agentView=${agentView}&selected=${encodeURIComponent(item.id)}`
    : `/radar?view=human&category=${categorySlug(item.category)}&selected=${encodeURIComponent(item.id)}`;
  const fallbackPeersUrl = item.is_agent_radar
    ? '/radar?view=agent&agentView=top'
    : `/radar?view=human&category=${categorySlug(item.category)}`;

  const quickstart = item.top10_rank ? getQuickstartGuide(item.id) : null;
  const accessAlert = unreachable || item.access_result === 'sunset_notice';
  const contextTools = pitfall || ended || accessAlert ? [] : getToolsForOpportunity(item);
  const hasAffiliateTool = contextTools.some((tool) => Boolean(resolveOutboundTarget(tool)?.isAffiliate));
  const externalAllowed = !unreachable && /^https?:\/\//i.test(item.url);

  const relatedOpportunities = opportunities
    .filter((cand) => {
      if (cand.id === item.id) return false;
      if (item.is_agent_radar) {
        if (!cand.is_agent_radar) return false;
        if (ended) return isCampaignEnded(cand);
        if (pitfall) return isTruePitfall(cand);
        return cand.lifecycle_stage === item.lifecycle_stage;
      }
      return cand.category === item.category && cand.recommendation === item.recommendation;
    })
    .sort((a, b) => b.evidence_level - a.evidence_level || (b.decision_score ?? 0) - (a.decision_score ?? 0))
    .slice(0, 3);

  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        name: `${item.name}｜机会坐标`,
        description: descriptionFor(item),
        url: `${SITE_URL}${opportunityPath(item.id)}`,
        dateModified: item.last_checked,
        inLanguage: 'zh-CN',
        about: { '@type': 'Thing', name: item.name },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: '机会坐标', item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: '全部机会库', item: `${SITE_URL}/radar` },
          {
            '@type': 'ListItem',
            position: 3,
            name: item.name,
            item: `${SITE_URL}${opportunityPath(item.id)}`,
          },
        ],
      },
    ],
  };

  return (
    <main className="archive-page">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replaceAll('<', '\\u003c') }}
      />

      <div className="archive-container">
        <nav className="archive-nav" aria-label="返回导航">
          <div className="archive-nav-links">
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" className="archive-brand">
              机会坐标
            </a>
            <a href="/radar" className="archive-back-link">
              <span className="icon-box" aria-hidden="true">
                <ArrowLeft size={16} strokeWidth={1.5} absoluteStrokeWidth />
              </span>
              机会库
            </a>
          </div>
          <span className="tabular archive-checked-meta">
            资料日期 {item.last_checked} · {item.freshness_label}
          </span>
        </nav>

        {pitfall ? (
          <div className="archive-pitfall-banner" role="note">
            {item.money_direction === 'spend'
              ? '非赚钱平台提示：这里是花钱请人干活的地方，不是自己赚钱的渠道。'
              : `避坑提醒：${stageReason ?? '风险尚未排除，投入前请核实。'}`}
          </div>
        ) : ended ? (
          <div className="archive-ended-banner" role="note">
            已结束存档：{stageReason ?? '该官方活动或平台周期已停止'}，仅供历史条款参考，不再建议投入时间或资金。
          </div>
        ) : accessAlert ? (
          <div className="archive-pitfall-banner" role="note">
            {item.access_result === 'sunset_notice'
              ? '停服公告预警：自动巡检检测到疑似停服公告，已暂停推荐与配套工具，等待人工复核。'
              : '访问异常提醒：自动巡检检测到该官网不可达或已下线，暂不建议直接投入，等待人工复核。'}
          </div>
        ) : null}

        <header className="archive-masthead">
          <div className="archive-masthead-intro">
            <div className="archive-meta-line tabular">
              <span>{categoryDisplayLabels[item.category]}</span>
              <span>{item.id}</span>
              {stage.label ? (
                <span className={`stage-tag stage-${stage.cssStage}`}>
                  {stage.label}
                </span>
              ) : null}
              <span>{statusLabels[item.status]}</span>
              <span className="grade-text">L{item.evidence_level} · {evidenceLabels[item.evidence_level]}</span>
            </div>

            <h1>
              {ended
                ? `已结束存档：${item.name}`
                : item.lifecycle_stage === 'S5'
                  ? `避坑：${item.name}`
                  : item.name}
            </h1>
            <p className="archive-lead">{item.opportunity_type}</p>
          </div>

          {item.top10_rank || item.evidence_level >= 2 ? (
            <div className="archive-score-stamp" aria-label="证据等级">
              <div className="archive-score-top">
                <span className="tabular">证据等级</span>
                <strong className="tabular">L{item.evidence_level}</strong>
                <small className="tabular">/ L5</small>
              </div>
              <details className="archive-score-breakdown">
                <summary>查看 L0–L5 核验明细</summary>
                <div className="evidence-ladder-list tabular">
                  <div className="evidence-ladder-row">
                    <span>公开规则</span>
                    <b>{item.policy_url && item.policy_checked_at ? '已核对' : '待核对'}</b>
                  </div>
                  <div className="evidence-ladder-row">
                    <span>费用说明</span>
                    <b>{item.fee_model && item.fee_model !== '未说明' ? item.fee_model : '待补充'}</b>
                  </div>
                  <div className="evidence-ladder-row">
                    <span>入驻凭证</span>
                    <b>{item.evidence_level >= 3 ? '已核验' : '待实测'}</b>
                  </div>
                  <div className="evidence-ladder-row">
                    <span>成交凭证</span>
                    <b>{item.evidence_level >= 4 ? '已核验' : '待实测'}</b>
                  </div>
                  <div className="evidence-ladder-row">
                    <span>到账凭证</span>
                    <b>{item.evidence_level >= 5 ? '已核验' : '待实测'}</b>
                  </div>
                </div>
                <a href="/cases#levels" className="archive-score-levels-link">了解 L0–L5 分级标准</a>
              </details>
            </div>
          ) : null}

          <div className="archive-cta-row">
            {pitfall || ended || accessAlert ? (
              <>
                <a className="cta-primary btn-press" href={fallbackPeersUrl}>
                  查看其他渠道
                  <span className="icon-box" aria-hidden="true">
                    <ArrowRight size={17} strokeWidth={1.5} absoluteStrokeWidth />
                  </span>
                </a>
                <a className="cta-secondary btn-press" href={workspaceUrl}>
                  <span className="icon-box" aria-hidden="true">
                    <Compass size={17} strokeWidth={1.5} absoluteStrokeWidth />
                  </span>
                  在机会库中查看
                </a>
                {externalAllowed ? (
                  <a
                    className="archive-muted-external"
                    data-event="source_click" data-entry="detail" data-record={item.id} data-source="official" href={item.url}
                    target="_blank"
                    rel="nofollow noreferrer"
                  >
                    官网核对（仅作存证）
                    <ArrowUpRight size={14} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
                  </a>
                ) : null}
              </>
            ) : (
              <>
                <a className="cta-primary btn-press" data-event="source_click" data-entry="detail" data-record={item.id} data-source="official" href={item.url} target="_blank" rel="noreferrer">
                  访问官网原页
                  <span className="icon-box" aria-hidden="true">
                    <ArrowUpRight size={17} strokeWidth={1.5} absoluteStrokeWidth />
                  </span>
                </a>
                <a className="cta-secondary btn-press" href={workspaceUrl}>
                  <span className="icon-box" aria-hidden="true">
                    <Compass size={17} strokeWidth={1.5} absoluteStrokeWidth />
                  </span>
                  在机会库中查看
                </a>
              </>
            )}
          </div>
        </header>

        <section className="archive-section">
          <h2>资料与参与条件</h2>
          <p><strong>L{item.evidence_level} · {evidenceLabels[item.evidence_level]}</strong></p>
          <a href={casesPath}>查看证据等级和案例记录</a>
          <p>网址检查 {item.access_checked_at ?? '无记录'} · 规则核对 {item.policy_checked_at ?? '未确认'}</p>
          {item.access_result && item.access_result !== 'verified_online' && <p role="note">网址或停服信息有变化，需人工复核。</p>}
          <p className="archive-summary-text">{displayText(item.current_supply)}</p>
          <dl className="archive-spec-grid">
            <div className="archive-spec-cell">
              <dt>国内能不能做</dt>
              <dd>{displayText(item.china_eligibility)}</dd>
            </div>
            {item.is_agent_radar ? (
              <div className="archive-spec-cell">
                <dt>怎么收钱</dt>
                <dd>{displayText(item.payout_rail_cn ? (payoutDisplayLabels[item.payout_rail_cn] ?? item.payout_rail_cn) : undefined)}</dd>
              </div>
            ) : null}
            <div className="archive-spec-cell">
              <dt>费用与提现规则</dt>
              <dd>{displayText(item.fees_payout)}</dd>
            </div>
            <div className="archive-spec-cell">
              <dt>身份与执照要求</dt>
              <dd>{displayText(item.identity_requirements)}</dd>
            </div>
            {item.is_agent_radar ? (
              <>
                <div className="archive-spec-cell">
                  <dt>赚钱方式</dt>
                  <dd>{displayText(item.monetization_paradigm ? (paradigmDisplayLabels[item.monetization_paradigm] ?? item.monetization_paradigm) : undefined)}</dd>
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
              <dt>AI 使用政策</dt>
              <dd>{displayText(item.ai_policy)}</dd>
            </div>
            <div className="archive-spec-cell">
              <dt>接口与自动化</dt>
              <dd>{displayText(item.automation_api)}</dd>
            </div>
          </dl>
        </section>

        <section className="archive-section">
          <h2>{stage.label ? `${stage.label} · ${recommendationLabels[item.recommendation]}` : recommendationLabels[item.recommendation]}</h2>
          {stageReason ? <p className="archive-summary-text">记录依据：{stageReason}</p> : null}
          {item.top10_reason ? <p className="archive-summary-text">推荐理由：{item.top10_reason}</p> : null}
          <div className={pitfall ? 'dossier-risk-callout' : ended ? 'archive-ended-callout' : 'dossier-tip-callout'}>
            <strong className="callout-title">
              {pitfall ? '踩坑与限制提醒' : ended ? '停期与存档说明' : '资料备注'}
            </strong>
            <p className="dossier-fact-body">{displayText(item.notes)}</p>
          </div>
        </section>

        {quickstart && !pitfall && !ended ? (
          <section className="archive-section">
            <h2>新手 3 步上手指南</h2>
            <p className="archive-summary-text" style={{ marginBottom: 12 }}>
              <strong>前置条件：</strong>
              {quickstart.prerequisite}
            </p>
            <ol className="archive-checklist tabular">
              {quickstart.steps.map((step: string, index: number) => (
                <li key={index}>{step}</li>
              ))}
            </ol>
            <p className="dossier-fact-note" style={{ marginTop: 12 }}>
              核对提示：动手前仍建议点上方「访问官网原页」复核最新费率与结算条款，切勿在未核实前充值或交出私钥。
            </p>
          </section>
        ) : pitfall ? (
          <section className="archive-section">
            <h2>为什么暂不建议投入</h2>
            <ol className="archive-checklist">
              <li>{stageReason ? `已核实结论：${stageReason}。` : '缺少可验证的到账依据。'}</li>
              <li>{displayText(item.fees_payout)}</li>
              <li>若需寻找替代方案，可点上方「查看其他渠道」浏览其他有公开规则的平台。</li>
            </ol>
          </section>
        ) : ended ? (
          <section className="archive-section">
            <h2>存档说明</h2>
            <ol className="archive-checklist">
              <li>官方活动或平台周期已结束，不再开放新参与或持续结算。</li>
              <li>保留本档案仅用于历史条款比对与同赛道规则参考。</li>
              <li>可点上方「查看其他渠道」查看当前仍在开放的赛道。</li>
            </ol>
          </section>
        ) : (
          <section className="archive-section">
            <h2>动手前顺手核对三件事</h2>
            <ol className="archive-checklist">
              <li>点上方「访问官网原页」，核对最新费用比例、收款方式与本站记录是否一致。</li>
              <li>确认国内个人是否支持直接提现，还是需要公司营业执照或海外账号。</li>
              <li>任何要求提前充值、缴保证金或上传私有密钥的操作，先小额或测试账号验证。</li>
            </ol>
          </section>
        )}

        {contextTools.length > 0 ? (
          <section className="archive-section">
            <h2>常用配套工具</h2>
            <p className="tools-ledger-disclosure">
              {hasAffiliateTool
                ? '利益披露：标有「推广」的链接含站长推荐参数，通过其注册可能会为我们带来佣金收入；平台资料评分与收录标准完全独立。'
                : '利益披露：以下均为官方网站直达入口，无推广返佣关系；按需自助开通并遵守官方实名与合规规则。'}
            </p>
            <div className="archive-tools-list">
              {contextTools.map((tool) => {
                const resolved = resolveOutboundTarget(tool);
                if (!resolved) return null;
                return (
                  <a
                    key={tool.slug}
                    data-event="tool_click" data-entry="detail" data-tool={tool.slug} href={`/go/${encodeURIComponent(tool.slug)}`}
                    target="_blank"
                    rel={resolved.rel}
                    className="archive-tool-row"
                  >
                    <div className="archive-tool-info">
                      <strong>{tool.name}</strong>
                      <span>{tool.use_case}</span>
                      {resolved.isAffiliate && resolved.disclosure ? (
                        <small className="archive-tool-disclosure">{resolved.disclosure}</small>
                      ) : null}
                    </div>
                    <span className={`tools-ledger-badge ${resolved.isAffiliate ? 'is-affiliate' : ''}`}>
                      {resolved.isAffiliate ? `推广 · ${resolved.hostname}` : `官网 · ${resolved.hostname}`}
                      <ArrowUpRight size={14} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
                    </span>
                  </a>
                );
              })}
            </div>
          </section>
        ) : null}

        {relatedOpportunities.length > 0 ? (
          <section className="archive-section">
            <h2>同阶段相邻渠道</h2>
            <div className="archive-related-list">
              {relatedOpportunities.map((peer) => {
                const peerStage = getStageDisplay(peer);
                return (
                  <a key={peer.id} href={opportunityPath(peer.id)} className="archive-related-row">
                    <div className="archive-related-main">
                      <strong>{peer.name}</strong>
                      <span>{peer.opportunity_type}</span>
                    </div>
                    <div className="archive-related-meta tabular">
                      {peerStage.shortLabel ? (
                        <span className={`stage-tag stage-${peerStage.cssStage}`}>{peerStage.shortLabel}</span>
                      ) : null}
                      <span>L{peer.evidence_level}</span>
                      <ArrowRight size={15} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
                    </div>
                  </a>
                );
              })}
            </div>
          </section>
        ) : null}

        <section className="archive-section" style={{ borderBottom: 0 }}>
          <h2>官网参考链接</h2>
          <ol className="archive-sources">
            {sources.map((url) => (
              <li key={url}>
                <a data-event="source_click" data-entry="detail" data-record={item.id} data-source="evidence" href={url} target="_blank" rel="noreferrer">{url}</a>
              </li>
            ))}
          </ol>
          <p className="dossier-fact-note">
            以上核验深度仅代表我们读取公开官网页面的实际程度，不构成收益保证或合作背书。
          </p>
        </section>

        <footer className="archive-footer">
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/">机会坐标</a>
          <a href="/radar">全部机会库</a>
          <span className="tabular">资料更新 {manifest.latest_checked ?? manifest.generated_at}</span>
        </footer>
      </div>
    </main>
  );
}

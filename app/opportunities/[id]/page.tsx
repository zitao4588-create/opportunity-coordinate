import { casesPath, directoryGroup } from '../../../lib/opportunity-schema';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ArrowRight, ArrowUpRight, ChevronDown, Compass, ShieldCheck } from 'lucide-react';
import ArchiveNav from '../../components/ArchiveNav';
import { profile } from '../../../lib/participation';
import FieldNotes, { FieldActions } from '../../components/FieldNotes';
import { sharedAccounts } from '../../../lib/shared-accounts';
import MeasureText from '../../components/MeasureText';
import SourceExcerpt from '../../components/SourceExcerpt';
import {
  SITE_URL,
  categorySlug,
  findOpportunity,
  manifest,
  currentCatalog,
  opportunityPath,
  sourceUrls,
} from '../../../lib/opportunity-data';
import ToolLink from '../../components/ToolLink';
import { getToolsForOpportunity } from '../../../lib/outbound-tools.mjs';
import { getQuickstartGuide } from '../../../lib/quickstart-guides.mjs';
import { displayText, joinDistinctAiFields } from '../../../lib/radar-state';
import {
  categoryDisplayLabels,
  getStageDisplay,
  hasPersonalAccount,
  isCampaignEnded,
  isTruePitfall,
  isUnreachableSite,
  stageExplanation,
  liquidityDescription,
  operatingModel,
  paradigmDisplayLabels,
  payoutDisplayLabels,
  evidenceLabels,
  entryLabel,
  accessNote,
  splitOpportunityName,
} from '../../../lib/opportunity-schema';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ id: string }> };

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

  const { shortName, detailTag } = splitOpportunityName(item.name);
  const sources = sourceUrls(item);
  const ended = isCampaignEnded(item);
  const pitfall = isTruePitfall(item) || (!item.is_agent_radar && item.recommendation === 'avoid');
  const unreachable = isUnreachableSite(item);
  const stage = getStageDisplay(item);
  const stageReason = stageExplanation(item);
  const showIncomeDetails = item.is_agent_radar && !pitfall && !ended;
  const model = operatingModel(item);

  const agentView = pitfall
    ? 'pitfall'
    : ended
      ? 'ended'
      : item.lifecycle_stage === 'S1'
        ? 'top'
        : 'watch';
  const workspaceUrl = pitfall ? '/radar?view=risk&selected=' + encodeURIComponent(item.id) : item.is_agent_radar
    ? `/radar?view=agent&agentView=${agentView}&selected=${encodeURIComponent(item.id)}`
    : `/radar?view=human&category=${categorySlug(item.category)}&selected=${encodeURIComponent(item.id)}`;
  const fallbackPeersUrl = item.is_agent_radar
    ? '/radar?view=agent&agentView=all'
    : `/radar?view=human&category=${categorySlug(item.category)}`;

  const quickstart = pitfall || ended ? null : getQuickstartGuide(item.id);
  const accessAlert = unreachable || accessNote(item);
  const contextTools = pitfall || ended || accessAlert ? [] : getToolsForOpportunity(item);
  const externalAllowed = !unreachable && /^https?:\/\//i.test(item.url);

  const { opportunities } = currentCatalog();
  const shared = sharedAccounts(opportunities).get(item.id);
  const relatedOpportunities = opportunities
    .filter((cand) => {
      if (pitfall || ended || cand.id === item.id || cand.recommendation === 'avoid') return false;
      if (item.is_agent_radar) {
        if (!cand.is_agent_radar) return false;
        return cand.lifecycle_stage === item.lifecycle_stage;
      }
      return cand.category === item.category && cand.recommendation === item.recommendation;
    })
    .sort((a, b) => (a.spotlight_order ?? a.alert_order ?? 999) - (b.spotlight_order ?? b.alert_order ?? 999)
      || b.evidence_level - a.evidence_level || (b.decision_score ?? 0) - (a.decision_score ?? 0))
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

  const plainEvidenceLabel =
    item.evidence_level >= 2 ? '已核规则' : item.evidence_level === 1 ? '已核网址' : '待核实';

  const aiCombined = joinDistinctAiFields(item.ai_policy, item.automation_api);

  return (
    <main className="archive-page" id="top">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replaceAll('<', '\\u003c') }}
      />

      <div className="archive-container">
        <ArchiveNav meta={`资料日期 ${item.last_checked} · ${item.freshness_label}`} fallback={workspaceUrl} />

        {pitfall ? (
          <div className="archive-pitfall-banner" role="note">
            {item.field_review?.pitch ?? stageReason ?? '风险尚未排除，投入前请核实。'}
          </div>
        ) : ended ? (
          <div className="archive-ended-banner" role="note">
            已结束存档：{stageReason ?? '该官方活动或平台周期已停止'}，仅供历史条款参考，不再建议投入时间或资金。
          </div>
        ) : accessAlert ? (
          <div className="archive-pitfall-banner" role="note">
            {accessNote(item) ?? '原入口访问异常，运营状态还需进一步确认。'}
          </div>
        ) : null}

        <header className="archive-masthead">
          <div className="archive-masthead-intro">
            <div className="archive-meta-line tabular">
              <span className="archive-meta-group">
                <span>{categoryDisplayLabels[item.category]}</span>
                <span>{item.id}</span>
              </span>
              <span className="archive-meta-group">
                {stage.label && <span className={`stage-tag stage-${stage.cssStage}`}>{stage.label}</span>}
                {!ended && <span>{entryLabel(item)}</span>}
                <span className="grade-text" title={`L${item.evidence_level} · ${evidenceLabels[item.evidence_level]}`}>
                  {plainEvidenceLabel}
                </span>
              </span>
            </div>

            <h1>
              {ended ? '已结束存档 · ' : pitfall ? '避坑 · ' : ''}{shortName}
              {detailTag && <span className="archive-subtitle">{detailTag}</span>}
            </h1>
            <p className="archive-lead">{!pitfall && !ended && item.field_review ? profile(item.id).brief || item.field_review.pitch : item.opportunity_type}
              {item.field_review && <a className="field-anchor" href="#feedback">
                {hasPersonalAccount(item.field_review) ? '看真人反馈' : pitfall ? '看风险依据' : '看规则原文'} ↓
              </a>}
            </p>
          </div>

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
                    查阅原文（仅作存证）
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
          <h2>{pitfall || ended ? '适用范围与限制' : '个人资格与收款'}</h2>
          {item.field_review && <p className="archive-summary-text">{item.field_review.gate}</p>}
          <dl className="archive-spec-grid">
            <div className="archive-spec-cell">
              <dt>{pitfall ? '适用对象' : '地区与参与条件'}</dt>
              <dd><MeasureText value={displayText(item.china_eligibility)} /></dd>
            </div>
            {showIncomeDetails ? (
              <div className="archive-spec-cell">
                <dt>怎么收钱</dt>
                <dd>{displayText(item.payout_rail_cn ? (payoutDisplayLabels[item.payout_rail_cn] ?? item.payout_rail_cn) : undefined)}</dd>
              </div>
            ) : null}
            <div className="archive-spec-cell">
              <dt>{item.money_direction === 'spend' ? '预算与支付责任' : '费用与提现规则'}</dt>
              <dd><MeasureText value={displayText(item.fees_payout)} /></dd>
            </div>
            {item.identity_requirements && item.identity_requirements !== item.china_eligibility && (
              <div className="archive-spec-cell">
                <dt>身份与执照要求</dt>
                <dd><MeasureText value={displayText(item.identity_requirements)} /></dd>
              </div>
            )}
          </dl>
          {item.field_review && <FieldActions id={item.id} review={item.field_review} caution={pitfall || ended} />}
        </section>

        {item.field_review && <FieldNotes id={item.id} review={item.field_review} shared={shared} />}

        <section className="archive-section">
          <h2>项目资料与核验记录</h2>
          <SourceExcerpt archive value={item.current_supply} />
          <dl className="archive-spec-grid">
            {showIncomeDetails ? (
              <>
                <div className="archive-spec-cell">
                  <dt>赚钱方式</dt>
                  <dd>{displayText(item.monetization_paradigm ? (paradigmDisplayLabels[item.monetization_paradigm] ?? item.monetization_paradigm) : undefined)}</dd>
                </div>
                <div className="archive-spec-cell">
                  <dt>单量与活跃度</dt>
                  <dd>{displayText(liquidityDescription(item))}</dd>
                </div>
                {model && (
                  <div className="archive-spec-cell">
                    <dt>参与方式</dt>
                    <dd>{model}</dd>
                  </div>
                )}
              </>
            ) : null}
            <div className="archive-spec-cell">
              <dt>AI 与自动化支持</dt>
              <dd>{aiCombined}</dd>
            </div>
          </dl>
          <div className="archive-audit-strip tabular" id="evidence">
            <div className="archive-audit-row">
              <span>
                <ShieldCheck size={18} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
                <strong>L{item.evidence_level} · {evidenceLabels[item.evidence_level]}</strong> · 最近核对 {item.last_checked}
                {item.access_result && item.access_result !== 'verified_online' ? ' · 网址状态待复核' : ''}
              </span>
              <a href={casesPath}>查看证据等级和案例记录</a>
            </div>
            <details className="archive-score-breakdown">
              <summary>查看核验明细<ChevronDown className="dossier-audit-chevron" size={16} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" /></summary>
              <div className="evidence-ladder-list tabular">
                <div className="evidence-ladder-row">
                  <span>网址检查</span>
                  <b>{item.access_checked_at ?? '无记录'}</b>
                </div>
                <div className="evidence-ladder-row">
                  <span>规则核对</span>
                  <b>{item.policy_checked_at ?? '待确认'}</b>
                </div>
                <div className="evidence-ladder-row">
                  <span>入驻凭证</span>
                  <b>{item.evidence_level >= 3 ? '已核验' : '无核验凭证'}</b>
                </div>
                <div className="evidence-ladder-row">
                  <span>成交凭证</span>
                  <b>{item.evidence_level >= 4 ? '已核验' : '无核验凭证'}</b>
                </div>
                <div className="evidence-ladder-row">
                  <span>到账凭证</span>
                  <b>{item.evidence_level >= 5 ? '已核验' : '无核验凭证'}</b>
                </div>
              </div>
            </details>
          </div>
        </section>

        <section className="archive-section">
          <h2>{pitfall ? '避坑与风险说明' : ended ? '活动结束与存档依据' : '注意事项与核对依据'}</h2>
          {stageReason ? <p className="archive-summary-text">核对依据：{stageReason}</p> : null}
          <div className={pitfall ? 'dossier-risk-callout' : ended ? 'archive-ended-callout' : 'dossier-tip-callout'}>
            <strong className="callout-title">
              {pitfall ? '踩坑与限制提醒' : ended ? '历史记录' : '资料备注'}
            </strong>
            <p className="dossier-fact-body"><MeasureText value={displayText(item.notes)} /></p>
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
              {item.is_agent_radar
                ? '开通收款前，再核对平台费率、退款责任和实际可用的支付方式。'
                : '第一次尝试先记下投入的时间和成本。对照验收结果、可提余额和实际到账，再决定是否追加投入。'}
            </p>
          </section>
        ) : pitfall ? (
          <section className="archive-section">
            <h2>为什么暂不建议投入</h2>
            <ol className="archive-checklist">
              <li>{item.field_review?.pitch ?? stageReason ?? displayText(item.current_supply)}</li>
              <li>{item.field_review?.test ?? displayText(item.fees_payout)}</li>
              <li>若需寻找替代方案，可点上方「查看其他渠道」浏览其他有公开规则的平台。</li>
            </ol>
          </section>
        ) : ended ? (
          <section className="archive-section">
            <h2>存档说明</h2>
            <ol className="archive-checklist">
              <li>本期活动或比赛报名已结束。后续场次请以主办方公告为准。</li>
              <li>保留本档案仅用于历史条款比对与同赛道规则参考。</li>
              <li>可点上方「查看其他渠道」查看当前仍在开放的赛道。</li>
            </ol>
          </section>
        ) : item.status === 'closed' ? (
          <section className="archive-section">
            <h2>历史记录</h2>
            <p className="archive-summary-text">原入口已关闭。请以主办方后续公布的新一轮招募和申请条款为准。</p>
          </section>
        ) : (
          <section className="archive-section">
            <h2>开始前核对三件事</h2>
            <ol className="archive-checklist">
              <li>{accessAlert ? '先找到仍由原主体维护的有效入口，确认在招项目和申请日期。' : '核对最新资格要求，特别是居住地、个人或公司身份以及工作许可。'}</li>
              <li>{item.is_agent_radar
                ? '确认谁会购买你的服务，平台允许怎样使用接口，以及交付和退款如何处理。'
                : '用一份样例问清交付物、验收人、修改上限和未通过时的处理方式。'}</li>
              <li>写清由谁付款、何时能提、会扣哪些费用。有人要求先交押金或垫资时，先暂停并向官方核对。</li>
            </ol>
          </section>
        )}

        {contextTools.length > 0 && item.status !== 'closed' ? (
          <section className="archive-section">
            <h2>开工工具</h2>
            <div className="archive-tools-list">
              {contextTools.map(tool => <ToolLink key={tool.slug} tool={tool} placement="detail" />)}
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
                      <span>{peer.evidence_level >= 2 ? '已核规则' : peer.evidence_level === 1 ? '已核网址' : '待核实'}</span>
                      <ArrowRight size={15} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
                    </div>
                  </a>
                );
              })}
            </div>
          </section>
        ) : null}

        <section className="archive-section" id="sources" style={{ borderBottom: 0 }}>
          <h2>官网参考链接</h2>
          <ol className="archive-sources">
            {sources.map((url) => (
              <li key={url}>
                <a data-event="source_click" data-entry="detail" data-record={item.id} data-source="evidence" href={url} target="_blank" rel="noreferrer"><span>{url}</span><ArrowUpRight size={16} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" /></a>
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
          <a href="#top">返回顶部</a>
        </footer>
      </div>
    </main>
  );
}

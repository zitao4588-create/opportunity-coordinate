import type { Metadata } from 'next';
import { ArrowUpRight, FileSearch } from 'lucide-react';
import ArchiveNav from '../components/ArchiveNav';
import EvidenceLevels from '../components/EvidenceLevels';
import MeasureText from '../components/MeasureText';
import records from '../../public/data/verified-cases.json';
import { evidenceLabels, opportunityPath, primaryAccount } from '../../lib/opportunity-schema';
import { findOpportunity, currentCatalog } from '../../lib/opportunity-data';

type CaseFile = {
  id: string;
  channel: string;
  origin: string;
  currency: string;
  cost_minor: number | null;
  reviewed_at: string;
  steps: { stage: string; date: string; amount_minor: number | null }[];
};

const caseRows = records as CaseFile[];

export const metadata: Metadata = {
  title: '亲历反馈与到账记录｜机会坐标',
  description: '查阅公开的参与者经历与受阻反馈，了解脱敏的入驻、成交、到账凭证及 L0–L5 证据分级。',
  alternates: { canonical: '/cases' },
  ...(caseRows.length === 0 ? { robots: { index: false, follow: true } } : {}),
};

export const dynamic = 'force-dynamic';

export default function CasesPage() {
  const { manifest, opportunities } = currentCatalog();
  const cases = caseRows;
  const accounts = opportunities.flatMap(item => {
    const account = primaryAccount(item.field_review);
    return account ? [{ item, account }] : [];
  }).sort((a, b) => (a.item.spotlight_order ?? Infinity) - (b.item.spotlight_order ?? Infinity));
  const feedbackCount = accounts.reduce((sum, { item }) =>
    sum + item.field_review!.sources.filter(s => ['亲历', '受阻', '访谈'].includes(s.kind)).length, 0);
  const payouts = cases.filter((row) => row.steps.length === 3).length;
  const latestChecked = manifest.latest_checked ?? manifest.reference_date;

  return (
    <main className="archive-page casebook" id="top">
      <div className="archive-container">
        <ArchiveNav meta={`最近核对 ${latestChecked}`} />
        <header className="archive-masthead">
          <div className="archive-masthead-intro">
            <h1>亲历反馈与到账记录</h1>
            <p className="archive-lead tabular">
              {cases.length
                ? `已收录 ${cases.length} 个案例，其中 ${payouts} 个有到账凭证。`
                : `收录 ${accounts.length} 个项目的 ${feedbackCount} 条参与者反馈。公开自述未计入到账凭证。`}
              <a href="#proofs">查交易凭证</a>
              <a href="#levels">查看证据等级</a>
            </p>
          </div>
          <div className="archive-cta-row">
            <a
              data-event="correction_click"
              data-entry="cases"
              href="https://x.com/QZTTT3"
              target="_blank"
              rel="noopener noreferrer"
              className="cta-primary btn-press"
            >
              给作者留言提交经历 / 纠错
              <span className="icon-box" aria-hidden="true">
                <ArrowUpRight size={17} strokeWidth={1.5} absoluteStrokeWidth />
              </span>
            </a>
            <a
              data-event="correction_click"
              data-entry="cases"
              href="https://github.com/zitao4588-create/opportunity-coordinate/issues/new"
              target="_blank"
              rel="noopener noreferrer"
              className="cta-secondary btn-press"
            >
              开发者 GitHub 纠错
              <span className="icon-box" aria-hidden="true">
                <ArrowUpRight size={15} strokeWidth={1.5} absoluteStrokeWidth />
              </span>
            </a>
            <a href="/radar" className="cta-secondary btn-press">
              浏览全部机会库
            </a>
          </div>
        </header>

        {accounts.length > 0 && (
          <section id="accounts" className="archive-section">
            <h2>公开经历与反馈 · {accounts.length} 项</h2>
            <p className="field-intro">每项先列一条。打开档案可以看其他人的经历、原文和平台规则。</p>
            <ul className="case-notes">
              {accounts.map(({item, account}) => {
                return (
                  <li key={item.id}>
                    <a href={opportunityPath(item.id) + '#feedback'}>
                      <strong>{item.name}{item.recommendation === 'avoid' && ' · 仅作避坑'}</strong>
                      <span><MeasureText value={account.summary} /></span>
                      <small>{account.kind} · {account.by}{account.date && ' · ' + account.date}　查看原文与限制 →</small>
                    </a>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        <section className="archive-section" id="proofs">
          <h2>真实交易与到账档案</h2>
          {!cases.length ? (
            <div className="casebook-status-card" role="status">
              <FileSearch size={26} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
              <div>
                <p>目前没有通过复核的交易凭证</p>
                <p className="casebook-status-sub">
                  目前最高核实到 L2，仅代表已核对公开规则。入驻、成交和到账各自需要可核验的脱敏凭证。
                </p>
              </div>
            </div>
          ) : (
            <div className="casebook-list">
              {cases.map((row) => {
                const channel = findOpportunity(row.channel);
                const amount = (n: number) => `${row.currency} ${(n / 100).toFixed(2)}`;
                return (
                  <article key={row.id} id={row.id} className="casebook-case-card">
                    <h3>
                      <a href={opportunityPath(row.channel)}>{channel?.name ?? row.channel}</a>
                    </h3>
                    <p className="casebook-case-meta tabular">
                      {row.origin} · 已知成本 {row.cost_minor === null ? '未记录' : amount(row.cost_minor)} · 复核于 {row.reviewed_at}
                    </p>
                    <ol className="archive-checklist tabular">
                      {row.steps.map((step, index) => (
                        <li key={step.stage}>
                          {step.date} · {evidenceLabels[3 + index]} {step.amount_minor !== null ? amount(step.amount_minor) : ''}{' '}
                          <a href={`/proofs/${row.id}-${step.stage}.txt`}>查看脱敏记录</a>
                        </li>
                      ))}
                    </ol>
                    {row.steps.length < 3 ? (
                      <p className="dossier-fact-note">
                        截至复核日，{row.steps.length === 1 ? '还没有可核验的成交记录' : '还没有可核验的到账记录'}。
                      </p>
                    ) : null}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section id="levels" className="archive-section" style={{ borderBottom: 0 }}>
          <h2>如何读懂证据等级</h2>
          <p className="archive-summary-text">
            每个渠道按核验深度分为六级。选择任一级，查看它能说明什么。
          </p>
          <EvidenceLevels />
          <p className="dossier-fact-note">
            历史案例只代表当次经历。规则可能变化，请留意渠道档案中的核对日期与地区限制。
          </p>
        </section>

        <footer className="archive-footer">
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/">机会坐标</a>
          <a href="/radar">全部机会库</a>
          <span className="tabular">资料更新 {latestChecked}</span>
          <a href="#top">返回顶部</a>
        </footer>
      </div>
    </main>
  );
}

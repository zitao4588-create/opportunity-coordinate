import type { Metadata } from 'next';
import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import records from '../../public/data/verified-cases.json';
import { evidenceLabels, opportunityPath } from '../../lib/opportunity-schema';
import { findOpportunity, manifest } from '../../lib/opportunity-data';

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
  title: '入驻、成交与到账记录｜机会坐标',
  description: '公开展示通过复核的脱敏入驻、成交与到账凭证，以及 L0–L5 证据分级标准。',
  alternates: { canonical: '/cases' },
  ...(caseRows.length === 0 ? { robots: { index: false, follow: true } } : {}),
};

export default function CasesPage() {
  const cases = caseRows;
  const payouts = cases.filter((row) => row.steps.length === 3).length;
  const latestChecked = manifest.latest_checked ?? manifest.reference_date;

  return (
    <main className="archive-page casebook">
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
              返回机会库
            </a>
          </div>
          <span className="tabular archive-checked-meta">
            最近核对 {latestChecked} · 复核案例 {cases.length} 例
          </span>
        </nav>

        <header className="archive-masthead">
          <div className="archive-masthead-intro">
            <div className="archive-meta-line tabular">
              <span>实证账本</span>
              <span>证据等级说明</span>
            </div>
            <h1>入驻、成交与到账记录</h1>
            <p className="archive-lead tabular">
              已收录 {cases.length} 个案例，其中 {payouts} 个有到账凭证。我们严格区分「读到公开规则」与「实际完成入驻、成交、收款」。
            </p>
          </div>
          <div className="archive-cta-row">
            <a
              data-event="correction_click"
              data-entry="cases"
              href="https://github.com/zitao4588-create/opportunity-coordinate/issues/new"
              target="_blank"
              rel="noopener noreferrer"
              className="cta-primary btn-press"
            >
              提交真实脱敏凭证 / 纠错
              <span className="icon-box" aria-hidden="true">
                <ArrowUpRight size={17} strokeWidth={1.5} absoluteStrokeWidth />
              </span>
            </a>
            <a href="/radar" className="cta-secondary btn-press">
              浏览全部机会库
            </a>
          </div>
        </header>

        <section className="archive-section">
          <h2>真实交易与到账档案</h2>
          {!cases.length ? (
            <div className="casebook-status-card" role="status">
              <p>暂无通过复核的案例。能申请、能收款和实际收到款项是三件事。</p>
              <p className="casebook-status-sub">
                在没有亲手完成或核验真实脱敏入驻/成交/收款记录前，全库渠道最高只标到 L2（已核对公开规则），绝不编造成功案例。
              </p>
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
            每个渠道按实际核验深度分为 L0–L5 六级，避免把「网站能打开」混同为「能赚到钱」。
          </p>
          <ul className="casebook-levels-list tabular">
            {evidenceLabels.map((label, index) => (
              <li key={label} className="casebook-level-item">
                <strong className="casebook-level-code">L{index}</strong>
                <span>{label}</span>
              </li>
            ))}
          </ul>
          <p className="dossier-fact-note" style={{ marginTop: 16 }}>
            历史案例只代表该次经历。规则可能变化，请另查渠道档案中的日期与地区限制。到账金额没有扣除全部投入，不能直接当作利润。
          </p>
        </section>

        <footer className="archive-footer">
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/">机会坐标</a>
          <a href="/radar">全部机会库</a>
          <span className="tabular">资料更新 {latestChecked}</span>
        </footer>
      </div>
    </main>
  );
}

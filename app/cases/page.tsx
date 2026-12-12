import records from '../../public/data/verified-cases.json';
import { evidenceLabels, opportunityPath } from '../../lib/opportunity-schema';
import { findOpportunity } from '../../lib/opportunity-data';

export const metadata = {
  title: '入驻、成交与到账记录｜机会坐标',
  alternates: { canonical: '/cases' },
};

type CaseFile = {
  id: string;
  channel: string;
  origin: string;
  currency: string;
  cost_minor: number | null;
  reviewed_at: string;
  steps: { stage: string; date: string; amount_minor: number | null }[];
};

export default function CasesPage() {
  const cases: CaseFile[] = records;
  const payouts = cases.filter(row => row.steps.length === 3).length;
  return (
    <main className="casebook">
      <nav>{[['/', '机会坐标'], ['/radar', '返回机会库']].map(([path, label]) => (
        <a key={path} style={{ marginRight: '1em' }} href={path}>{label}</a>
      ))}</nav>
      <h1>入驻、成交与到账记录</h1>
      <p>已收录 {cases.length} 个案例，其中 {payouts} 个有到账凭证。</p>
      {!cases.length && <p role="status">暂无通过复核的案例。能申请、能收款和实际收到款项是三件事。</p>}
      {cases.map(row => {
        const channel = findOpportunity(row.channel);
        const amount = (n: number) => row.currency + ' ' + (n / 100).toFixed(2);
        return (
          <article key={row.id} id={row.id}>
            <h2><a href={opportunityPath(row.channel)}>{channel?.name}</a></h2>
            <p>{row.origin} · 已知成本 {row.cost_minor === null ? '未记录' : amount(row.cost_minor)} · 复核于 {row.reviewed_at}</p>
            <ol>{row.steps.map((step, index) => (
              <li key={step.stage}>
                {step.date} · {evidenceLabels[3 + index]} {step.amount_minor !== null && amount(step.amount_minor)}　
                <a href={'/proofs/' + row.id + '-' + step.stage + '.txt'}>查看脱敏记录</a>
              </li>
            ))}</ol>
            {row.steps.length < 3 && <p>截至复核日，{row.steps.length === 1 ? '还没有可核验的成交记录' : '还没有可核验的到账记录'}。</p>}
          </article>
        );
      })}
      <section>
        <h2>如何读懂证据等级</h2>
        <ul>{evidenceLabels.map((label, index) => <li key={label}>L{index}　{label}</li>)}</ul>
        <p>历史案例只代表该次经历。规则可能变化，请另查渠道档案中的日期与地区限制。到账金额没有扣除全部投入，不能直接当作利润。</p>
      </section>
    </main>
  );
}

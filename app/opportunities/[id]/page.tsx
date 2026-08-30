import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  SITE_URL,
  categorySlug,
  findOpportunity,
  opportunityPath,
  sourceUrls,
} from '../../../lib/opportunity-data';

type PageProps = { params: Promise<{ id: string }> };

const statusLabels = {
  open: '当前开放',
  rolling: '常驻开放',
  closed: '已结束',
  waitlist: '候补中',
  login_required: '需登录核验',
  unclear: '状态不明',
};

const recommendationLabels = {
  priority: '优先验证',
  watch: '继续观察',
  avoid: '暂不建议投入',
};

function displayText(value: string) {
  return value === 'not_found' ? '公开页面未找到明确说明。' : value;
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
  return {
    title: `${item.name}｜机会核验`,
    description,
    alternates: { canonical: url },
    openGraph: { title: `${item.name}｜机会核验`, description, url, type: 'article', images: [] },
    twitter: { card: 'summary', title: `${item.name}｜机会核验`, description, images: [] },
  };
}

export default async function OpportunityPage({ params }: PageProps) {
  const { id } = await params;
  const item = findOpportunity(id);
  if (!item) notFound();
  const sources = sourceUrls(item);
  const workspaceUrl = `/?view=library&category=${categorySlug(item.category)}&q=${encodeURIComponent(item.name)}#workspace`;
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
    <main className="public-opportunity-page">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replaceAll('<', '\\u003c') }}
      />
      <nav className="public-opportunity-nav">
        <Link href="/">← 返回机会库</Link>
        <Link href="/monitoring">数据健康</Link>
      </nav>

      <article className="public-opportunity-article">
        <header className="public-opportunity-hero">
          <p>{item.category} · {item.id}</p>
          <h1>{item.name}</h1>
          <div className="public-opportunity-badges">
            {item.top10_rank ? <span>TOP {item.top10_rank}</span> : null}
            <span>{statusLabels[item.status]}</span>
            <span>{item.confidence} 级证据</span>
            <span>{item.freshness_label}</span>
          </div>
          <p className="public-opportunity-lead">{item.opportunity_type}</p>
          <div className="public-opportunity-actions">
            <a className="primary" href={workspaceUrl}>在工作台打开</a>
            <a href={item.url} target="_blank" rel="noreferrer">查看原始页面</a>
          </div>
        </header>

        <section className="public-opportunity-section fact">
          <span className="public-opportunity-label">已核实信息</span>
          <h2>当前供应与参与条件</h2>
          <p>{displayText(item.current_supply)}</p>
          <dl className="public-opportunity-facts">
            <div><dt>中国参与条件</dt><dd>{displayText(item.china_eligibility)}</dd></div>
            <div><dt>身份要求</dt><dd>{displayText(item.identity_requirements)}</dd></div>
            <div><dt>费用与结算</dt><dd>{displayText(item.fees_payout)}</dd></div>
            <div><dt>AI / 自动化</dt><dd>{displayText(item.ai_policy)} {displayText(item.automation_api)}</dd></div>
          </dl>
        </section>

        <section className="public-opportunity-section judgment">
          <span className="public-opportunity-label">判断 · 不是平台承诺</span>
          <h2>{recommendationLabels[item.recommendation]}</h2>
          {item.top10_reason ? <p>{item.top10_reason}</p> : null}
          <div className="public-opportunity-risk">
            <strong>主要限制</strong>
            <p>{displayText(item.notes)}</p>
          </div>
          <div className="public-opportunity-tags">
            <span>{item.facet_type}</span><span>{item.income_model}</span><span>{item.china_access}</span><span>{item.fee_model}</span><span>{item.automation_level}</span>
          </div>
        </section>

        <section className="public-opportunity-section action">
          <span className="public-opportunity-label">行动前复核</span>
          <h2>先确认，再投入</h2>
          <ol>
            <li>打开官方页面，确认入口和本页记录相比没有变化。</li>
            <li>核对地区、身份、费用、结算及 AI 使用规则。</li>
            <li>涉及登录、申请、投标或付款时，单独评估账号和资金风险。</li>
          </ol>
          <p className="public-opportunity-date">最近核验：{item.last_checked} · {item.freshness_label}</p>
        </section>

        <section className="public-opportunity-section sources">
          <span className="public-opportunity-label">来源</span>
          <h2>公开证据链接</h2>
          <ol>{sources.map((url) => <li key={url}><a href={url} target="_blank" rel="noreferrer">{url}</a></li>)}</ol>
          <p>证据等级反映本站实际读取深度，不代表平台背书，也不保证机会持续开放。</p>
        </section>
      </article>
    </main>
  );
}

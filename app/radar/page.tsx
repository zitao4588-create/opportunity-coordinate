import './reading.css';
import type { Metadata } from 'next';
import RadarWorkspace from '../components/RadarWorkspace';
import { SITE_URL, currentCatalog, opportunityPath } from '../../lib/opportunity-data';
import { splitOpportunityName } from '../../lib/opportunity-schema';
import { readStateFromSearch } from '../../lib/radar-state';

const RADAR_TITLE = '全部机会库｜机会坐标';
const RADAR_DESCRIPTION =
  '按适合人群、技能、付款方式查找入选项目。可单独查看避坑记录、规则和亲历反馈。';

export const metadata: Metadata = {
  title: RADAR_TITLE,
  description: RADAR_DESCRIPTION,
  alternates: { canonical: '/radar' },
  openGraph: {
    type: 'website',
    locale: 'zh_CN',
    url: '/radar',
    siteName: '机会坐标',
    title: RADAR_TITLE,
    description: RADAR_DESCRIPTION,
    images: [
      {
        url: '/og.png?v=20261204',
        width: 1200,
        height: 630,
        alt: RADAR_TITLE,
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: RADAR_TITLE,
    description: RADAR_DESCRIPTION,
    images: ['/og.png?v=20261204'],
  },
};

export const dynamic = 'force-dynamic';

export default async function RadarPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Only render public classification state on the server. Searches and saves stay local.
  const { agentRadar, manifest, opportunities, top10 } = currentCatalog();
  const params = await searchParams;
  const categoryQuery = new URLSearchParams();
  for (const key of ['view', 'agentView', 'category', 'region', 'selected']) {
    const value = params?.[key];
    if (typeof value === 'string') categoryQuery.set(key, value);
  }
  const riskIds = opportunities.filter(item => item.recommendation === 'avoid').map(item => item.id);
  const { view, agentSubView, humanCategory, catalogCategory, agentRegion } = readStateFromSearch(categoryQuery.toString(), riskIds);
  const latestChecked = manifest.latest_checked ?? manifest.reference_date;
  const freshCount = opportunities.filter((item) => item.evidence_level >= 2 && item.freshness === 'fresh').length;

  const humanCn = opportunities.filter(item => item.category === '真人国内');
  const humanGlobal = opportunities.filter(item => item.category === '真人国外');
  const combined = view === 'all' || view === 'risk';
  const directoryGroups = [
    { title: '国内 AI 渠道', items: agentRadar.filter(item => item.category === 'Agent 国内' && item.recommendation !== 'avoid') },
    { title: '海外 AI 渠道', items: agentRadar.filter(item => item.category === 'Agent 国外' && item.recommendation !== 'avoid') },
    { title: '国内机会', items: humanCn.filter(item => item.recommendation !== 'avoid') },
    { title: '海外机会', items: humanGlobal.filter(item => item.recommendation !== 'avoid') },
    { title: '只作避坑', items: opportunities.filter(item => item.recommendation === 'avoid') },
  ];

  const totalIndexed = directoryGroups.reduce((sum, group) => sum + group.items.length, 0);

  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        name: RADAR_TITLE,
        description: RADAR_DESCRIPTION,
        url: `${SITE_URL}/radar`,
        inLanguage: 'zh-CN',
        dateModified: latestChecked,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: '机会坐标', item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: '全部机会库', item: `${SITE_URL}/radar` },
        ],
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replaceAll('<', '\\u003c') }}
      />
      <RadarWorkspace
        initialView={{ view, agentSubView, humanCategory, catalogCategory, agentRegion }}
        riskIds={riskIds}
        initialManifest={manifest}
        initialTop10={top10}
        initialAgentItems={combined || (view === 'agent' && agentSubView !== 'top') ? agentRadar : undefined}
        initialCatalog={combined ? { agent: agentRadar, top10, humanCn, humanGlobal } : undefined}
      />
      <section className="radar-directory-index" aria-labelledby="radar-directory-heading">
        <div className="radar-directory-inner">
          <div className="radar-directory-head">
            <h2 id="radar-directory-heading">档案索引</h2>
            <p className="tabular">
              已筛选 {manifest.totals.screened} 条 · 入选 {manifest.totals.opportunities} 项 · 避坑 {manifest.totals.risks} 条 · 近 30 天核过规则 {freshCount}/{totalIndexed} · {latestChecked}
            </p>
          </div>
          <div className="radar-directory-grid">
            {directoryGroups.map((group) => (
              <details key={group.title} className="radar-directory-group">
                <summary>
                  {group.title}
                  <span className="tabular"> ({group.items.length})</span>
                </summary>
                <ul className="radar-directory-list">
                  {group.items.map((item) => {
                    const { shortName } = splitOpportunityName(item.name);
                    return (
                      <li key={item.id}>
                        <a href={opportunityPath(item.id)} className="radar-directory-link">
                          {shortName}
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </details>
            ))}
          </div>
          <nav className="archive-footer" aria-label="档案导航">
            <a href="/radar?view=risk">全部避坑记录</a>
            <a href="/cases">亲历反馈与到账记录</a>
            <a href="#top">返回顶部</a>
          </nav>
        </div>
      </section>
    </>
  );
}

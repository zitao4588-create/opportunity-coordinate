import type { Metadata } from 'next';
import RadarWorkspace from '../components/RadarWorkspace';
import { SITE_URL, agentRadar, manifest, opportunities, opportunityPath, top10 } from '../../lib/opportunity-data';
import { directoryGroup, splitOpportunityName } from '../../lib/opportunity-schema';

const RADAR_TITLE = '全部机会库｜机会坐标';
const RADAR_DESCRIPTION =
  '按国内个人收款方式、平台当前状态与官网核实程度检索 AI 赚钱渠道、国内外远程接单平台与待核实线索。';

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

export default function RadarPage() {
  const latestChecked = manifest.latest_checked ?? manifest.reference_date;
  const freshCount = opportunities.filter((item) => item.freshness === 'fresh').length;

  const agentActiveItems = opportunities.filter((item) => directoryGroup(item) === 'active');
  const agentPitfallItems = opportunities.filter((item) => directoryGroup(item) === 'pitfall');
  const humanCnItems = opportunities.filter((item) => directoryGroup(item) === '真人国内');
  const humanGlobalItems = opportunities.filter((item) => directoryGroup(item) === '真人国外');

  const directoryGroups = [
    { title: 'AI 自动赚钱 · 规则精选与观望', items: agentActiveItems },
    { title: 'AI 避坑与停服提醒', items: agentPitfallItems },
    { title: '真人国内远程与接单（已核规则 / 重点档案）', items: humanCnItems },
    { title: '真人国外远程与接单（已核规则 / 重点档案）', items: humanGlobalItems },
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
        initialManifest={manifest}
        initialTop10={top10}
        initialAgentItems={agentRadar}
      />
      <section className="radar-directory-index" aria-labelledby="radar-directory-heading">
        <div className="radar-directory-inner">
          <div className="radar-directory-head">
            <h2 id="radar-directory-heading">部分档案索引</h2>
            <p className="tabular">
              本页索引 {totalIndexed} 个档案 · 全库近 30 天已复核 {freshCount}/{manifest.totals.library} 条 · 最近核对 {latestChecked}
            </p>
          </div>
          <div className="radar-directory-grid">
            {directoryGroups.map((group) => (
              <div key={group.title} className="radar-directory-group">
                <h3>
                  {group.title}
                  <span className="tabular"> ({group.items.length})</span>
                </h3>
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
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

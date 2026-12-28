import type { MetadataRoute } from 'next';
import { SITE_URL, currentCatalog, opportunityPath } from '../lib/opportunity-data';
import { directoryGroup } from '../lib/opportunity-schema';

export const dynamic = 'force-dynamic';

export default function sitemap(): MetadataRoute.Sitemap {
  const { manifest, opportunities } = currentCatalog();
  const latestDate = manifest.latest_checked ?? manifest.reference_date;
  const publishedAt = latestDate
    ? new Date(`${latestDate}T00:00:00+08:00`)
    : new Date(manifest.generated_at);
  const included = opportunities.filter((item) => directoryGroup(item) !== null);

  return [
    { url: SITE_URL, lastModified: publishedAt, changeFrequency: 'weekly', priority: 1 },
    { url: `${SITE_URL}/radar`, lastModified: publishedAt, changeFrequency: 'weekly', priority: 0.95 },
    ...((manifest.counts.verified_cases ?? 0) > 0
      ? [{ url: `${SITE_URL}/cases`, lastModified: publishedAt, changeFrequency: 'weekly' as const, priority: 0.65 }]
      : []),
    ...included.map((item) => {
      let priority = 0.6;
      if (item.is_agent_radar) {
        priority =
          item.lifecycle_stage === 'S1'
            ? 0.85
            : item.lifecycle_stage === 'S2' || item.lifecycle_stage === 'S3'
              ? 0.7
              : item.lifecycle_stage === 'S5'
                ? 0.65
                : 0.5;
      }
      return {
        url: `${SITE_URL}${opportunityPath(item.id)}`,
        lastModified: new Date(`${item.last_checked}T00:00:00+08:00`),
        changeFrequency: (item.is_agent_radar && item.lifecycle_stage === 'S1' ? 'weekly' : 'monthly') as 'weekly' | 'monthly',
        priority,
      };
    }),
  ];
}

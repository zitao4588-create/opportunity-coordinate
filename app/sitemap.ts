import type { MetadataRoute } from 'next';
import { SITE_URL, manifest, opportunities, opportunityPath } from '../lib/opportunity-data';

export default function sitemap(): MetadataRoute.Sitemap {
  const publishedAt = new Date(manifest.generated_at);
  const included = opportunities.filter((item) => {
    if (item.is_agent_radar) {
      if (item.lifecycle_stage === 'S5') {
        return (item.evidence_urls ?? []).some((url) => /^https?:\/\//i.test(url));
      }
      return true;
    }
    return item.confidence === 'A';
  });

  return [
    { url: SITE_URL, lastModified: publishedAt, changeFrequency: 'weekly', priority: 1 },
    { url: `${SITE_URL}/radar`, lastModified: publishedAt, changeFrequency: 'weekly', priority: 0.95 },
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

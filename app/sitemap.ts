import type { MetadataRoute } from 'next';
import { SITE_URL, manifest, opportunities, opportunityPath } from '../lib/opportunity-data';

export default function sitemap(): MetadataRoute.Sitemap {
  const publishedAt = new Date(manifest.generated_at);
  return [
    { url: SITE_URL, lastModified: publishedAt, changeFrequency: 'weekly', priority: 1 },
    { url: `${SITE_URL}/monitoring`, lastModified: publishedAt, changeFrequency: 'weekly', priority: 0.8 },
    ...opportunities.map((item) => ({
      url: `${SITE_URL}${opportunityPath(item.id)}`,
      lastModified: new Date(`${item.last_checked}T00:00:00+08:00`),
      changeFrequency: 'monthly' as const,
      priority: item.confidence === 'A' ? 0.75 : item.confidence === 'B' ? 0.6 : 0.4,
    })),
  ];
}

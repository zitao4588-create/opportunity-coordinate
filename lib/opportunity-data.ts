import agentCnJson from '../public/data/library/agent-cn.json';
import agentGlobalJson from '../public/data/library/agent-global.json';
import humanCnJson from '../public/data/library/human-cn.json';
import humanGlobalJson from '../public/data/library/human-global.json';
import agentRadarJson from '../public/data/agent-radar.json';
import liveUpdatesJson from '../public/data/live-updates.json';
import manifestJson from '../public/data/manifest.json';
import top10Json from '../public/data/top10.json';
import {
  SITE_URL,
  categorySlug,
  opportunityPath,
  sourceUrls,
  type LiveUpdateItem,
  type LiveUpdateKind,
  type Opportunity,
  type Manifest,
} from './opportunity-schema';

export { SITE_URL, categorySlug, opportunityPath, sourceUrls };
export type { LiveUpdateItem, LiveUpdateKind, Opportunity, Manifest };

export const opportunities = [
  ...humanCnJson,
  ...humanGlobalJson,
  ...agentCnJson,
  ...agentGlobalJson,
] as Opportunity[];

export const manifest = manifestJson as Manifest;

export const top10 = top10Json as Opportunity[];

export const agentRadar = agentRadarJson as Opportunity[];

export const liveUpdates = liveUpdatesJson as LiveUpdateItem[];

export function findOpportunity(id: string) {
  return opportunities.find((item) => item.id.toLowerCase() === id.toLowerCase()) ?? null;
}

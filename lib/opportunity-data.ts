import agentCnJson from '../public/data/library/agent-cn.json';
import agentGlobalJson from '../public/data/library/agent-global.json';
import humanCnJson from '../public/data/library/human-cn.json';
import humanGlobalJson from '../public/data/library/human-global.json';
import agentRadarJson from '../public/data/agent-radar.json';
import manifestJson from '../public/data/manifest.json';
import { visibleCatalog } from './catalog-window';
import { withinWindow } from './opportunity-schema';
import {
  SITE_URL,
  categorySlug,
  opportunityPath,
  sourceUrls,
  type Opportunity,
  type Manifest,
} from './opportunity-schema';

export { SITE_URL, categorySlug, opportunityPath, sourceUrls };
export type { Opportunity, Manifest };

const library = [
  ...humanCnJson,
  ...humanGlobalJson,
  ...agentCnJson,
  ...agentGlobalJson,
] as Opportunity[];

export const manifest = manifestJson as Manifest;

export function currentCatalog() {
  return visibleCatalog(manifest, library, agentRadarJson as Opportunity[]);
}

export function findOpportunity(id: string) {
  return currentCatalog().opportunities.find(item => withinWindow(item) && item.id.toLowerCase() === id.toLowerCase()) ?? null;
}

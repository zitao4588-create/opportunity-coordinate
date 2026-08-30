import agentCnJson from '../public/data/library/agent-cn.json';
import agentGlobalJson from '../public/data/library/agent-global.json';
import humanCnJson from '../public/data/library/human-cn.json';
import humanGlobalJson from '../public/data/library/human-global.json';
import manifestJson from '../public/data/manifest.json';

export const SITE_URL = 'https://opportunity-coordinate.zitao4588.chatgpt.site';

export type Opportunity = {
  id: string;
  category: '真人国内' | '真人国外' | 'Agent 国内' | 'Agent 国外';
  name: string;
  url: string;
  official: boolean | 'unknown';
  reachable: 'yes' | 'no' | 'partial';
  status: 'open' | 'rolling' | 'closed' | 'waitlist' | 'login_required' | 'unclear';
  opportunity_type: string;
  china_eligibility: string;
  identity_requirements: string;
  fees_payout: string;
  ai_policy: string;
  automation_api: string;
  current_supply: string;
  evidence_urls: string[];
  last_checked: string;
  confidence: 'A' | 'B' | 'C';
  recommendation: 'priority' | 'watch' | 'avoid';
  notes: string;
  facet_type: string;
  income_model: string;
  china_access: '可参与' | '不可参与' | '需核验';
  fee_model: '无前置费用' | '可能收费' | '未说明';
  automation_level: string;
  freshness: 'fresh' | 'due' | 'stale';
  freshness_label: string;
  age_days: number;
  decision_score?: number;
  score_breakdown?: Record<string, number>;
  top10_reason?: string;
  top10_rank?: number | null;
};

export const opportunities = [
  ...humanCnJson,
  ...humanGlobalJson,
  ...agentCnJson,
  ...agentGlobalJson,
] as Opportunity[];

export const manifest = manifestJson;

export function opportunityPath(id: string) {
  return `/opportunities/${encodeURIComponent(id)}`;
}

export function categorySlug(category: Opportunity['category']) {
  return {
    '真人国内': 'human-cn',
    '真人国外': 'human-global',
    'Agent 国内': 'agent-cn',
    'Agent 国外': 'agent-global',
  }[category];
}

export function findOpportunity(id: string) {
  return opportunities.find((item) => item.id.toLowerCase() === id.toLowerCase()) ?? null;
}

export function sourceUrls(item: Opportunity) {
  return Array.from(new Set([item.url, ...item.evidence_urls].filter((url) => url.startsWith('https://'))));
}

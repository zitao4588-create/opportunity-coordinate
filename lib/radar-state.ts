import { type Category, type Observation, type Opportunity, type SortMode, type ViewMode, categorySlugs, slugCategories } from './opportunity-schema.ts';

export type AgentSubView = 'top' | 'watch' | 'pitfall' | 'ended';
export type AgentRegionFilter = 'all' | 'Agent 国内' | 'Agent 国外';

export function shortRegionLabel(cat: Category): string {
  return cat.endsWith('国内') ? '国内' : '海外';
}

export type UrlSnapshot = {
  view: ViewMode;
  agentSubView: AgentSubView;
  agentRegion: AgentRegionFilter;
  humanCategory: Category;
  watchCategory: Category;
  q: string;
  sortMode: SortMode;
  page: number;
  selectedId: string;
  onlyFavorites: boolean;
  onlyCnPay: boolean;
  onlyEvidenceA: boolean;
  paradigmFilter: string;
  liquidityFilter: string;
  freshnessFilter: string;
  onlyChinaHuman: boolean;
  onlyOpenHuman: boolean;
  onlyNoFeeHuman: boolean;
  typeFilter: string;
  incomeFilter: string;
  automationFilter: string;
  obsStatusFilter: string;
};

export const FAVORITES_KEY = 'opportunity-coordinate:favorites:v1';
export const HUMAN_CATEGORIES: Category[] = ['真人国内', '真人国外'];
export const ALL_CATEGORIES: Category[] = ['Agent 国内', 'Agent 国外', '真人国内', '真人国外'];

export function parseCategory(raw: string | null): Category | null {
  if (!raw) return null;
  if (Object.prototype.hasOwnProperty.call(slugCategories, raw)) return slugCategories[raw];
  if (ALL_CATEGORIES.includes(raw as Category)) return raw as Category;
  return null;
}

export function readStateFromSearch(search: string): UrlSnapshot {
  const params = new URLSearchParams(search);
  const rawView = params.get('view');
  const rawCat = parseCategory(params.get('category'));
  const rawRegion = params.get('region');

  let view: ViewMode = 'agent';
  let agentSubView: AgentSubView = 'top';
  let agentRegion: AgentRegionFilter = 'all';
  let humanCategory: Category = '真人国外';
  let watchCategory: Category = '真人国外';

  if (rawView === 'human') {
    view = 'human';
    if (rawCat && HUMAN_CATEGORIES.includes(rawCat)) humanCategory = rawCat;
  } else if (rawView === 'watchlist') {
    view = 'watchlist';
    if (rawCat) watchCategory = rawCat;
  } else if (rawView === 'library' || rawView === 'featured' || rawView === 'index') {
    if (rawCat && (rawCat === 'Agent 国内' || rawCat === 'Agent 国外')) {
      view = 'agent';
      agentRegion = rawCat;
      agentSubView = 'top';
    } else {
      view = 'human';
      humanCategory = rawCat && HUMAN_CATEGORIES.includes(rawCat) ? rawCat : '真人国外';
    }
  } else {
    view = 'agent';
    if (rawRegion === 'agent-cn' || rawRegion === 'Agent 国内') agentRegion = 'Agent 国内';
    else if (rawRegion === 'agent-global' || rawRegion === 'Agent 国外') agentRegion = 'Agent 国外';
    else if (rawCat === 'Agent 国内' || rawCat === 'Agent 国外') agentRegion = rawCat;
  }

  const rawAgentView = params.get('agentView');
  if (rawAgentView === 'top' || rawAgentView === 'watch' || rawAgentView === 'pitfall' || rawAgentView === 'ended') {
    agentSubView = rawAgentView;
  } else if (rawAgentView === 'positive') {
    agentSubView = 'watch';
  } else if (rawAgentView === 'all') {
    agentSubView = 'top';
  }

  const rawSort = params.get('sort');
  let sortMode: SortMode =
    rawSort === 'default' || rawSort === 'latest' || rawSort === 'confidence' || rawSort === 'name'
      ? rawSort
      : 'default';
  if (view === 'watchlist' && sortMode === 'confidence') sortMode = 'default';

  const parsedPage = Number.parseInt(params.get('page') ?? '1', 10);
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  return {
    view,
    agentSubView,
    agentRegion,
    humanCategory,
    watchCategory,
    q: params.get('q') ?? '',
    sortMode,
    page,
    selectedId: params.get('selected') ?? '',
    onlyFavorites: params.get('fav') === '1',
    onlyCnPay: params.get('cnPay') === '1',
    onlyEvidenceA: params.get('evidenceA') === '1',
    paradigmFilter: params.get('paradigm') ?? '',
    liquidityFilter: params.get('liquidity') ?? '',
    freshnessFilter: params.get('freshness') ?? '',
    onlyChinaHuman: params.get('onlyChina') === '1',
    onlyOpenHuman: params.get('onlyOpen') === '1',
    onlyNoFeeHuman: params.get('onlyNoFee') === '1',
    typeFilter: params.get('type') ?? '',
    incomeFilter: params.get('income') ?? '',
    automationFilter: params.get('automation') ?? '',
    obsStatusFilter: params.get('obsStatus') ?? '',
  };
}

export function buildSearchFromState(state: UrlSnapshot): string {
  const params = new URLSearchParams();
  params.set('view', state.view);
  if (state.view === 'agent') {
    params.set('agentView', state.agentSubView);
    if (state.agentRegion !== 'all') params.set('region', categorySlugs[state.agentRegion]);
    if (state.onlyCnPay) params.set('cnPay', '1');
    if (state.onlyEvidenceA) params.set('evidenceA', '1');
    if (state.paradigmFilter) params.set('paradigm', state.paradigmFilter);
    if (state.liquidityFilter) params.set('liquidity', state.liquidityFilter);
  } else if (state.view === 'human') {
    params.set('category', categorySlugs[state.humanCategory]);
    if (state.onlyChinaHuman) params.set('onlyChina', '1');
    if (state.onlyOpenHuman) params.set('onlyOpen', '1');
    if (state.onlyNoFeeHuman) params.set('onlyNoFee', '1');
    if (state.onlyEvidenceA) params.set('evidenceA', '1');
    if (state.typeFilter) params.set('type', state.typeFilter);
    if (state.incomeFilter) params.set('income', state.incomeFilter);
    if (state.automationFilter) params.set('automation', state.automationFilter);
  } else {
    params.set('category', categorySlugs[state.watchCategory]);
    if (state.obsStatusFilter) params.set('obsStatus', state.obsStatusFilter);
  }
  if (state.freshnessFilter) params.set('freshness', state.freshnessFilter);
  if (state.q.trim()) params.set('q', state.q.trim());
  if (state.sortMode !== 'default') params.set('sort', state.sortMode);
  if (state.page > 1) params.set('page', String(state.page));
  if (state.selectedId) params.set('selected', state.selectedId);
  if (state.onlyFavorites) params.set('fav', '1');
  return params.toString();
}

export function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function displayText(value?: string): string {
  if (!value || value === 'not_found') return '公开页面未找到明确说明。';
  return value;
}

export function joinDistinctAiFields(aiPolicy?: string, automationApi?: string): string {
  const first = displayText(aiPolicy);
  const second = displayText(automationApi);
  if (first === second) return first;
  if (first === '公开页面未找到明确说明。') return second;
  if (second === '公开页面未找到明确说明。') return first;
  return `${first}；${second}`;
}

export function matchesSearch(haystackParts: Array<string | undefined | null>, query: string): boolean {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return true;
  const text = haystackParts.filter(Boolean).join(' ').toLowerCase();
  return normalized.split(/\s+/).every((token) => text.includes(token));
}

export function opportunitySearchParts(item: Opportunity): Array<string | undefined> {
  return [
    item.id,
    item.route_id,
    item.name,
    item.opportunity_type,
    item.monetization_paradigm,
    item.payout_rail_cn,
    item.liquidity_signal,
    item.agent_automation_role,
    item.current_supply,
    item.fees_payout,
    item.notes,
  ];
}

export function observationSearchParts(item: Observation): Array<string | undefined> {
  return [item.id, item.name, item.status_label, item.notes, item.next_step, item.url];
}

export function sortOpportunities(items: Opportunity[], mode: SortMode, preferTopRank: boolean): Opportunity[] {
  const copy = [...items];
  const confidenceRank: Record<Opportunity['confidence'], number> = { A: 0, B: 1, C: 2 };
  const stageRank: Record<string, number> = { S1: 0, S2: 1, S3: 2, pending_review: 3, S5: 4 };
  const chinaRank: Record<Opportunity['china_access'], number> = { '可参与': 0, '需核验': 1, '不可参与': 2 };

  copy.sort((a, b) => {
    if (mode === 'latest') {
      return b.last_checked.localeCompare(a.last_checked) || (a.age_days ?? 0) - (b.age_days ?? 0);
    }
    if (mode === 'confidence') {
      return (
        (b.evidence_level ?? 0) - (a.evidence_level ?? 0) ||
        (confidenceRank[a.confidence] ?? 9) - (confidenceRank[b.confidence] ?? 9) ||
        String(b.last_checked ?? '').localeCompare(String(a.last_checked ?? ''))
      );
    }
    if (mode === 'name') {
      return a.name.localeCompare(b.name, 'zh-CN');
    }
    if (preferTopRank) {
      const rankA = a.top10_rank ?? 999;
      const rankB = b.top10_rank ?? 999;
      if (rankA !== rankB) return rankA - rankB;
    }
    if (a.is_agent_radar && b.is_agent_radar) {
      const stageDiff =
        (stageRank[a.lifecycle_stage ?? 'pending_review'] ?? 9) -
        (stageRank[b.lifecycle_stage ?? 'pending_review'] ?? 9);
      if (stageDiff !== 0) return stageDiff;
    } else {
      const accessDiff = (chinaRank[a.china_access] ?? 9) - (chinaRank[b.china_access] ?? 9);
      if (accessDiff !== 0) return accessDiff;
    }
    return (
      (b.evidence_level ?? 0) - (a.evidence_level ?? 0) ||
      (confidenceRank[a.confidence] ?? 9) - (confidenceRank[b.confidence] ?? 9) ||
      String(b.last_checked ?? '').localeCompare(String(a.last_checked ?? '')) ||
      String(a.id ?? '').localeCompare(String(b.id ?? ''), 'en')
    );
  });

  return copy;
}

export function sortObservations(items: Observation[], mode: SortMode): Observation[] {
  const copy = [...items];
  copy.sort((a, b) => {
    if (mode === 'name') return a.name.localeCompare(b.name, 'zh-CN');
    if (mode === 'latest') return b.last_checked.localeCompare(a.last_checked);
    return b.last_checked.localeCompare(a.last_checked) || a.name.localeCompare(b.name, 'zh-CN');
  });
  return copy;
}

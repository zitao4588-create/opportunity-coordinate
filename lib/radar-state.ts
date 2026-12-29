import { type Category, type Observation, type Opportunity, type SortMode, type ViewMode, categorySlugs, slugCategories, getStageDisplay, hasOpenEntry, hasPersonalAccount, operatingModel } from './opportunity-schema.ts';
import { observationAliases } from './observation-aliases.mjs';
import { audiences, profile } from './participation.ts';

export type AgentSubView = 'all' | 'top' | 'watch' | 'pitfall' | 'ended';
export type AgentRegionFilter = 'all' | 'Agent 国内' | 'Agent 国外';

export function shortRegionLabel(cat: Category): string {
  return cat.endsWith('国内') ? '国内' : '海外';
}

export type UrlSnapshot = {
  view: ViewMode;
  agentSubView: AgentSubView;
  agentRegion: AgentRegionFilter;
  humanCategory: Category;
  catalogCategory: Category | 'all';
  q: string;
  audience: string;
  onlyFeedback: boolean;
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

export function readStateFromSearch(search: string, riskIds: readonly string[] = []): UrlSnapshot {
  const params = new URLSearchParams(search);
  const rawView = params.get('view');
  const alias = rawView === 'watchlist' && observationAliases.get(params.get('selected') ?? '');
  if (alias) {
    return readStateFromSearch(new URLSearchParams({
      view: alias.view, category: 'human-global', selected: alias.id,
    }).toString(), riskIds);
  }
  const rawAgent = params.get('agentView');
  const selected = params.get('selected')?.trim() ?? '';
  // These bookmarks used to open in the risk library. Their restrictions
  // belong in the individual entry, and the old filters cannot match it.
  if (rawView === 'risk' && ['HG-049', 'HG-057'].includes(selected) && !riskIds.includes(selected)) {
    return readStateFromSearch('view=human&category=human-global&selected=' + selected, riskIds);
  }
  // A bookmarked lead that proved unsafe must not open an unrelated offer.
  if ((rawView !== 'risk' && rawAgent !== 'pitfall' && selected && riskIds.includes(selected))
      || (rawAgent === 'ended' && (!rawView || rawView === 'agent'))) {
    const next = new URLSearchParams({ view: 'risk' });
    if (selected) next.set('selected', selected);
    if (params.has('q')) next.set('q', params.get('q')!);
    return readStateFromSearch(next.toString(), riskIds);
  }
  const rawCat = parseCategory(params.get('category'));
  const rawRegion = params.get('region');

  let view: ViewMode = 'all';
  let agentSubView: AgentSubView = 'all';
  let agentRegion: AgentRegionFilter = 'all';
  let humanCategory: Category = '真人国内';
  let catalogCategory: Category | 'all' = 'all';

  if (rawView === 'human') {
    view = 'human';
    if (rawCat && HUMAN_CATEGORIES.includes(rawCat)) humanCategory = rawCat;
  } else if (rawView === 'watchlist') {
    // The review queue is private. Older bookmarks open the assessed records.
    view = 'human';
    humanCategory = rawCat && HUMAN_CATEGORIES.includes(rawCat) ? rawCat : '真人国外';
  } else if (rawView === 'library' || rawView === 'featured' || rawView === 'index') {
    if (rawCat && (rawCat === 'Agent 国内' || rawCat === 'Agent 国外')) {
      view = 'agent';
      agentRegion = rawCat;
      agentSubView = 'all';
    } else {
      view = 'human';
      humanCategory = rawCat && HUMAN_CATEGORIES.includes(rawCat) ? rawCat : '真人国内';
    }
  } else if (rawView === 'all' || rawView === 'risk' || (!rawView && !params.has('agentView'))) {
    view = rawView === 'risk' ? 'risk' : 'all';
    catalogCategory = rawCat ?? 'all';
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
    agentSubView = 'all';
  }

  const rawSort = params.get('sort');
  const sortMode: SortMode =
    rawSort === 'default' || rawSort === 'latest' || rawSort === 'confidence' || rawSort === 'name'
      ? rawSort
      : 'default';

  const parsedPage = Number.parseInt(params.get('page') ?? '1', 10);
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  return {
    view,
    agentSubView,
    agentRegion,
    humanCategory,
    catalogCategory,
    q: params.get('q') ?? '',
    audience: view === 'risk' || (view === 'agent' && agentSubView === 'pitfall')
      ? '' : audiences.find(tag => tag === params.get('audience')) ?? '',
    onlyFeedback: params.get('feedback') === '1',
    sortMode,
    page,
    selectedId: selected,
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
    if (state.catalogCategory !== 'all') params.set('category', categorySlugs[state.catalogCategory]);
    if (state.typeFilter) params.set('type', state.typeFilter);
    if (state.onlyChinaHuman) params.set('onlyChina', '1');
    if (state.onlyNoFeeHuman) params.set('onlyNoFee', '1');
  }
  if (state.freshnessFilter) params.set('freshness', state.freshnessFilter);
  if (state.audience) params.set('audience', state.audience);
  if (state.onlyFeedback) params.set('feedback', '1');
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

const noPublicDetails = '公开页面未找到明确说明。';
const punctuation: Record<string, string> = {
  '&mdash;': '—', '&#8212;': '—', '&ndash;': '–', '&#8211;': '–', '&middot;': '·',
  '&rsquo;': '’', '&lsquo;': '‘', '&ldquo;': '“', '&rdquo;': '”', '&nbsp;': ' ',
  '&amp;': '&', '&quot;': '"', '&#39;': "'",
};

// Some captured excerpts contain a site stylesheet, a map path or a script
// alongside the actual prose. Only strip recognizable extraction artefacts
// in the display copy. Never render HTML or rewrite the underlying evidence.
const markupStart = /(?:--[\w-]+-font-size\s*:|\.PrimaryNav-\w+|:root\s*\{|\}?\s*@font-face\s*\{|<path\s+d=|["']use strict["'];\(self\.webpack|^var \w+=this\|\|self;|^function\s+\w+\([^)]*\)\{|^-d location=")/;

export function displayText(value?: string): string {
  if (!value || value === 'not_found') return noPublicDetails;
  if (!/[{}<&%]|\bnot_found\b|\bNOT_FOUND\b|globe_location_pin|\\u003[cC]/.test(value) && !markupStart.test(value)) return value;
  // Some job excerpts are still escaped inside JSON. Remove only the known
  // formatting delimiters, without interpreting arbitrary HTML or escapes.
  const plain = /\\u003[cC]/.test(value) ? value
    .replace(/\\u003c\/?(?:strong|em|b|i)\\u003e/gi, '')
    .replace(/\\u003c\/?(?:p|li|ul|ol|br)\\u003e/gi, ' ')
    .replace(/\\u0026/gi, '&')
    .replace(/(?:\\[rn]|\s)+/g, ' ') : value;
  const text = plain.split(' | ')
    .map((part) => part.split(markupStart, 1)[0].trim())
    .filter(Boolean)
    .join(' | ')
    .replace(/&(?:#\d+|[a-z]+);/g, (entity) => punctuation[entity] ?? entity)
    .replace(/(?:%BUTTON_VIEW_OPENINGS%|\bglobe_location_pin\b)\s*/g, '')
    .replace(/HTTP 404:\s*NOT_FOUND/g, 'HTTP 404（页面不存在）')
    .replace(/(?:具体|详细|统一)\s*KYC(?:\s*说明)?\s+not_found\b/g, '未查到明确的身份核验要求')
    .replace(/\s*\bnot_found\b/g, '暂未查明');
  return text || '未提取到可读的说明，请核对原始页面。';
}

// Older imports capped each excerpt at 500 characters before unescaping,
// and sometimes capped a series of excerpts at 1,000. Quote whole sentences
// where possible. Never infer the missing end of a word or change the source.
export function displaySourceText(value?: string): string {
  if (!value || value.length < 300 || /[\u3400-\u9fff]/.test(value)) return displayText(value);
  const parts = value.split(' | ');
  const snippets = parts.map((raw, i) => {
    const clean = raw.replace(/[\u200e\u200f]+$/, '').trimEnd();
    if (clean.length < 300 || markupStart.test(clean)) return clean;
    const text = displayText(clean);
    if (/[.!?…]["”’)]?$/.test(text)) return text;
    const capped = raw.length === 500 || (value.length === 1000 && i === parts.length - 1);
    if (!capped) return text + '…';
    const sentence = text.match(/^([\s\S]{60,}[.!?])\s+(?=[A-Z]|[a-z]$)/);
    if (sentence) return sentence[1] + ' …';
    const end = clean.length === raw.length ? text.replace(/\s+\S+$/, '') : text;
    return end.replace(/[\s,;:(-]+$/, '') + '…';
  });
  return displayText(snippets.join(' | '));
}

export function joinDistinctAiFields(aiPolicy?: string, automationApi?: string): string {
  const first = displayText(aiPolicy);
  const second = displayText(automationApi);
  if (first === second) return first;
  if (first === noPublicDetails) return second;
  if (second === noPublicDetails) return first;
  const stop = /[。！？!?]$/u.test(first) ? '' : '。';
  return first.replace(/[；;]+$/u, '') + stop + second;
}

export function matchesSearch(haystackParts: Array<string | undefined | null>, query: string): boolean {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return true;
  // A match should be explained by something a reader can actually see.
  const text = haystackParts
    .map((part) => part && part !== 'not_found' ? displayText(part) : '')
    .join(' ').toLowerCase();
  return normalized.split(/\s+/).every((token) => text.includes(token));
}

const searchAliases = new Map([
  ['HG-049', ['X', 'Twitter', '推特']],
  ['HG-057', ['YouTube', '油管']],
]);

export function matchesParticipation(item: Opportunity, audience: string, onlyFeedback: boolean) {
  return (!onlyFeedback || hasPersonalAccount(item.field_review))
    && (!audience || profile(item.id).tags.includes(audience));
}

export function matchingRouteIndex(item: Opportunity, query: string): number {
  const routes = item.field_review?.routes;
  if (!routes || routes.length < 2 || !query.trim()) return 0;
  const terms = query.trim().toLowerCase().split(/\s+/);
  const named = routes.findIndex(route => terms.some(term => route.name.toLowerCase().includes(term)));
  if (named !== -1) return named;
  const found = routes.findIndex(route =>
    terms.some(term => matchesSearch([route.gate, route.work, route.pay], term)));
  return Math.max(0, found);
}

export function opportunitySearchParts(item: Opportunity): Array<string | undefined> {
  const { tags, brief } = profile(item.id);
  return [
    ...tags, brief, ...(searchAliases.get(item.id) ?? []),
    item.id,
    item.route_id,
    item.name,
    item.opportunity_type,
    item.monetization_paradigm,
    item.payout_rail_cn,
    item.liquidity_signal,
    operatingModel(item) ?? undefined,
    item.current_supply && displaySourceText(item.current_supply),
    item.china_eligibility,
    getStageDisplay(item).label ?? undefined,
    item.field_review?.pitch,
    item.field_review?.gate,
    item.field_review?.routes?.map(r => [r.name,r.gate,r.work,r.pay].join(' ')).join(' '),
    item.field_review?.test,
    item.category,
    item.income_model,
    item.field_review?.sources.map(s => [s.by, s.kind, s.summary].join(' ')).join(' '),
    item.identity_requirements,
    item.fees_payout,
    item.notes,
  ];
}

export function observationSearchParts(item: Observation): Array<string | undefined> {
  return [item.id, item.name, item.status_label, item.notes && displaySourceText(item.notes), item.next_step, item.url];
}

export function sortOpportunities(items: Opportunity[], mode: SortMode, preferTopRank: boolean, query = ''): Opportunity[] {
  const copy = [...items];
  const confidenceRank: Record<Opportunity['confidence'], number> = { A: 0, B: 1, C: 2 };
  const stageRank: Record<string, number> = { S1: 0, S2: 1, S3: 2, pending_review: 3, S5: 4 };
  const chinaRank: Record<Opportunity['china_access'], number> = { '可参与': 0, '需核验': 1, '不可参与': 2 };

  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const directMatch = (item: Opportunity) => {
    const names = [item.name, ...(searchAliases.get(item.id) ?? [])];
    return terms.some(term => names.some(name => term.length === 1
      ? name.toLowerCase() === term : name.toLowerCase().includes(term)));
  };
  copy.sort((a, b) => {
    if (mode === 'default' && terms.length) {
      const priority = Number(directMatch(b)) - Number(directMatch(a));
      if (priority) return priority;
    }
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
    const featured = (a.spotlight_order ?? a.alert_order ?? Number.MAX_SAFE_INTEGER)
      - (b.spotlight_order ?? b.alert_order ?? Number.MAX_SAFE_INTEGER);
    if (featured) return featured;
    if (a.is_agent_radar && b.is_agent_radar) {
      const stageDiff =
        (stageRank[a.lifecycle_stage ?? 'pending_review'] ?? 9) -
        (stageRank[b.lifecycle_stage ?? 'pending_review'] ?? 9);
      if (stageDiff !== 0) return stageDiff;
    } else {
      const entryDiff = Number(hasOpenEntry(b)) - Number(hasOpenEntry(a))
        || Number(a.status === 'closed') - Number(b.status === 'closed');
      if (entryDiff) return entryDiff;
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

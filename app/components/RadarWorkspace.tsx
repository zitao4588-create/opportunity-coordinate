'use client';

import { currentRows } from '../../lib/catalog-window';
import { type FormEvent, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  Check,
  ChevronDown,
  ChevronRight,
  Coins,
  FileCheck2,
  HelpCircle,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  User,
  X,
} from 'lucide-react';
import ThemeToggle from './ThemeToggle';
import { dissolve, useActionFeedback } from './ActionFeedback';
import QuickstartStack from './QuickstartStack';
import FieldNotes from './FieldNotes';
import MeasureText from './MeasureText';
import SourceExcerpt from './SourceExcerpt';
import { getQuickstartGuide } from '../../lib/quickstart-guides.mjs';
import { getQueryLengthBucket, trackMonitoringEvent } from '../../lib/monitoring.mjs';
import {
  AnimatedNumber,
  EditorialDialog,
  SlidingTabList,
} from './MotionPrimitives';
import {
  type Category,
  type Manifest,
  type Opportunity,
  type SortMode,
  type ViewMode,
  categoryDisplayLabels,
  categorySlugs,
  getStageDisplay,
  isCampaignEnded,
  hasDomesticAgentPayout,
  operatingModel,
  hasPersonalAccount,
  evidenceLabels,
  isTruePitfall,
  isUnreachableSite,
  stageExplanation,
  liquidityDescription,
  liquidityDisplayLabels,
  paradigmDisplayLabels,
  payoutDisplayLabels,
  plainDetailTag,
  splitOpportunityName,
  entryLabel,
  hasOpenEntry,
  hasDomesticEntry,
  accessNote,
} from '../../lib/opportunity-schema';

import {
  type AgentSubView,
  type AgentRegionFilter,
  shortRegionLabel,
  type UrlSnapshot,
  FAVORITES_KEY,
  HUMAN_CATEGORIES,
  ALL_CATEGORIES,
  readStateFromSearch,
  buildSearchFromState,
  domainOf,
  displayText,
  joinDistinctAiFields,
  matchesSearch,
  opportunitySearchParts,
  sortOpportunities,
} from '../../lib/radar-state';

type Sheet = 'dossier' | 'filter' | 'guide';

function historySheet(): Sheet | null {
  const sheet = window.history.state?.coordinateSheet;
  return sheet === 'filter' || sheet === 'guide' || sheet === 'dossier' ? sheet : null;
}

type InitialView = Pick<UrlSnapshot, 'view' | 'agentSubView' | 'humanCategory' | 'catalogCategory' | 'agentRegion'>;
const emptyHuman: Opportunity[] = [];
type Catalog = {
  agent: Opportunity[];
  top10: Opportunity[];
  humanCn: Opportunity[];
  humanGlobal: Opportunity[];
};

type CrossTabJump = {
  key: string;
  label: string;
  count: number;
  target: UrlSnapshot;
};

export default function RadarWorkspace({
  initialView,
  initialManifest,
  riskIds,
  initialTop10,
  initialAgentItems,
  initialCatalog,
}: {
  initialView?: InitialView;
  initialManifest?: Manifest;
  riskIds?: readonly string[];
  initialTop10?: Opportunity[];
  initialAgentItems?: Opportunity[];
  initialCatalog?: Catalog;
} = {}) {
  const hasInitialAgent = Boolean(initialManifest && initialTop10 && initialAgentItems);
  const [manifest, setManifest] = useState<Manifest | null>(initialManifest ?? null);
  const [manifestError, setManifestError] = useState('');
  const [view, setView] = useState<ViewMode>(initialView?.view ?? 'all');
  const [agentSubView, setAgentSubView] = useState<AgentSubView>(initialView?.agentSubView ?? 'all');
  const [agentRegion, setAgentRegion] = useState<AgentRegionFilter>(initialView?.agentRegion ?? 'all');
  const [humanCategory, setHumanCategory] = useState<Category>(initialView?.humanCategory ?? '真人国内');
  const [catalogCategory, setCatalogCategory] = useState<UrlSnapshot['catalogCategory']>(initialView?.catalogCategory ?? 'all');

  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('default');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [favorites, setFavorites] = useState<Set<string>>(() => new Set());

  const [onlyCnPay, setOnlyCnPay] = useState(false);
  const [onlyEvidenceA, setOnlyEvidenceA] = useState(false);
  const [paradigmFilter, setParadigmFilter] = useState('');
  const [liquidityFilter, setLiquidityFilter] = useState('');
  const [freshnessFilter, setFreshnessFilter] = useState('');

  const [onlyChinaHuman, setOnlyChinaHuman] = useState(false);
  const [onlyOpenHuman, setOnlyOpenHuman] = useState(false);
  const [onlyNoFeeHuman, setOnlyNoFeeHuman] = useState(false);
  const [typeFilter, setTypeFilter] = useState('');
  const [incomeFilter, setIncomeFilter] = useState('');
  const [automationFilter, setAutomationFilter] = useState('');

  const [agentReady, setAgentReady] = useState(hasInitialAgent);
  const [sliceError, setSliceError] = useState<{ key: string; message: string } | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);
  const [catalogFailed, setCatalogFailed] = useState(false);
  const [agentItems, setAgentItems] = useState<Opportunity[]>(initialAgentItems ?? []);
  const [top10Items, setTop10Items] = useState<Opportunity[]>(initialTop10 ?? []);
  const [humanSlices, setHumanSlices] = useState<Partial<Record<Category, Opportunity[]>>>(() =>
    initialCatalog ? { '真人国内': initialCatalog.humanCn, '真人国外': initialCatalog.humanGlobal } : {});
  const [globalCatalog, setGlobalCatalog] = useState<Catalog | null>(initialCatalog ?? null);
  const combined = view === 'all' || view === 'risk';
  const humanItems = useMemo(() =>
    humanSlices[humanCategory]?.filter(item => item.recommendation !== 'avoid') ?? emptyHuman,
  [humanSlices, humanCategory]);
  const activeSlice = view === 'agent' ? 'agent' : view === 'human' ? 'human:' + humanCategory : view + ':' + catalogCategory;
  const sliceReady = view === 'agent'
    ? agentReady || (agentSubView === 'top' && Boolean(initialTop10))
    : view === 'human' ? Boolean(humanSlices[humanCategory]) : Boolean(globalCatalog);
  const catalogRows = useMemo(() => globalCatalog
    ? [...globalCatalog.humanCn, ...globalCatalog.humanGlobal, ...globalCatalog.agent] : [], [globalCatalog]);

  const [sheet, setSheet] = useState<Sheet | null>(null);
  const { show, feedback } = useActionFeedback();
  const [composing, setComposing] = useState(false);
  const [urlHydrated, setUrlHydrated] = useState(false);

  const jsonCache = useRef<Map<string, unknown>>(new Map());
  const inFlightCache = useRef<Map<string, Promise<unknown>>>(new Map());
  const seededManifest = useRef(Boolean(initialManifest));
  const dossierColumnRef = useRef<HTMLElement | null>(null);
  const listTopRef = useRef<HTMLElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const closingSheet = useRef(false);
  const committedListUrl = useRef('');
  const deepLinkTargetRef = useRef('');

  const revealResults = useCallback(() => {
    const list = listTopRef.current;
    if (list && list.getBoundingClientRect().top < 0) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, []);

  const applySnapshot = useCallback((snap: UrlSnapshot) => {
    deepLinkTargetRef.current = snap.selectedId;
    setView(snap.view);
    setAgentSubView(snap.agentSubView);
    setAgentRegion(snap.agentRegion);
    setHumanCategory(snap.humanCategory);
    setCatalogCategory(snap.catalogCategory);
    setSearchInput(snap.q);
    setSearchQuery(snap.q);
    setSortMode(snap.sortMode);
    setPage(snap.page);
    setSelectedId(snap.selectedId);
    setOnlyFavorites(snap.onlyFavorites);
    setOnlyCnPay(snap.onlyCnPay);
    setOnlyEvidenceA(snap.onlyEvidenceA);
    setParadigmFilter(snap.paradigmFilter);
    setLiquidityFilter(snap.liquidityFilter);
    setFreshnessFilter(snap.freshnessFilter);
    setOnlyChinaHuman(snap.onlyChinaHuman);
    setOnlyOpenHuman(snap.onlyOpenHuman);
    setOnlyNoFeeHuman(snap.onlyNoFeeHuman);
    setTypeFilter(snap.typeFilter);
    setIncomeFilter(snap.incomeFilter);
    setAutomationFilter(snap.automationFilter);
  }, []);

  const fetchJson = useCallback(async <T,>(url: string, cacheKey?: string): Promise<T> => {
    if (cacheKey && jsonCache.current.has(cacheKey)) {
      return jsonCache.current.get(cacheKey) as T;
    }
    const flightKey = cacheKey ?? url;
    const existing = inFlightCache.current.get(flightKey);
    if (existing) return existing as Promise<T>;

    const promise = (async () => {
      const response = await fetch(url, { cache: 'no-cache' });
      if (!response.ok) {
        throw new Error(`读取 ${url} 失败 (HTTP ${response.status})`);
      }
      const payload = await response.json();
      const data = (Array.isArray(payload) ? currentRows(payload).filter(item =>
        !url.startsWith('/data/top10.json') || item.top10_rank) : payload) as T;
      if (cacheKey) jsonCache.current.set(cacheKey, data);
      return data;
    })();

    inFlightCache.current.set(flightKey, promise);
    try {
      return await promise;
    } finally {
      inFlightCache.current.delete(flightKey);
    }
  }, []);

  // Hydrate favorites (plus multi-tab storage sync), URL params, and listen to browser back/forward
  useEffect(() => {
    let active = true;
    const loadFavorites = () => {
      try {
        const saved = window.localStorage.getItem(FAVORITES_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            setFavorites(new Set(parsed.filter((item) => typeof item === 'string')));
            return;
          }
        }
        setFavorites(new Set());
      } catch {
        // Ignore storage restrictions.
      }
    };

    Promise.resolve().then(() => {
      if (!active) return;
      loadFavorites();
      applySnapshot(readStateFromSearch(window.location.search, riskIds));
      setSheet(historySheet());
      setUrlHydrated(true);
    });

    const handleStorage = (event: StorageEvent) => {
      if (event.key === FAVORITES_KEY || event.key === null) loadFavorites();
    };

    const handlePopState = () => {
      closingSheet.current = false;
      setSheet(historySheet());
      // Applying a filter commits the draft to the underlying list entry.
      // Escape, backdrop and browser Back simply restore the original list.
      if (committedListUrl.current) {
        window.history.replaceState(window.history.state, '', committedListUrl.current);
        committedListUrl.current = '';
        return;
      }
      applySnapshot(readStateFromSearch(window.location.search, riskIds));
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || historySheet()) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener('popstate', handlePopState);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      active = false;
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [applySnapshot, riskIds]);

  const commitSearch = useCallback(() => {
    // Read the live input for clicks that land before the debounce expires.
    // This also keeps row callbacks stable while the user is typing.
    const input = searchInputRef.current?.value;
    if (composing || input === undefined || input === searchQuery) return;
    revealResults();
    setSearchQuery(input);
    setPage(1);
    setSelectedId('');
    if (input.trim()) {
      trackMonitoringEvent('search_used', {
        view,
        query_length_bucket: getQueryLengthBucket(input),
      });
    }
    return input.trim();
  }, [composing, searchQuery, view, revealResults]);

  // Never filter a partial Chinese IME composition.
  useEffect(() => {
    if (composing || searchInput === searchQuery) return;
    const timer = window.setTimeout(commitSearch, searchInput ? 110 : 0);
    return () => window.clearTimeout(timer);
  }, [composing, searchInput, searchQuery, commitSearch]);

  // Step A: Load manifest independently (skip when seeded from SSR on initial load)
  useEffect(() => {
    if (retryNonce === 0 && initialManifest && seededManifest.current) {
      seededManifest.current = false;
      jsonCache.current.set('manifest:latest', initialManifest);
      if (initialAgentItems) {
        jsonCache.current.set(`agent-radar:${initialManifest.data_version}`, initialAgentItems);
      }
      if (initialTop10) {
        jsonCache.current.set(`top10:${initialManifest.data_version}`, initialTop10);
      }
      return;
    }
    let cancelled = false;
    async function loadManifest() {
      setManifestError('');
      try {
        const nextManifest = await fetchJson<Manifest>('/data/manifest.json', 'manifest:latest');
        if (!cancelled) setManifest(nextManifest);
      } catch (error) {
        if (!cancelled) setManifestError(error instanceof Error ? error.message : String(error));
      }
    }
    loadManifest();
    return () => {
      cancelled = true;
    };
  }, [fetchJson, retryNonce, initialManifest, initialAgentItems, initialTop10]);

  // The featured page has everything it needs in the HTML. Only read the
  // larger archive when the visitor approaches one of its tabs or searches.
  function prepareAgentArchive() {
    if (agentReady || !manifest || !initialTop10) return;
    const version = manifest.data_version;
    void fetchJson<Opportunity[]>(`/data/agent-radar.json?v=${encodeURIComponent(version)}`, `agent-radar:${version}`)
      .then((rows) => {
        setAgentItems(rows);
        setAgentReady(true);
      })
      .catch(() => { /* An explicit selection shows the retry UI if the request fails. */ });
  }

  // Keep each downloaded region independently. A cached tab switch is one render:
  // no loading flash and no frame painted with rows from the previous region.
  useEffect(() => {
    if (!urlHydrated || !manifest || combined || sliceReady) return;
    let cancelled = false;
    const activeManifest = manifest;

    async function loadSlice() {
      const versionQuery = `v=${encodeURIComponent(activeManifest.data_version)}`;
      setSliceError(null);
      try {
        if (view === 'agent') {
          const [radar, top10] = await Promise.all([
            fetchJson<Opportunity[]>(`/data/agent-radar.json?${versionQuery}`, `agent-radar:${activeManifest.data_version}`),
            fetchJson<Opportunity[]>(`/data/top10.json?${versionQuery}`, `top10:${activeManifest.data_version}`),
          ]);
          if (cancelled) return;
          setAgentItems(radar);
          setTop10Items(top10);
          setAgentReady(true);
        } else if (view === 'human') {
          const slug = categorySlugs[humanCategory];
          const rows = await fetchJson<Opportunity[]>(
            `/data/library/${slug}.json?${versionQuery}`,
            `library:${slug}:${activeManifest.data_version}`,
          );
          if (cancelled) return;
          setHumanSlices((prev) => ({ ...prev, [humanCategory]: rows }));
        }
      } catch (error) {
        if (!cancelled) setSliceError({ key: activeSlice, message: error instanceof Error ? error.message : String(error) });
      }
    }

    loadSlice();
    return () => { cancelled = true; };
  }, [urlHydrated, manifest, view, activeSlice, sliceReady, humanCategory, combined, retryNonce, fetchJson]);

  // Keep the current list usable when a different region cannot be loaded.
  const needsCatalog = combined || Boolean(searchQuery.trim() || (onlyFavorites && favorites.size));
  useEffect(() => {
    if (!manifest || !needsCatalog || globalCatalog) return;
    let cancelled = false;
    const activeManifest = manifest;
    const versionQuery = `v=${encodeURIComponent(activeManifest.data_version)}`;
    Promise.all([
      fetchJson<Opportunity[]>(`/data/agent-radar.json?${versionQuery}`, `agent-radar:${activeManifest.data_version}`),
      fetchJson<Opportunity[]>(`/data/top10.json?${versionQuery}`, `top10:${activeManifest.data_version}`),
      fetchJson<Opportunity[]>(`/data/library/human-cn.json?${versionQuery}`, `library:human-cn:${activeManifest.data_version}`),
      fetchJson<Opportunity[]>(`/data/library/human-global.json?${versionQuery}`, `library:human-global:${activeManifest.data_version}`),
    ])
      .then(([agent, top10, humanCn, humanGlobal]) => {
        if (!cancelled) {
          setCatalogFailed(false);
          setGlobalCatalog({ agent, top10, humanCn, humanGlobal });
          setAgentItems(agent);
          setTop10Items(top10);
          setAgentReady(true);
          setHumanSlices({ '真人国内': humanCn, '真人国外': humanGlobal });
        }
      })
      .catch(() => {
        if (!cancelled) setCatalogFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [manifest, needsCatalog, globalCatalog, fetchJson, retryNonce]);

  const pageSize = manifest?.page_size ?? 30;

  const filteredAgent = useMemo(() => {
    const base = agentSubView === 'all' ? agentItems.filter(item => item.recommendation !== 'avoid')
      : agentSubView === 'top'
        ? top10Items
        : agentSubView === 'watch'
          ? agentItems.filter(
              (item) =>
                item.money_direction !== 'spend' &&
                item.lifecycle_stage !== 'S1' &&
                item.lifecycle_stage !== 'S5',
            )
          : agentSubView === 'ended'
            ? agentItems.filter((item) => isCampaignEnded(item))
            : agentItems.filter((item) => isTruePitfall(item));

    const filtered = base.filter((item) => {
      if (agentRegion !== 'all' && item.category !== agentRegion) return false;
      if (onlyCnPay && !hasDomesticAgentPayout(item)) return false;
      if (onlyEvidenceA && item.evidence_level < 2) return false;
      if (paradigmFilter && item.monetization_paradigm !== paradigmFilter) return false;
      if (liquidityFilter && item.liquidity_signal !== liquidityFilter) return false;
      if (freshnessFilter && item.freshness !== freshnessFilter) return false;
      if (onlyFavorites && !favorites.has(item.id)) return false;
      return matchesSearch(opportunitySearchParts(item), searchQuery);
    });

    return sortOpportunities(filtered, sortMode, agentSubView === 'top');
  }, [
    agentItems,
    top10Items,
    agentSubView,
    agentRegion,
    onlyCnPay,
    onlyEvidenceA,
    paradigmFilter,
    liquidityFilter,
    freshnessFilter,
    onlyFavorites,
    favorites,
    searchQuery,
    sortMode,
  ]);

  const filteredHuman = useMemo(() => {
    const filtered = humanItems.filter((item) => {
      if (onlyChinaHuman && !hasDomesticEntry(item)) return false;
      if (onlyOpenHuman && !hasOpenEntry(item)) return false;
      if (onlyNoFeeHuman && (item.fee_model !== '无前置费用' || !hasOpenEntry(item) || item.evidence_level < 2)) return false;
      if (onlyEvidenceA && item.evidence_level < 2) return false;
      if (typeFilter && item.facet_type !== typeFilter) return false;
      if (incomeFilter && item.income_model !== incomeFilter) return false;
      if (automationFilter && item.automation_level !== automationFilter) return false;
      if (freshnessFilter && item.freshness !== freshnessFilter) return false;
      if (onlyFavorites && !favorites.has(item.id)) return false;
      return matchesSearch(opportunitySearchParts(item), searchQuery);
    });
    return sortOpportunities(filtered, sortMode, false);
  }, [
    humanItems,
    onlyChinaHuman,
    onlyOpenHuman,
    onlyNoFeeHuman,
    onlyEvidenceA,
    typeFilter,
    incomeFilter,
    automationFilter,
    freshnessFilter,
    onlyFavorites,
    favorites,
    searchQuery,
    sortMode,
  ]);

  const filteredCatalog = useMemo(() => {
    if (!combined) return emptyHuman;
    const filtered = catalogRows.filter(item => {
      if ((item.recommendation === 'avoid') !== (view === 'risk')) return false;
      if (catalogCategory !== 'all' && item.category !== catalogCategory) return false;
      if (typeFilter && item.facet_type !== typeFilter) return false;
      if (view === 'all' && onlyChinaHuman && !hasDomesticEntry(item)) return false;
      if (view === 'all' && onlyNoFeeHuman && (item.fee_model !== '无前置费用' || !hasOpenEntry(item))) return false;
      if (freshnessFilter && item.freshness !== freshnessFilter) return false;
      if (onlyFavorites && !favorites.has(item.id)) return false;
      return matchesSearch(opportunitySearchParts(item), searchQuery);
    });
    return sortOpportunities(filtered, sortMode, false);
  }, [combined, catalogRows, catalogCategory, view, typeFilter, onlyChinaHuman, onlyNoFeeHuman,
    freshnessFilter, searchQuery, sortMode, onlyFavorites, favorites]);
  const loadError = manifestError || (combined && catalogFailed && !globalCatalog ? 'catalog'
    : !sliceReady && sliceError?.key === activeSlice ? sliceError.message : '');
  const loading = !loadError && (!manifest || !sliceReady);
  const activeOpportunities = combined ? filteredCatalog : view === 'agent' ? filteredAgent : filteredHuman;
  const activeCount = activeOpportunities.length;
  const pageCount = Math.max(1, Math.ceil(activeCount / pageSize));
  const safePage = loading ? page : Math.min(page, pageCount);
  const pageStart = (safePage - 1) * pageSize;

  // Auto-paginate & scroll when deep-linked (?selected=ID) lives on another page
  useEffect(() => {
    if (loading || !selectedId || deepLinkTargetRef.current !== selectedId) return;
    const listIds = activeOpportunities.map((x) => x.id);
    const idx = listIds.indexOf(selectedId);
    if (idx === -1) return;
    const targetPage = Math.floor(idx / pageSize) + 1;
    const rafId = window.requestAnimationFrame(() => {
      if (targetPage !== safePage) {
        setPage(targetPage);
        return;
      }
      deepLinkTargetRef.current = '';
      const el = document.querySelector<HTMLElement>(`[data-row-id="${CSS.escape(selectedId)}"]`);
      el?.scrollIntoView({ block: 'center', behavior: 'auto' });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [loading, selectedId, activeOpportunities, pageSize, safePage]);

  const pageOpportunities = useMemo(
    () => activeOpportunities.slice(pageStart, pageStart + pageSize),
    [activeOpportunities, pageStart, pageSize],
  );
  const selectedOpportunity = useMemo(() => {
    if (selectedId) return activeOpportunities.find(item => item.id === selectedId) ?? null;
    return pageOpportunities[0] ?? activeOpportunities[0] ?? null;
  }, [activeOpportunities, pageOpportunities, selectedId]);

  const activeSelectionId = selectedOpportunity?.id;
  const hasSelection = Boolean(selectedId && activeSelectionId === selectedId);
  const guide = selectedOpportunity && selectedOpportunity.recommendation !== 'avoid'
    ? getQuickstartGuide(selectedOpportunity.id) : null;
  useLayoutEffect(() => {
    const panel = dossierColumnRef.current;
    if (!panel || window.innerWidth < 1120) return;
    panel.scrollTop = 0;
    if (hasSelection) {
      // Near the end of the grid, the sticky panel can be pushed under the
      // masthead. Reveal just the covered part before the new record paints.
      const top = panel.getBoundingClientRect().top;
      const inset = Number.parseFloat(getComputedStyle(panel).top);
      if (top < inset - 1) window.scrollBy({ top: top - inset, behavior: 'instant' });
    }
  }, [activeSelectionId, hasSelection]);

  useEffect(() => {
    // Forward, reload, or another tab may point to a bookmark since removed.
    // Never fall through to the first *other* record or leave a phantom sheet.
    if (sheet !== 'dossier' || loading || hasSelection || closingSheet.current) return;
    const url = new URL(location.href);
    url.searchParams.delete('selected');
    window.history.replaceState({ ...window.history.state, coordinateSheet: null }, '', url);
    let current = true;
    queueMicrotask(() => {
      if (!current) return;
      setSelectedId('');
      setSheet(null);
    });
    return () => { current = false; };
  }, [sheet, loading, hasSelection]);

  // Routes and counts share the same category. Preserve the query and bookmarks,
  // clearing filters that would silently hide matches in the destination.
  const crossTabJumps = useMemo<CrossTabJump[]>(() => {
    const q = searchQuery.trim();
    if (!globalCatalog || (!q && !onlyFavorites)) return [];
    const jumps: CrossTabJump[] = [];
    const defaults = { ...readStateFromSearch(''), q, onlyFavorites };
    const add = (label: string, count: number, destination: Partial<UrlSnapshot>) => {
      if (!count) return;
      const target = { ...defaults, ...destination };
      jumps.push({ key: label, label, count, target });
    };
    const matches = (item: Opportunity) => (!onlyFavorites || favorites.has(item.id))
      && matchesSearch(opportunitySearchParts(item), q);
    if (view !== 'all' || catalogCategory !== 'all') {
      if (view !== 'agent' && !(view === 'all' && catalogCategory.startsWith('Agent'))) {
        const count = globalCatalog.agent.filter(item => item.recommendation !== 'avoid' && matches(item)).length;
        add('AI 渠道', count, { view: 'agent', agentSubView: 'all' });
      } else if (view === 'agent' && (agentSubView !== 'all' || agentRegion !== 'all')) {
        const others = globalCatalog.agent.filter(item => item.recommendation !== 'avoid'
          && !filteredAgent.some(current => current.id === item.id) && matches(item));
        if (others.length) add('全部 AI 渠道', others.length + filteredAgent.filter(x => x.recommendation !== 'avoid').length,
          { view: 'agent', agentSubView: 'all' });
      }
      for (const category of HUMAN_CATEGORIES) {
        if ((view === 'human' && category === humanCategory) || (view === 'all' && category === catalogCategory)) continue;
        const domestic = category === '真人国内';
        const rows = domestic ? globalCatalog.humanCn : globalCatalog.humanGlobal;
        add(domestic ? '国内接单' : '海外远程', rows.filter(item => item.recommendation !== 'avoid' && matches(item)).length,
          { view: 'human', humanCategory: category });
      }
    }
    if (view !== 'risk' || catalogCategory !== 'all') {
      const risks = catalogRows.filter(item => item.recommendation === 'avoid' && matches(item));
      add('避坑记录', risks.length, { view: 'risk', catalogCategory: 'all' });
    }
    return jumps;
  }, [searchQuery, globalCatalog, onlyFavorites, favorites, view, agentSubView, humanCategory,
    catalogCategory, catalogRows, agentRegion, filteredAgent]);

  // Sync clean URL parameters after data finishes loading
  useEffect(() => {
    if (!urlHydrated || loading || loadError) return;
    const nextSearch = buildSearchFromState({
      view,
      agentSubView,
      agentRegion,
      humanCategory,
      catalogCategory,
      q: searchQuery,
      sortMode,
      page: safePage,
      selectedId,
      onlyFavorites,
      onlyCnPay,
      onlyEvidenceA,
      paradigmFilter,
      liquidityFilter,
      freshnessFilter,
      onlyChinaHuman,
      onlyOpenHuman,
      onlyNoFeeHuman,
      typeFilter,
      incomeFilter,
      automationFilter,
    });
    const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
    if (`${window.location.pathname}${window.location.search}${window.location.hash}` !== nextUrl) {
      window.history.replaceState(window.history.state, '', nextUrl);
    }
  }, [
    urlHydrated,
    loading,
    loadError,
    view,
    agentSubView,
    agentRegion,
    humanCategory,
    catalogCategory,
    searchQuery,
    sortMode,
    safePage,
    selectedId,
    onlyFavorites,
    onlyCnPay,
    onlyEvidenceA,
    paradigmFilter,
    liquidityFilter,
    freshnessFilter,
    onlyChinaHuman,
    onlyOpenHuman,
    onlyNoFeeHuman,
    typeFilter,
    incomeFilter,
    automationFilter,
  ]);

  function resetPosition() {
    setPage(1);
    setSelectedId('');
  }

  function clearFilters() {
    setSearchInput('');
    setSearchQuery('');
    setOnlyFavorites(false);
    setFreshnessFilter('');
    setSortMode('default');
    setAgentRegion('all');
    setOnlyCnPay(false);
    setOnlyEvidenceA(false);
    setParadigmFilter('');
    setLiquidityFilter('');
    setOnlyChinaHuman(false);
    setOnlyOpenHuman(false);
    setOnlyNoFeeHuman(false);
    setTypeFilter('');
    setIncomeFilter('');
    setAutomationFilter('');
    resetPosition();
  }

  function pushViewHistory(nextSnap: UrlSnapshot) {
    const nextSearch = buildSearchFromState(nextSnap);
    window.history.pushState(null, '', `${window.location.pathname}?${nextSearch}`);
  }

  function currentSnapshot(overrides: Partial<UrlSnapshot> = {}): UrlSnapshot {
    return {
      view,
      agentSubView,
      agentRegion,
      humanCategory,
      catalogCategory,
      q: searchQuery,
      sortMode,
      page: 1,
      selectedId: '',
      onlyFavorites,
      onlyCnPay,
      onlyEvidenceA,
      paradigmFilter,
      liquidityFilter,
      freshnessFilter,
      onlyChinaHuman,
      onlyOpenHuman,
      onlyNoFeeHuman,
      typeFilter,
      incomeFilter,
      automationFilter,
      ...overrides,
    };
  }

  function jumpToResults(target: UrlSnapshot) {
    pushViewHistory(target);
    applySnapshot(target);
    trackMonitoringEvent('tab_switch', { view: target.view });
    listTopRef.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }

  function switchView(nextView: ViewMode) {
    if (nextView === view) return;
    revealResults();
    const next = { ...readStateFromSearch(''), view: nextView, sortMode, q: searchInput.trim(), onlyFavorites };
    pushViewHistory(next);
    applySnapshot(next);
    trackMonitoringEvent('tab_switch', { view: nextView });
  }

  function switchAgentSubView(nextSub: AgentSubView) {
    if (nextSub === agentSubView) return;
    pushViewHistory(currentSnapshot({ agentSubView: nextSub }));
    setAgentSubView(nextSub);
    resetPosition();
  }

  function switchHumanCategory(cat: Category) {
    if (cat === humanCategory) return;
    pushViewHistory(currentSnapshot({ humanCategory: cat }));
    setHumanCategory(cat);
    resetPosition();
  }

  function switchCatalogCategory(cat: UrlSnapshot['catalogCategory']) {
    if (cat === catalogCategory) return;
    pushViewHistory(currentSnapshot({ catalogCategory: cat, typeFilter: '' }));
    setCatalogCategory(cat);
    setTypeFilter('');
    resetPosition();
  }

  function handleSearchSubmit(event: FormEvent) {
    event.preventDefault();
    commitSearch();
  }

  const openSheetWithHistory = useCallback((next: Sheet, id?: string) => {
    if (historySheet() || closingSheet.current) return;
    const url = new URL(window.location.href);
    const submitted = commitSearch();
    if (submitted !== undefined) {
      if (submitted) url.searchParams.set('q', submitted);
      else url.searchParams.delete('q');
      url.searchParams.delete('page');
      url.searchParams.delete('selected');
    }
    if (id) url.searchParams.set('selected', id);
    if (id || submitted !== undefined) {
      // The list and the sheet have to agree when Back restores the query.
      window.history.replaceState(window.history.state, '', url);
    }
    window.history.pushState({ ...window.history.state, coordinateSheet: next }, '', url);
    setSheet(next);
  }, [commitSearch]);

  function requestSheetClose() {
    if (closingSheet.current) return;
    if (!historySheet()) {
      setSheet(null);
      return;
    }
    closingSheet.current = true;
    window.history.back();
  }

  function returnToList(snapshot: UrlSnapshot) {
    if (closingSheet.current) return;
    const query = buildSearchFromState(snapshot);
    if (historySheet()) committedListUrl.current = `${window.location.pathname}?${query}${window.location.hash}`;
    requestSheetClose();
  }

  function applyFilters() {
    returnToList(currentSnapshot({ page: safePage, selectedId }));
    show(`已筛选 · ${activeCount} 条结果`);
  }

  function toggleFavorite(id: string) {
    const next = new Set(favorites);
    const removed = next.delete(id);
    if (!removed) next.add(id);
    setFavorites(next);
    trackMonitoringEvent('save_toggle', { opportunity_id: id, state: removed ? 'removed' : 'added', entry: 'radar' });
    try {
      window.localStorage.setItem(FAVORITES_KEY, JSON.stringify([...next]));
      show(removed ? '已取消收藏' : '已加入收藏');
    } catch {
      show('浏览器未允许保存，收藏变化仅在本页有效', true);
    }
    if (onlyFavorites && removed) {
      // Never move a second saved record under the user's finger in the same sheet.
      setSelectedId('');
      const nextPage = Math.min(safePage, Math.max(1, Math.ceil((activeCount - 1) / pageSize)));
      setPage(nextPage);
      if (sheet === 'dossier') returnToList(currentSnapshot({ page: nextPage }));
    }
  }

  const selectRecord = useCallback((id: string) => {
    if (window.innerWidth < 1120) openSheetWithHistory('dossier', id);
    else commitSearch();
    setSelectedId(id);
    trackMonitoringEvent('opportunity_open', {
      opportunity_id: id,
      category: view === 'agent' ? 'Agent' : view === 'human' ? humanCategory : catalogCategory,
      evidence_layer: view,
      entry: 'table_row',
    });
  }, [openSheetWithHistory, commitSearch, view, humanCategory, catalogCategory]);

  function goToPage(nextPage: number) {
    setPage(nextPage);
    setSelectedId('');
    listTopRef.current?.scrollIntoView({ behavior: 'instant', block: 'start' });
  }

  const activeFilterCount =
    (view === 'agent'
      ? Number(agentRegion !== 'all') +
        Number(onlyCnPay) +
        Number(onlyEvidenceA) +
        Number(Boolean(paradigmFilter)) +
        Number(Boolean(liquidityFilter))
      : view === 'human'
        ? Number(onlyChinaHuman) +
          Number(onlyOpenHuman) +
          Number(onlyNoFeeHuman) +
          Number(onlyEvidenceA) +
          Number(Boolean(typeFilter)) +
          Number(Boolean(incomeFilter)) +
          Number(Boolean(automationFilter))
        : Number(Boolean(typeFilter)) + Number(onlyChinaHuman) + Number(onlyNoFeeHuman)) +
    Number(Boolean(freshnessFilter)) +
    Number(Boolean(searchQuery.trim())) +
    Number(onlyFavorites) +
    Number(sortMode !== 'default');

  const humanFacetOptions = useMemo(() => {
    const types = Array.from(new Set(humanItems.map((item) => item.facet_type).filter(Boolean))).sort();
    const incomes = Array.from(new Set(humanItems.map((item) => item.income_model).filter(Boolean))).sort();
    const autos = Array.from(new Set(humanItems.map((item) => item.automation_level).filter(Boolean))).sort();
    return { types, incomes, autos };
  }, [humanItems]);

  const watchAgentCount = manifest
    ? (manifest.totals.lifecycle.watch_all ??
      manifest.totals.lifecycle.S2 +
        manifest.totals.lifecycle.S3 +
        manifest.totals.lifecycle.pending_review)
    : '--';
  const pitfallAgentCount = manifest
    ? (manifest.totals.lifecycle.pitfall ??
      manifest.totals.lifecycle.S5 + manifest.totals.lifecycle.spend)
    : '--';
  const totalAgentCount = manifest ? manifest.counts.opportunities['Agent 国内'] + manifest.counts.opportunities['Agent 国外'] : '--';
  const totalHumanCount = manifest ? manifest.counts.opportunities['真人国内'] + manifest.counts.opportunities['真人国外'] : '--';
  const categoryCounts = view === 'risk' ? manifest?.counts.risks : manifest?.counts.opportunities;
  const latestCheckedDate = manifest?.latest_checked ?? manifest?.reference_date ?? '--';
  const suggestDomesticPayout = view === 'agent' && onlyCnPay && agentSubView !== 'top'
    && !onlyFavorites && !searchQuery.trim() && top10Items.some(hasDomesticAgentPayout);

  const resultLinks = crossTabJumps.length > 0 && (
    <nav className="cross-tab-jumps" aria-label="其他分类中的结果">
      {crossTabJumps.map((jump) => (
        <button key={jump.key} type="button" className="cta-secondary btn-press"
          onClick={() => jumpToResults(jump.target)}>
          {jump.label}<strong className="tabular">{jump.count}</strong>
          <ArrowRight size={16} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
        </button>
      ))}
    </nav>
  );

  const currentHeading = view === 'agent'
    ? 'AI 渠道 · ' + ({all:'全部', top:'个人收款', watch:'附加条件', ended:'已结束存档', pitfall:'避坑记录'})[agentSubView]
    : view === 'human' ? '真人接单 · ' + shortRegionLabel(humanCategory)
      : (view === 'risk' ? '避坑记录' : '全部机会') + (catalogCategory === 'all' ? '' : ' · ' + categoryDisplayLabels[catalogCategory]);

  const renderFilterFields = (inSheet: boolean) => (
    <>
      <div className="sheet-select-grid">
        <SelectControl
          label="排序方式"
          value={sortMode}
          onChange={(val) => {
            setSortMode(val as SortMode);
            resetPosition();
          }}
          options={[
            { value: 'default', label: '默认顺序' },
            { value: 'latest', label: '资料日期' },
            { value: 'confidence', label: '核实程度' },
            { value: 'name', label: '名称排序' },
          ]}
        />
      </div>

      {view === 'agent' ? (
        <>
          <div>
            <h3 className="sheet-section-title">快速筛选</h3>
            <div className="sheet-chips-wrap">
              <button
                type="button"
                className="filter-chip btn-press"
                aria-pressed={onlyCnPay}
                onClick={() => { trackMonitoringEvent('filter_apply', { filter: 'OnlyCnPay', value: !onlyCnPay }); setOnlyCnPay((v) => !v); resetPosition(); }}
              >
                国内个人可收款
              </button>
              <button
                type="button"
                className="filter-chip btn-press"
                aria-pressed={onlyEvidenceA}
                onClick={() => { trackMonitoringEvent('filter_apply', { filter: 'OnlyEvidenceA', value: !onlyEvidenceA }); setOnlyEvidenceA((v) => !v); resetPosition(); }}
              >
                已核规则
              </button>
            </div>
          </div>
          <div className="sheet-select-grid">
            <SelectControl
              label="地区"
              value={agentRegion}
              onChange={(v) => { trackMonitoringEvent('filter_apply', { filter: 'AgentRegion', value: v }); setAgentRegion(v as AgentRegionFilter); resetPosition(); }}
              options={[
                { value: 'all', label: '全部地区' },
                { value: 'Agent 国内', label: `国内 (${manifest?.counts.agent_radar.region['Agent 国内'] ?? '--'})` },
                { value: 'Agent 国外', label: `国外 (${manifest?.counts.agent_radar.region['Agent 国外'] ?? '--'})` },
              ]}
            />
            <SelectControl
              label="赚钱方式"
              value={paradigmFilter}
              onChange={(v) => { trackMonitoringEvent('filter_apply', { filter: 'ParadigmFilter', value: v }); setParadigmFilter(v); resetPosition(); }}
              options={[
                { value: '', label: '全部' },
                ...(manifest?.facet_options.paradigm ?? []).map((opt) => ({
                  value: opt,
                  label: paradigmDisplayLabels[opt] ?? opt,
                })),
              ]}
            />
            <SelectControl
              label="单量情况"
              value={liquidityFilter}
              onChange={(v) => { trackMonitoringEvent('filter_apply', { filter: 'LiquidityFilter', value: v }); setLiquidityFilter(v); resetPosition(); }}
              options={[
                { value: '', label: '全部' },
                ...(manifest?.facet_options.liquidity_signal ?? []).map((opt) => ({
                  value: opt,
                  label: liquidityDisplayLabels[opt] ?? opt,
                })),
              ]}
            />
          </div>
        </>
      ) : view === 'human' ? (
        <>
          <div>
            <h3 className="sheet-section-title">快速筛选</h3>
            <div className="sheet-chips-wrap">
              <button
                type="button"
                className="filter-chip btn-press"
                aria-pressed={onlyChinaHuman}
                onClick={() => { trackMonitoringEvent('filter_apply', { filter: 'OnlyChinaHuman', value: !onlyChinaHuman }); setOnlyChinaHuman((v) => !v); resetPosition(); }}
              >
                国内可参与 · 已核规则
              </button>
              <button
                type="button"
                className="filter-chip btn-press"
                aria-pressed={onlyOpenHuman}
                onClick={() => { trackMonitoringEvent('filter_apply', { filter: 'OnlyOpenHuman', value: !onlyOpenHuman }); setOnlyOpenHuman((v) => !v); resetPosition(); }}
              >
                入口可访问
              </button>
              <button
                type="button"
                className="filter-chip btn-press"
                aria-pressed={onlyNoFeeHuman}
                onClick={() => { trackMonitoringEvent('filter_apply', { filter: 'OnlyNoFeeHuman', value: !onlyNoFeeHuman }); setOnlyNoFeeHuman((v) => !v); resetPosition(); }}
              >
                免前期收费
              </button>
              <button
                type="button"
                className="filter-chip btn-press"
                aria-pressed={onlyEvidenceA}
                onClick={() => { trackMonitoringEvent('filter_apply', { filter: 'OnlyEvidenceA', value: !onlyEvidenceA }); setOnlyEvidenceA((v) => !v); resetPosition(); }}
              >
                已核规则
              </button>
            </div>
          </div>
          <div className="sheet-select-grid">
            <SelectControl
              label="类型"
              value={typeFilter}
              onChange={(v) => { trackMonitoringEvent('filter_apply', { filter: 'TypeFilter', value: v }); setTypeFilter(v); resetPosition(); }}
              options={[{ value: '', label: '全部' }, ...humanFacetOptions.types.map((o) => ({ value: o, label: o }))]}
            />
            <SelectControl
              label="收入"
              value={incomeFilter}
              onChange={(v) => { trackMonitoringEvent('filter_apply', { filter: 'IncomeFilter', value: v }); setIncomeFilter(v); resetPosition(); }}
              options={[{ value: '', label: '全部' }, ...humanFacetOptions.incomes.map((o) => ({ value: o, label: o }))]}
            />
            <SelectControl
              label="运作方式"
              value={automationFilter}
              onChange={(v) => { trackMonitoringEvent('filter_apply', { filter: 'AutomationFilter', value: v }); setAutomationFilter(v); resetPosition(); }}
              options={[{ value: '', label: '全部' }, ...humanFacetOptions.autos.map((o) => ({ value: o, label: o }))]}
            />
          </div>
        </>
      ) : view === 'all' ? (
        <div className="sheet-select-grid">
          <SelectControl
            label="机会类型"
            value={typeFilter}
            onChange={(value) => { setTypeFilter(value); resetPosition(); }}
            options={[{ value: '', label: '全部' },
              ...Array.from(new Set(catalogRows.filter(row => row.recommendation !== 'avoid'
                && (catalogCategory === 'all' || row.category === catalogCategory)).map(row => row.facet_type)))
                .map(value => ({ value, label: value }))]}
          />
          <button type="button" className="filter-chip btn-press" aria-pressed={onlyChinaHuman}
            onClick={() => { setOnlyChinaHuman(!onlyChinaHuman); resetPosition(); }}>国内可参与</button>
          <button type="button" className="filter-chip btn-press" aria-pressed={onlyNoFeeHuman}
            onClick={() => { setOnlyNoFeeHuman(!onlyNoFeeHuman); resetPosition(); }}>无前置费用</button>
        </div>
      ) : null}

      <div className="sheet-select-grid">
        <SelectControl
          label="更新时间"
          value={freshnessFilter}
          onChange={(v) => { trackMonitoringEvent('filter_apply', { filter: 'FreshnessFilter', value: v }); setFreshnessFilter(v); resetPosition(); }}
          options={[
            { value: '', label: '全部' },
            { value: 'fresh', label: '近期已复查 (<=30天)' },
            { value: 'due', label: '建议复查 (31-60天)' },
            { value: 'stale', label: '较早记录 (>60天)' },
          ]}
        />
      </div>

      {inSheet ? (
        <div className="sheet-filter-actions">
          <button type="button" className="cta-secondary btn-press" onClick={clearFilters}>
            重置全部
          </button>
          <button type="button" className="cta-primary btn-press" onClick={applyFilters}>
            查看 {activeCount} 条结果
          </button>
        </div>
      ) : null}
    </>
  );

  return (
    <main className="app-shell" id="top">
      {feedback}
      {/* Bar 1: Unified 56px Sticky Masthead */}
      <header className="masthead">
        <div className="masthead-inner">
          <div className="brand-lockup">
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" className="brand-wordmark">
              机会坐标
            </a>
          </div>

          <SlidingTabList
            role="navigation"
            ariaLabel="主视图"
            activeKey={view}
            className="primary-tabs"
          >
            {([
              ['all', '全部', manifest?.totals.opportunities],
              ['agent', 'AI 渠道', totalAgentCount],
              ['human', '真人接单', totalHumanCount],
              ['risk', '避坑', manifest?.totals.risks],
            ] as const).map(([key, label, count]) => (
              <button key={key} type="button" className="tab-btn btn-press" aria-pressed={view === key} onClick={() => switchView(key)}>
                {label}<span className="tab-count tabular">{count ?? '--'}</span>
              </button>
            ))}
          </SlidingTabList>

          <form className="masthead-search" onSubmit={handleSearchSubmit} role="search">
            <span className="icon-box" aria-hidden="true">
              <Search size={18} strokeWidth={1.5} absoluteStrokeWidth />
            </span>
            <input
              ref={searchInputRef}
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              onCompositionStart={() => setComposing(true)}
              onCompositionEnd={() => setComposing(false)}
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="搜全库平台 / 关键词"
              aria-label="搜全库平台或关键词"
            />
            {searchInput ? (
              <button
                type="button"
                className="search-clear-btn btn-press"
                aria-label="清空搜索"
                onClick={(event) => {
                  dissolve(event.currentTarget);
                  searchInputRef.current?.focus();
                  revealResults();
                  setSearchInput('');
                  setSearchQuery('');
                  resetPosition();
                }}
              >
                <X size={14} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
              </button>
            ) : (
              <kbd className="search-kbd-hint" aria-hidden="true">⌘K</kbd>
            )}
          </form>

          <div className="masthead-actions">
            <button
              type="button"
              className={`masthead-btn btn-press ${onlyFavorites ? 'active' : ''}`}
              aria-pressed={onlyFavorites}
              aria-label="我的收藏"
              title="切换仅看收藏"
              onClick={() => {
                revealResults();
                setOnlyFavorites((v) => !v);
                resetPosition();
              }}
            >
              <span className="icon-box" aria-hidden="true">
                <Bookmark size={18} strokeWidth={1.5} absoluteStrokeWidth />
              </span>
              <span className="btn-label">收藏</span>
              <AnimatedNumber value={favorites.size} className="count-tag" />
            </button>
            <button
              type="button"
              className="masthead-btn btn-press"
              aria-label="使用说明"
              aria-haspopup="dialog"
              onClick={() => openSheetWithHistory('guide')}
            >
              <span className="icon-box" aria-hidden="true">
                <HelpCircle size={18} strokeWidth={1.5} absoluteStrokeWidth />
              </span>
              <span className="btn-label">指南</span>
            </button>
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Bar 2: Compact 48px Subview & Unified Filter Bar */}
      <section className="ledger-subbar" aria-label="视图与筛选">
        <h1 className="sr-only">{currentHeading}</h1>
        <div className="ledger-subbar-inner" data-compact={view === 'agent' && agentSubView !== 'ended' && !activeFilterCount}>
          {view === 'agent' ? (
            <SlidingTabList
              ariaLabel="AI 变现渠道分类"
              activeKey={agentSubView}
              className="subview-tabs"
            >
              {([
                ['all', '全部', totalAgentCount], ['top', '个人收款', manifest?.totals.top10],
                ['watch', '附加条件', watchAgentCount], ['pitfall', '避坑', pitfallAgentCount],
              ] as const).map(([key,label,count]) => (
                <button key={key} type="button" role="tab" aria-controls="radar-results" className="tab-btn btn-press"
                  aria-selected={agentSubView === key} tabIndex={agentSubView === key || (key === 'all' && agentSubView === 'ended') ? 0 : -1}
                  onPointerEnter={prepareAgentArchive} onFocus={prepareAgentArchive} onClick={() => switchAgentSubView(key)}>
                  {label}<span className="tab-count tabular">{count ?? '--'}</span>
                </button>
              ))}
            </SlidingTabList>
          ) : view === 'human' ? (
            <SlidingTabList
              ariaLabel="真人远程接单地区"
              activeKey={humanCategory}
              className="subview-tabs"
            >
              {HUMAN_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-controls="radar-results"
                  className="tab-btn btn-press"
                  aria-selected={humanCategory === cat}
                  tabIndex={humanCategory === cat ? 0 : -1}
                  onClick={() => switchHumanCategory(cat)}
                >
                  {shortRegionLabel(cat)}
                  <span className="tab-count tabular">{manifest?.counts.opportunities[cat] ?? '--'}</span>
                </button>
              ))}
            </SlidingTabList>
          ) : (
            <SlidingTabList ariaLabel={view === 'risk' ? '按分类查避坑' : '全部机会分类'}
              activeKey={catalogCategory} className="subview-tabs catalog-tabs">
              {(['all', ...ALL_CATEGORIES] as const).map(cat => (
                <button key={cat} type="button" role="tab" aria-controls="radar-results"
                  className="tab-btn btn-press" aria-selected={catalogCategory === cat}
                  tabIndex={catalogCategory === cat ? 0 : -1}
                  onClick={() => switchCatalogCategory(cat)}>
                  {cat === 'all' ? '不限' : ({ 'Agent 国内': '国内 AI', 'Agent 国外': '海外 AI', '真人国内': '国内接单', '真人国外': '海外远程' })[cat]}
                  {cat !== 'all' && <span className="tab-count tabular">{categoryCounts?.[cat] ?? '--'}</span>}
                </button>
              ))}
            </SlidingTabList>
          )}

          <div className="subbar-controls">
            {view === 'agent' ? (
              <button
                type="button"
                className="filter-chip btn-press desktop-quick-chip"
                aria-pressed={onlyCnPay}
                onClick={() => { trackMonitoringEvent('filter_apply', { filter: 'OnlyCnPay', value: !onlyCnPay }); setOnlyCnPay((v) => !v); resetPosition(); }}
              >
                国内可收款
              </button>
            ) : view === 'human' ? (
              <button
                type="button"
                className="filter-chip btn-press desktop-quick-chip"
                aria-pressed={onlyChinaHuman}
                onClick={() => { trackMonitoringEvent('filter_apply', { filter: 'OnlyChinaHuman', value: !onlyChinaHuman }); setOnlyChinaHuman((v) => !v); resetPosition(); }}
              >
                国内可参与
              </button>
            ) : null}

            {view === 'agent' && agentSubView === 'ended' ? (
              <>
                <span className="subbar-mode-pill">已结束存档</span>
                <button
                  type="button"
                  className="filter-chip btn-press"
                  onClick={() => switchAgentSubView('top')}
                >
                  返回个人收款渠道
                </button>
              </>
            ) : null}

            <button
              type="button"
              className={`filter-chip btn-press ${activeFilterCount > 0 ? 'has-active' : ''}`}
              aria-haspopup="dialog"
              onClick={() => openSheetWithHistory('filter')}
            >
              <span className="icon-box" aria-hidden="true">
                <SlidersHorizontal size={16} strokeWidth={1.5} absoluteStrokeWidth />
              </span>
              <span className="filter-label">筛选{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
            </button>

            <div className="subbar-sort-desktop">
              <SelectControl
                label="排序"
                value={sortMode}
                onChange={(val) => { setSortMode(val as SortMode); resetPosition(); }}
                options={[
                  { value: 'default', label: '默认' },
                  { value: 'latest', label: '资料日期' },
                  { value: 'confidence', label: '核实程度' },
                  { value: 'name', label: '名称' },
                ]}
              />
            </div>

            {activeFilterCount > 0 ? (
              <button type="button" className="reset-link btn-press" onClick={(event) => {
                dissolve(event.currentTarget);
                clearFilters();
                show('已重置筛选');
              }}>
                <RotateCcw size={14} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
                重置
              </button>
            ) : null}

            <span className="subbar-meta-summary tabular" role="status">
              {loading ? '读取中…' : loadError ? '读取失败' : `${activeCount} 条`}
            </span>
          </div>
        </div>
      </section>

      {/* Main Master-Detail Split */}
      <div id="workspace" className="workspace-split" data-empty={!loading && !activeCount}>
        <section
          ref={listTopRef} id="radar-results" className="ledger-column"
          role="tabpanel" aria-label={currentHeading} aria-busy={loading}
          data-picked={hasSelection}
        >
          {!loading && !loadError && selectedId && !selectedOpportunity && (
            <div role="status" className="catalog-status">
              <span>原链接的项目未入选本期，或不在当前筛选范围。</span>
              <button type="button" className="reset-link" onClick={() => jumpToResults(readStateFromSearch(''))}>查看全部入选机会</button>
            </div>
          )}
          {!loading && !loadError && needsCatalog && !globalCatalog && (
            <div role="status" className="catalog-status">
              {catalogFailed ? (
                <>
                  其他分类暂时无法读取，当前结果只覆盖本分类。
                  <button type="button" className="reset-link" onClick={() => {
                    setCatalogFailed(false);
                    setRetryNonce((v) => v + 1);
                  }}>重试全库搜索</button>
                </>
              ) : '正在查找其他分类…'}
            </div>
          )}
          {!loading && !loadError && activeCount > 0 && resultLinks && (
            <div className="other-results">
              <span>{onlyFavorites ? '其他分类的收藏' : '其他分类也有匹配'}</span>{resultLinks}
            </div>
          )}
          {loading ? (
            <LoadingSkeleton />
          ) : loadError ? (
            <div className="state-panel" role="alert">
              <ShieldAlert size={28} strokeWidth={1.5} absoluteStrokeWidth color="var(--red)" aria-hidden="true" />
              <h2>数据读取失败</h2>
              <p>暂时无法读取这个分类。请检查网络后重试。</p>
              <button type="button" className="cta-primary btn-press" onClick={() => { setCatalogFailed(false); setRetryNonce((v) => v + 1); }}>
                重新加载
              </button>
            </div>
          ) : activeCount === 0 ? (
            <div className="state-panel">
              <Search size={28} strokeWidth={1.5} absoluteStrokeWidth color="var(--tx-muted)" aria-hidden="true" />
              <h2>{onlyFavorites && !favorites.size ? '还没有收藏' : '当前分类下没有匹配条目'}</h2>
              <p>
                {onlyFavorites && !favorites.size
                  ? '打开平台详情，点书签图标就能收藏。收藏会保存在此浏览器中。'
                  : resultLinks
                    ? '在以下分类中找到了匹配结果，切换后保留搜索词和收藏条件。'
                    : suggestDomesticPayout
                      ? '此处没有核实过国内个人收款规则的渠道。可以去个人收款渠道查看，或取消筛选。'
                      : '可以换个关键词，或重置筛选后再试。'}
              </p>
              {resultLinks}
              {suggestDomesticPayout && (
                <button type="button" className="cta-secondary btn-press"
                  onClick={() => jumpToResults(readStateFromSearch('?view=agent&agentView=top&cnPay=1'))}>
                  查看国内收款渠道
                </button>
              )}
              <button type="button" className="cta-primary btn-press"
                onClick={activeFilterCount ? clearFilters : () => jumpToResults(readStateFromSearch(''))}>
                {onlyFavorites && !favorites.size ? '返回列表' : activeFilterCount ? '重置所有筛选' : '查看个人收款渠道'}
              </button>
            </div>
          ) : (
            <OpportunityList
              key={`${activeSlice}:${agentSubView}:${sortMode}:${safePage}`}
              items={pageOpportunities}
              selectedId={selectedOpportunity?.id}
              isAgentView={view === 'agent'}
              isTopSubView={view === 'agent' && agentSubView === 'top'}
              latestChecked={latestCheckedDate}
              onSelect={selectRecord}
            />
          )}

          {!loading && !loadError && selectedOpportunity && guide && (
            <QuickstartStack
              key={selectedOpportunity.id} id={selectedOpportunity.id}
              name={splitOpportunityName(selectedOpportunity.name).shortName} guide={guide}
            />
          )}

          {!loading && !loadError && pageCount > 1 ? (
            <nav className="pagination-bar" aria-label="列表分页">
              <button
                type="button"
                className="page-btn"
                disabled={safePage === 1}
                onClick={() => goToPage(Math.max(1, safePage - 1))}
              >
                <ArrowLeft size={16} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
                上一页
              </button>
              <span className="pagination-info tabular">
                第 {safePage} / {pageCount} 页 · 共 {activeCount} 条
              </span>
              <button
                type="button"
                className="page-btn"
                disabled={safePage === pageCount}
                onClick={() => goToPage(Math.min(pageCount, safePage + 1))}
              >
                下一页
                <ArrowRight size={16} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
              </button>
            </nav>
          ) : null}

          <p className="ledger-footer-note">
            资料来自官网与访问记录，核过规则不代表已有收益。请以官网最新条款为准。
            <a href="/cases#levels">了解证据等级</a>
          </p>
        </section>

        {/* Sticky Right Inspector (Desktop >= 1120px) */}
        <aside ref={dossierColumnRef} className="dossier-column" aria-label="平台详情">
          {!loading && !loadError && selectedOpportunity ? (
            <OpportunityDossier
              item={selectedOpportunity}
              saved={favorites.has(selectedOpportunity.id)}
              onFavorite={() => toggleFavorite(selectedOpportunity.id)}
              onSourceClick={(sourceType) =>
                trackMonitoringEvent('source_click', {
                  opportunity_id: selectedOpportunity.id,
                  source_type: sourceType,
                  entry: 'opportunity_detail',
                })
              }
            />
          ) : null}
        </aside>
      </div>

      {/* Native <dialog> — Guide Modal */}
      <EditorialDialog
        open={sheet === 'guide'}
        title="机会坐标 · 使用指南"
        onRequestClose={requestSheetClose}
      >
        <div className="guide-step-row">
          <span className="guide-num tabular">1</span>
          <div>
            <h3>先选你打算做的事</h3>
            <p className="tabular">
              全部机会按本期精选顺序显示。可以切到「AI 渠道」或「真人接单」查看门槛，也可以从「避坑」查找不建议投入的项目。
            </p>
          </div>
        </div>
        <div className="guide-step-row">
          <span className="guide-num tabular">2</span>
          <div>
            <h3>确认参与条件和收款方式</h3>
            <p>先确认自己能否参加、由谁付款、如何验收、扣费后能否提取。精选附有原文、限制和低成本尝试步骤。作者的自述和采访不计为本站已核对的到账凭证。</p>
          </div>
        </div>
        <div className="guide-step-row">
          <span className="guide-num tabular">3</span>
          <div>
            <h3>搜平台名，查找其他分类</h3>
            <p>按 ⌘K 或 Ctrl+K 搜索。可以查项目名、技能、付款方式或案例作者。切换到有匹配结果的分类时会保留搜索词。</p>
          </div>
        </div>
      </EditorialDialog>

      {/* Native <dialog> — Shared Unified Filter Sheet (Desktop + Mobile) */}
      <EditorialDialog
        open={sheet === 'filter'}
        title="筛选与排序"
        sheet
        onRequestClose={requestSheetClose}
      >
        <div className="sheet-filters-grid">{renderFilterFields(true)}</div>
      </EditorialDialog>

      {/* Native <dialog> — Mobile Dossier Sheet (< 1120px) */}
      <EditorialDialog
        open={sheet === 'dossier' && !loading && !loadError && hasSelection}
        title={selectedOpportunity ? splitOpportunityName(selectedOpportunity.name).shortName : '渠道核验档案'}
        sheet
        onRequestClose={requestSheetClose}
      >
        {selectedOpportunity ? (
          <OpportunityDossier
            item={selectedOpportunity}
            saved={favorites.has(selectedOpportunity.id)}
            compact
            onFavorite={() => toggleFavorite(selectedOpportunity.id)}
            onSourceClick={(sourceType) =>
              trackMonitoringEvent('source_click', {
                opportunity_id: selectedOpportunity.id,
                source_type: sourceType,
                entry: 'opportunity_sheet',
              })
            }
          />
        ) : null}
      </EditorialDialog>
    </main>
  );
}

function SelectControl({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <label className="select-wrap">
      <span className="select-prefix">{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((opt) => (
          <option key={opt.value || '__empty'} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      <span className="select-chevron" aria-hidden="true">
        <ChevronDown size={14} strokeWidth={1.5} absoluteStrokeWidth />
      </span>
    </label>
  );
}

const OpportunityList = memo(function OpportunityList({
  items,
  selectedId,
  isAgentView,
  isTopSubView,
  latestChecked,
  onSelect,
}: {
  items: Opportunity[];
  selectedId?: string;
  isAgentView: boolean;
  isTopSubView: boolean;
  latestChecked: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="ledger-body">
      <div className={`ledger-head ${isTopSubView ? 'top-compact' : ''}`} aria-hidden="true">
        <span>平台与方向</span>
        {!isTopSubView ? <span>{isAgentView ? '当前状态' : '开放状态'}</span> : null}
        <span>{isAgentView ? '收支与结算' : '国内可参与'}</span>
        {isTopSubView ? (
          <span className="ledger-head-summary tabular">最近记录 {latestChecked}</span>
        ) : (
          <>
            <span>核实程度</span>
            <span>资料日期</span>
          </>
        )}
        <span />
      </div>
      {items.map((item) => {
        const { shortLabel: stageShort, cssStage: stageKey } = getStageDisplay(item);
        const spending = item.money_direction === 'spend';
        const cnPayOk = isAgentView ? hasDomesticAgentPayout(item) : hasDomesticEntry(item);
        const cnPayNo = spending || (isAgentView ? item.payout_rail_cn === '不可提现' : item.china_access === '不可参与');
        const payoutText = item.recommendation === 'avoid' ? '仅作避坑' : spending ? '由你付款' : isCampaignEnded(item) ? '历史记录' : isAgentView
          ? (payoutDisplayLabels[item.payout_rail_cn ?? ''] ?? item.payout_rail_cn ?? item.china_access)
          : cnPayOk || cnPayNo ? item.china_access : '有附加条件';
        const { shortName, detailTag } = splitOpportunityName(item.name);
        const cleanTag = item.field_review?.gate ?? (isAgentView ? plainDetailTag(item.id, detailTag) : detailTag);
        const paradigmText = spending ? item.opportunity_type : item.monetization_paradigm
          ? (paradigmDisplayLabels[item.monetization_paradigm] ?? item.monetization_paradigm)
          : item.facet_type;
        const liquidityText = liquidityDescription(item) ?? item.income_model;

        return (
          <button
            type="button"
            key={item.id}
            data-row-id={item.id}
            className={`ledger-row ${isTopSubView ? 'top-compact' : ''} ${selectedId === item.id ? 'selected' : ''}`}
            aria-current={selectedId === item.id ? 'true' : undefined}
            onClick={() => onSelect(item.id)}
          >
            <span className="col-main">
              <span className="row-title-line">
                {isTopSubView && item.top10_rank ? <span className="row-rank-serif tabular">#{item.top10_rank}</span> : null}
                <span className="row-name-text">{shortName}</span>
                {cleanTag ? <span className="row-detail-pill">{cleanTag}</span> : null}
              </span>
              <span className="row-sub-line">
                {item.field_review ? <>
                  {hasPersonalAccount(item.field_review) && <strong className="field-mark">真人反馈 · </strong>}
                  {item.field_review.pitch}
                </> : isCampaignEnded(item) ? item.opportunity_type : isAgentView ? `${paradigmText} · ${liquidityText}` : (
                  <>
                    {item.facet_type}
                    {item.income_model && item.income_model !== '未说明' && ` · ${item.income_model}`}
                  </>
                )}
              </span>
            </span>

            {!isTopSubView ? (
              isAgentView ? (
                <span className="col-status-cell">
                  <span className={`stage-tag stage-${stageKey}`}>{stageShort}</span>
                </span>
              ) : (
                <span className="human-status col-status-cell">
                  <span className={`status-inline status-${['rolling', 'open'].includes(item.status) && !hasOpenEntry(item) ? 'unclear' : item.status}`}>
                    <span className="status-dot" aria-hidden="true" />
                    {entryLabel(item)}
                  </span>
                  <span className="mobile-access">{item.recommendation === 'avoid' ? '' : cnPayOk ? '国内可参与' : cnPayNo ? '国内不可参与' : '有附加条件'}</span>
                </span>
              )
            ) : null}

            <span className={`col-payout ${cnPayOk ? 'payout-ok' : cnPayNo ? 'payout-no' : ''}`}>
              {cnPayOk ? <Check size={14} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" /> : null}
              <span>{payoutText}</span>
            </span>

            {!isTopSubView ? (
              <>
                <span className="col-grade grade-text tabular" title={`L${item.evidence_level} · ${evidenceLabels[item.evidence_level]}`}>
                  {item.evidence_level >= 2 ? '已核规则' : item.evidence_level === 1 ? '已核网址' : '待核实'}
                </span>

                <span className="col-date tabular">
                  <span className={`fresh-text fresh-${item.freshness}`}>{item.freshness_label}</span>
                  <span>{item.last_checked}</span>
                </span>
              </>
            ) : (
              <span className="col-grade grade-text grade-A tabular">精选 #{item.top10_rank}</span>
            )}

            <span className="col-caret" aria-hidden="true">
              <ChevronRight size={18} strokeWidth={1.5} absoluteStrokeWidth />
            </span>
          </button>
        );
      })}
    </div>
  );
});

// Let a narrow badge wrap between phrases without abbreviating the reviewer's wording.
function OpportunityDossier({
  item,
  saved,
  compact = false,
  onFavorite,
  onSourceClick,
}: {
  item: Opportunity;
  saved: boolean;
  compact?: boolean;
  onFavorite: () => void;
  onSourceClick: (sourceType: string) => void;
}) {
  const { label: stageText, cssStage } = getStageDisplay(item);
  const reasonText = stageExplanation(item);
  const pitfall = isTruePitfall(item) || (!item.is_agent_radar && item.recommendation === 'avoid');
  const ended = isCampaignEnded(item);
  const unreachable = isUnreachableSite(item);

  const { shortName, detailTag } = splitOpportunityName(item.name);
  const cleanDetailTag = item.is_agent_radar ? plainDetailTag(item.id, detailTag) : detailTag;
  const model = operatingModel(item);
  const plainPayout = item.payout_rail_cn
    ? (payoutDisplayLabels[item.payout_rail_cn] ?? item.payout_rail_cn)
    : '收款方式待核实';
  const plainEvidenceTag =
    item.evidence_level >= 2 ? '已核规则' : item.evidence_level === 1 ? '已核网址' : '待核实';
  const aiSummary = joinDistinctAiFields(item.ai_policy, item.automation_api);

  return (
    <article className="dossier-sheet" style={compact ? { padding: 0 } : undefined}>
      {pitfall && !compact ? <div className="dossier-pitfall-rule" aria-hidden="true" /> : null}

      {!compact ? (
        <>
          <h2 className="dossier-heading" title={item.id}>
            {pitfall && item.lifecycle_stage === 'S5' ? `避坑：${shortName}` : shortName}
          </h2>
          {cleanDetailTag ? <p className="dossier-detail-tag">{cleanDetailTag}</p> : null}
        </>
      ) : cleanDetailTag ? (
        <p className="dossier-detail-tag compact">{cleanDetailTag}</p>
      ) : null}

      <div className="dossier-submeta">
        {stageText && <span className={`stage-tag stage-${cssStage}`}>{stageText}</span>}
        {!ended && <span className={`status-inline status-${['rolling', 'open'].includes(item.status) && !hasOpenEntry(item) ? 'unclear' : item.status}`}>
          <span className="status-dot" aria-hidden="true" />
          {entryLabel(item)}
        </span>}
        <span className="dossier-checks tabular">
          <span>{categoryDisplayLabels[item.category]}</span>
          <span className="grade-text" title={`L${item.evidence_level} · ${evidenceLabels[item.evidence_level]}`}>{plainEvidenceTag}</span>
          <span className="dossier-date-text">核对 {item.last_checked}</span>
        </span>
      </div>

      <div className="dossier-actions">
        {pitfall || ended || unreachable || accessNote(item) ? (
          <>
            <a
              className="cta-primary btn-press"
              href={`/opportunities/${encodeURIComponent(item.id)}`}
              onClick={() =>
                trackMonitoringEvent('opportunity_open', {
                  opportunity_id: item.id,
                  category: item.category,
                  evidence_layer: item.is_agent_radar ? 'agent' : 'human',
                  entry: 'public_detail_link',
                })
              }
            >
              看详细档案
              <span className="icon-box" aria-hidden="true">
                <ArrowRight size={18} strokeWidth={1.5} absoluteStrokeWidth />
              </span>
            </a>
            {!unreachable ? (
              <a
                className="cta-secondary btn-press"
                href={item.url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                onClick={() => onSourceClick('primary')}
              >
                官网核对
                <span className="icon-box" aria-hidden="true">
                  <ArrowUpRight size={16} strokeWidth={1.5} absoluteStrokeWidth />
                </span>
              </a>
            ) : null}
          </>
        ) : (
          <>
            <a
              className="cta-primary btn-press"
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onSourceClick('primary')}
            >
              查看官方原页
              <span className="icon-box" aria-hidden="true">
                <ArrowUpRight size={18} strokeWidth={1.5} absoluteStrokeWidth />
              </span>
            </a>
            <a
              className="cta-secondary btn-press"
              href={`/opportunities/${encodeURIComponent(item.id)}`}
              onClick={() =>
                trackMonitoringEvent('opportunity_open', {
                  opportunity_id: item.id,
                  category: item.category,
                  evidence_layer: item.is_agent_radar ? 'agent' : 'human',
                  entry: 'public_detail_link',
                })
              }
            >
              <span className="icon-box" aria-hidden="true">
                <FileCheck2 size={18} strokeWidth={1.5} absoluteStrokeWidth />
              </span>
              完整攻略与详情
            </a>
          </>
        )}
        <button
          type="button"
          className={`icon-toggle-btn btn-press ${saved ? 'saved' : ''}`}
          aria-pressed={saved}
          aria-label={saved ? '取消收藏' : '加入收藏'}
          title={saved ? '取消收藏' : '加入收藏'}
          onClick={(event) => {
            if (saved) dissolve(event.currentTarget);
            onFavorite();
          }}
        >
          <Bookmark size={18} strokeWidth={1.5} absoluteStrokeWidth fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />
        </button>
      </div>

      <div key={item.id} className="dossier-facts dossier-enter">
        {accessNote(item) && <p className="entry-notice" role="note">{accessNote(item)}</p>}
        <div className="dossier-fact-item">
          <div className="dossier-fact-label">
            <span className="icon-box" aria-hidden="true"><User size={18} strokeWidth={1.5} absoluteStrokeWidth /></span>
            <span>{item.money_direction === 'spend' ? '用途与付费方' : item.is_agent_radar && !pitfall && !ended ? '能做什么、怎么收钱' : '概况与参与条件'}</span>
          </div>
          <SourceExcerpt value={item.current_supply} />
          <p className="dossier-fact-note"><MeasureText value={displayText(item.china_eligibility)} /></p>
          {item.lifecycle_stage === 'S2' && item.identity_requirements !== item.china_eligibility && item.identity_requirements && item.identity_requirements !== 'not_found' && (
            <p className="dossier-fact-note"><MeasureText value={displayText(item.identity_requirements)} /></p>
          )}
          {item.is_agent_radar && !pitfall && !ended ? (
            <p className="dossier-fact-note">
              {displayText(plainPayout)}
              {model && <> · {model}</>}
            </p>
          ) : null}
        </div>

        <div className="dossier-fact-item">
          <div className="dossier-fact-label">
            <span className="icon-box" aria-hidden="true"><Coins size={18} strokeWidth={1.5} absoluteStrokeWidth /></span>
            <span>{item.money_direction === 'spend' ? '预算与支付责任' : '费用与提现规则'}</span>
          </div>
          <p className="dossier-fact-body"><MeasureText value={displayText(item.fees_payout)} /></p>
        </div>

        {item.field_review && <FieldNotes id={item.id} review={item.field_review} compact />}

        <div className="dossier-fact-item">
          <div className="dossier-fact-label">
            <span className="icon-box" aria-hidden="true"><ShieldAlert size={18} strokeWidth={1.5} absoluteStrokeWidth /></span>
            <span>{pitfall ? '踩坑提醒' : '注意事项'}</span>
          </div>
          <div className={pitfall ? 'dossier-risk-callout' : 'dossier-tip-callout'}>
            <p className="dossier-fact-body"><MeasureText value={displayText(item.notes)} /></p>
          </div>
          {reasonText ? <p className="dossier-fact-note">依据：{reasonText}</p> : null}
          {aiSummary !== '公开页面未找到明确说明。' ? (
            <p className="dossier-fact-note">AI 与接口：{aiSummary}</p>
          ) : null}
        </div>

        <div className="dossier-fact-item">
          <details className="dossier-audit-details">
            <summary>
              <span className="icon-box" aria-hidden="true"><ShieldCheck size={16} strokeWidth={1.5} absoluteStrokeWidth /></span>
              <span>核验明细与参考链接 ({item.evidence_urls.length})</span>
              <ChevronDown size={15} strokeWidth={1.5} absoluteStrokeWidth className="dossier-audit-chevron" aria-hidden="true" />
            </summary>
            <div className="dossier-audit-body tabular">
              <p className="dossier-fact-note" style={{ marginTop: 0 }}>
                核验深度：<strong>L{item.evidence_level} · {evidenceLabels[item.evidence_level]}</strong>
                {' · '}网址检查 {item.access_checked_at ?? '无记录'}
                {' · '}规则核对 {item.policy_checked_at ?? '待确认'}
                {item.access_result && item.access_result !== 'verified_online' ? '（网址状态需复核）' : ''}
              </p>
              <p className="dossier-fact-note" style={{ marginBottom: 10 }}>
                <a href="/cases#levels" className="archive-score-levels-link" style={{ marginTop: 0 }}>了解 L0–L5 分级与实证案例</a>
              </p>
              <div className="evidence-links-col">
                {item.evidence_urls.map((url, idx) => (
                  <a
                    key={`${url}-${idx}`}
                    href={url}
                    target="_blank"
                    rel={pitfall ? 'noopener noreferrer nofollow' : 'noopener noreferrer'}
                    className="evidence-link-item btn-press"
                    onClick={() => onSourceClick('evidence')}
                  >
                    <span>{idx === 0 ? `官网首页 · ${domainOf(url)}` : domainOf(url)}</span>
                    <ArrowUpRight size={16} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
                  </a>
                ))}
              </div>
            </div>
          </details>
        </div>
      </div>
    </article>
  );
}

function LoadingSkeleton() {
  return (
    <div className="skeleton-list" role="status" aria-label="正在加载数据">
      {Array.from({ length: 6 }).map((_, idx) => (
        <div className="skeleton-row" key={idx}>
          <div className="skeleton-bar" />
          <div className="skeleton-bar short" />
        </div>
      ))}
    </div>
  );
}

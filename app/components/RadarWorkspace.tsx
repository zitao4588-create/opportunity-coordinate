'use client';

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  Check,
  ChevronDown,
  ChevronRight,
  Coins,
  Compass,
  Crosshair,
  FileCheck2,
  Flag,
  HelpCircle,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  User,
  X,
} from 'lucide-react';
import { getQueryLengthBucket, trackMonitoringEvent } from '../../lib/monitoring.mjs';
import { getToolsForOpportunity, resolveOutboundTarget } from '../../lib/outbound-tools.mjs';
import { getQuickstartGuide } from '../../lib/quickstart-guides.mjs';
import {
  AnimatedNumber,
  EditorialDialog,
  SlidingTabList,
} from './MotionPrimitives';
import {
  type Category,
  type Manifest,
  type Observation,
  type Opportunity,
  type SortMode,
  type ViewMode,
  categoryDisplayLabels,
  categorySlugs,
  getStageDisplay,
  isCampaignEnded,
  isCnIndividualPayoutSupported,
  evidenceLabels,
  isTruePitfall,
  isUnreachableSite,
  lifecycleReasonLabels,
  liquidityDisplayLabels,
  paradigmDisplayLabels,
  payoutDisplayLabels,
  plainDetailTag,
  splitOpportunityName,
  statusLabels,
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
  observationSearchParts,
  sortOpportunities,
  sortObservations,
} from '../../lib/radar-state';

type CrossTabJump = {
  key: string;
  label: string;
  count: number;
  apply: () => void;
};

export default function RadarWorkspace({
  initialManifest,
  initialTop10,
  initialAgentItems,
}: {
  initialManifest?: Manifest;
  initialTop10?: Opportunity[];
  initialAgentItems?: Opportunity[];
} = {}) {
  const hasInitialAgent = Boolean(initialManifest && initialTop10 && initialAgentItems);
  const [manifest, setManifest] = useState<Manifest | null>(initialManifest ?? null);
  const [manifestError, setManifestError] = useState('');
  const [view, setView] = useState<ViewMode>('agent');
  const [agentSubView, setAgentSubView] = useState<AgentSubView>('top');
  const [agentRegion, setAgentRegion] = useState<AgentRegionFilter>('all');
  const [humanCategory, setHumanCategory] = useState<Category>('真人国外');
  const [watchCategory, setWatchCategory] = useState<Category>('真人国外');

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
  const [obsStatusFilter, setObsStatusFilter] = useState('');

  const [sliceLoading, setSliceLoading] = useState(!hasInitialAgent);
  const [sliceError, setSliceError] = useState('');
  const [retryNonce, setRetryNonce] = useState(0);
  const [agentItems, setAgentItems] = useState<Opportunity[]>(initialAgentItems ?? []);
  const [top10Items, setTop10Items] = useState<Opportunity[]>(initialTop10 ?? []);
  const [humanItems, setHumanItems] = useState<Opportunity[]>([]);
  const [watchItems, setWatchItems] = useState<Observation[]>([]);
  const [globalCatalog, setGlobalCatalog] = useState<{
    agent: Opportunity[];
    top10: Opportunity[];
    humanCn: Opportunity[];
    humanGlobal: Opportunity[];
    watchCn: Observation[];
    watchGlobal: Observation[];
  } | null>(null);

  const [guideOpen, setGuideOpen] = useState(false);
  const [filterDialogOpen, setFilterDialogOpen] = useState(false);
  const [mobileDossierOpen, setMobileDossierOpen] = useState(false);
  const [urlHydrated, setUrlHydrated] = useState(false);

  const jsonCache = useRef<Map<string, unknown>>(new Map());
  const inFlightCache = useRef<Map<string, Promise<unknown>>>(new Map());
  const seededInitialAgentRef = useRef(hasInitialAgent);
  const dossierColumnRef = useRef<HTMLElement | null>(null);
  const listTopRef = useRef<HTMLElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const sheetHistoryPushedRef = useRef(false);
  const deepLinkTargetRef = useRef('');

  const applySnapshot = useCallback((snap: UrlSnapshot) => {
    deepLinkTargetRef.current = snap.selectedId;
    setView(snap.view);
    setAgentSubView(snap.agentSubView);
    setAgentRegion(snap.agentRegion);
    setHumanCategory(snap.humanCategory);
    setWatchCategory(snap.watchCategory);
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
    setObsStatusFilter(snap.obsStatusFilter);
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
      const data = (await response.json()) as T;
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
      applySnapshot(readStateFromSearch(window.location.search));
      setUrlHydrated(true);
    });

    const handleStorage = (event: StorageEvent) => {
      if (event.key === FAVORITES_KEY) loadFavorites();
    };

    const handlePopState = (event: PopStateEvent) => {
      const sheetTag = (event.state as { sheet?: string } | null)?.sheet;
      if (sheetHistoryPushedRef.current && !sheetTag) {
        sheetHistoryPushedRef.current = false;
        setMobileDossierOpen(false);
        setFilterDialogOpen(false);
        setGuideOpen(false);
      }
      applySnapshot(readStateFromSearch(window.location.search));
    };

    const handleKeyDown = (event: KeyboardEvent) => {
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
  }, [applySnapshot]);

  // 150ms debounced live search sync
  useEffect(() => {
    const trimmed = searchInput;
    if (trimmed === searchQuery) return;
    const timer = window.setTimeout(() => {
      setSearchQuery(trimmed);
      setPage(1);
      setSelectedId('');
      if (trimmed.trim()) {
        trackMonitoringEvent('search_used', {
          view,
          query_length_bucket: getQueryLengthBucket(trimmed),
        });
      }
    }, 150);
    return () => window.clearTimeout(timer);
  }, [searchInput, searchQuery, view]);

  // Step A: Load manifest independently (skip when seeded from SSR on initial load)
  useEffect(() => {
    if (retryNonce === 0 && initialManifest && seededInitialAgentRef.current) {
      seededInitialAgentRef.current = false;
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

  // Step B: Load active slice only after URL hydration & manifest are ready
  useEffect(() => {
    if (!urlHydrated || !manifest) return;
    let cancelled = false;
    const activeManifest = manifest;

    async function loadSlice() {
      const versionQuery = `v=${encodeURIComponent(activeManifest.data_version)}`;
      if (view === 'agent') {
        const radarKey = `agent-radar:${activeManifest.data_version}`;
        const top10Key = `top10:${activeManifest.data_version}`;
        if (
          retryNonce === 0
          && (jsonCache.current.has(radarKey) || (initialManifest && initialAgentItems))
          && (jsonCache.current.has(top10Key) || (initialManifest && initialTop10))
        ) {
          if (!jsonCache.current.has(radarKey) && initialAgentItems) {
            jsonCache.current.set(radarKey, initialAgentItems);
          }
          if (!jsonCache.current.has(top10Key) && initialTop10) {
            jsonCache.current.set(top10Key, initialTop10);
          }
          setSliceLoading(false);
          setSliceError('');
          return;
        }
      }

      setSliceLoading(true);
      setSliceError('');
      try {
        if (view === 'agent') {
          const [radar, top10] = await Promise.all([
            fetchJson<Opportunity[]>(`/data/agent-radar.json?${versionQuery}`, `agent-radar:${activeManifest.data_version}`),
            fetchJson<Opportunity[]>(`/data/top10.json?${versionQuery}`, `top10:${activeManifest.data_version}`),
          ]);
          if (cancelled) return;
          setAgentItems(radar);
          setTop10Items(top10);
        } else if (view === 'human') {
          const slug = categorySlugs[humanCategory];
          const rows = await fetchJson<Opportunity[]>(
            `/data/library/${slug}.json?${versionQuery}`,
            `library:${slug}:${activeManifest.data_version}`,
          );
          if (cancelled) return;
          setHumanItems(rows);
        } else {
          const slug = categorySlugs[watchCategory];
          const rows = await fetchJson<Observation[]>(
            `/data/watchlist/${slug}.json?${versionQuery}`,
            `watchlist:${slug}:${activeManifest.data_version}`,
          );
          if (cancelled) return;
          setWatchItems(rows);
        }
      } catch (error) {
        if (!cancelled) setSliceError(error instanceof Error ? error.message : String(error));
      } finally {
        if (!cancelled) setSliceLoading(false);
      }
    }

    loadSlice();
    return () => {
      cancelled = true;
    };
  }, [urlHydrated, manifest, view, humanCategory, watchCategory, retryNonce, fetchJson, initialManifest, initialAgentItems, initialTop10]);

  // Lazy-preload full catalog when user types a search query so cross-tab match counts stay exact
  useEffect(() => {
    if (!manifest || !searchQuery.trim() || globalCatalog) return;
    let cancelled = false;
    const activeManifest = manifest;
    const versionQuery = `v=${encodeURIComponent(activeManifest.data_version)}`;
    Promise.all([
      fetchJson<Opportunity[]>(`/data/agent-radar.json?${versionQuery}`, `agent-radar:${activeManifest.data_version}`),
      fetchJson<Opportunity[]>(`/data/top10.json?${versionQuery}`, `top10:${activeManifest.data_version}`),
      fetchJson<Opportunity[]>(`/data/library/human-cn.json?${versionQuery}`, `library:human-cn:${activeManifest.data_version}`),
      fetchJson<Opportunity[]>(`/data/library/human-global.json?${versionQuery}`, `library:human-global:${activeManifest.data_version}`),
      fetchJson<Observation[]>(`/data/watchlist/human-cn.json?${versionQuery}`, `watchlist:human-cn:${activeManifest.data_version}`),
      fetchJson<Observation[]>(`/data/watchlist/human-global.json?${versionQuery}`, `watchlist:human-global:${activeManifest.data_version}`),
    ])
      .then(([agent, top10, humanCn, humanGlobal, watchCn, watchGlobal]) => {
        if (!cancelled) {
          setGlobalCatalog({ agent, top10, humanCn, humanGlobal, watchCn, watchGlobal });
        }
      })
      .catch(() => {
        // Silently degrade if background preload fails.
      });
    return () => {
      cancelled = true;
    };
  }, [manifest, searchQuery, globalCatalog, fetchJson]);

  const pageSize = manifest?.page_size ?? 30;

  const filteredAgent = useMemo(() => {
    const base =
      agentSubView === 'top'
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
      if (onlyCnPay && !isCnIndividualPayoutSupported(item.payout_rail_cn)) return false;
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
      if (onlyChinaHuman && (item.china_access !== '可参与' || !['open','rolling'].includes(item.status))) return false;
      if (onlyOpenHuman && item.status !== 'open' && item.status !== 'rolling') return false;
      if (onlyNoFeeHuman && item.fee_model !== '无前置费用') return false;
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

  const filteredObservations = useMemo(() => {
    const filtered = watchItems.filter((item) => {
      if (obsStatusFilter && item.status_label !== obsStatusFilter) return false;
      if (freshnessFilter && item.freshness !== freshnessFilter) return false;
      return matchesSearch(observationSearchParts(item), searchQuery);
    });
    return sortObservations(filtered, sortMode);
  }, [watchItems, obsStatusFilter, freshnessFilter, searchQuery, sortMode]);

  const loading = !manifest || sliceLoading;
  const loadError = manifestError || sliceError;
  const activeOpportunities = view === 'agent' ? filteredAgent : filteredHuman;
  const activeCount = view === 'watchlist' ? filteredObservations.length : activeOpportunities.length;
  const pageCount = Math.max(1, Math.ceil(activeCount / pageSize));
  const safePage = loading ? page : Math.min(page, pageCount);
  const pageStart = (safePage - 1) * pageSize;

  // Auto-paginate & scroll when deep-linked (?selected=ID) lives on another page
  useEffect(() => {
    if (loading || !selectedId || deepLinkTargetRef.current !== selectedId) return;
    const listIds =
      view === 'watchlist'
        ? filteredObservations.map((x) => x.id)
        : activeOpportunities.map((x) => x.id);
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
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [loading, selectedId, view, filteredObservations, activeOpportunities, pageSize, safePage]);

  const pageOpportunities = useMemo(
    () => activeOpportunities.slice(pageStart, pageStart + pageSize),
    [activeOpportunities, pageStart, pageSize],
  );
  const pageObservations = useMemo(
    () => filteredObservations.slice(pageStart, pageStart + pageSize),
    [filteredObservations, pageStart, pageSize],
  );

  const selectedOpportunity = useMemo(() => {
    if (view === 'watchlist') return null;
    return activeOpportunities.find((item) => item.id === selectedId) ?? pageOpportunities[0] ?? activeOpportunities[0] ?? null;
  }, [view, activeOpportunities, pageOpportunities, selectedId]);

  const selectedObservation = useMemo(() => {
    if (view !== 'watchlist') return null;
    return filteredObservations.find((item) => item.id === selectedId) ?? pageObservations[0] ?? filteredObservations[0] ?? null;
  }, [view, filteredObservations, pageObservations, selectedId]);

  const activeSelectionId = view === 'watchlist' ? selectedObservation?.id : selectedOpportunity?.id;
  useEffect(() => {
    if (dossierColumnRef.current) {
      dossierColumnRef.current.scrollTop = 0;
    }
  }, [activeSelectionId]);

  // Cross-tab jump suggestions when search hits 0 in current tab/subview
  const crossTabJumps = useMemo<CrossTabJump[]>(() => {
    const q = searchQuery.trim();
    if (!q || !globalCatalog || activeCount > 0) return [];
    const jumps: CrossTabJump[] = [];

    const agentTopHits = globalCatalog.top10.filter((item) => matchesSearch(opportunitySearchParts(item), q)).length;
    if (!(view === 'agent' && agentSubView === 'top') && agentTopHits > 0) {
      jumps.push({
        key: 'agent-top',
        label: 'AI 自动赚钱 · 规则精选',
        count: agentTopHits,
        apply: () => {
          setView('agent');
          setAgentSubView('top');
          setPage(1);
          setSelectedId('');
        },
      });
    }

    const agentWatchHits = globalCatalog.agent.filter(
      (item) =>
        item.money_direction !== 'spend' &&
        item.lifecycle_stage !== 'S1' &&
        item.lifecycle_stage !== 'S5' &&
        matchesSearch(opportunitySearchParts(item), q),
    ).length;
    if (!(view === 'agent' && agentSubView === 'watch') && agentWatchHits > 0) {
      jumps.push({
        key: 'agent-watch',
        label: 'AI 自动赚钱 · 有门槛/观望',
        count: agentWatchHits,
        apply: () => {
          setView('agent');
          setAgentSubView('watch');
          setPage(1);
          setSelectedId('');
        },
      });
    }

    const agentPitfallHits = globalCatalog.agent.filter(
      (item) => isTruePitfall(item) && matchesSearch(opportunitySearchParts(item), q),
    ).length;
    if (!(view === 'agent' && agentSubView === 'pitfall') && agentPitfallHits > 0) {
      jumps.push({
        key: 'agent-pitfall',
        label: 'AI 自动赚钱 · 避坑/停服',
        count: agentPitfallHits,
        apply: () => {
          setView('agent');
          setAgentSubView('pitfall');
          setPage(1);
          setSelectedId('');
        },
      });
    }

    const agentEndedHits = globalCatalog.agent.filter(
      (item) => isCampaignEnded(item) && matchesSearch(opportunitySearchParts(item), q),
    ).length;
    if (!(view === 'agent' && agentSubView === 'ended') && agentEndedHits > 0) {
      jumps.push({
        key: 'agent-ended',
        label: 'AI 自动赚钱 · 已结束存档',
        count: agentEndedHits,
        apply: () => {
          setView('agent');
          setAgentSubView('ended');
          setPage(1);
          setSelectedId('');
        },
      });
    }

    const humanCnHits = globalCatalog.humanCn.filter((item) => matchesSearch(opportunitySearchParts(item), q)).length;
    if (!(view === 'human' && humanCategory === '真人国内') && humanCnHits > 0) {
      jumps.push({
        key: 'human-cn',
        label: '真人远程接单 · 国内',
        count: humanCnHits,
        apply: () => {
          setView('human');
          setHumanCategory('真人国内');
          setPage(1);
          setSelectedId('');
        },
      });
    }

    const humanGlobalHits = globalCatalog.humanGlobal.filter((item) => matchesSearch(opportunitySearchParts(item), q)).length;
    if (!(view === 'human' && humanCategory === '真人国外') && humanGlobalHits > 0) {
      jumps.push({
        key: 'human-global',
        label: '真人远程接单 · 海外',
        count: humanGlobalHits,
        apply: () => {
          setView('human');
          setHumanCategory('真人国外');
          setPage(1);
          setSelectedId('');
        },
      });
    }

    const watchHits =
      globalCatalog.watchCn.filter((item) => matchesSearch(observationSearchParts(item), q)).length +
      globalCatalog.watchGlobal.filter((item) => matchesSearch(observationSearchParts(item), q)).length;
    if (view !== 'watchlist' && watchHits > 0) {
      jumps.push({
        key: 'watchlist',
        label: '待核实线索',
        count: watchHits,
        apply: () => {
          setView('watchlist');
          setPage(1);
          setSelectedId('');
        },
      });
    }

    return jumps;
  }, [searchQuery, globalCatalog, activeCount, view, agentSubView, humanCategory]);

  // Sync clean URL parameters after data finishes loading
  useEffect(() => {
    if (!urlHydrated || loading) return;
    const nextSearch = buildSearchFromState({
      view,
      agentSubView,
      agentRegion,
      humanCategory,
      watchCategory,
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
      obsStatusFilter,
    });
    const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
    if (`${window.location.pathname}${window.location.search}${window.location.hash}` !== nextUrl) {
      window.history.replaceState(window.history.state, '', nextUrl);
    }
  }, [
    urlHydrated,
    loading,
    view,
    agentSubView,
    agentRegion,
    humanCategory,
    watchCategory,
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
    obsStatusFilter,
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
    setObsStatusFilter('');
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
      watchCategory,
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
      obsStatusFilter,
      ...overrides,
    };
  }

  function isTargetCached(targetView: ViewMode, targetHuman = humanCategory, targetWatch = watchCategory) {
    if (!manifest) return false;
    if (targetView === 'agent') {
      return (
        jsonCache.current.has(`agent-radar:${manifest.data_version}`)
        && jsonCache.current.has(`top10:${manifest.data_version}`)
      );
    }
    const slug = categorySlugs[targetView === 'human' ? targetHuman : targetWatch];
    const prefix = targetView === 'human' ? 'library' : 'watchlist';
    return jsonCache.current.has(`${prefix}:${slug}:${manifest.data_version}`);
  }

  function switchView(nextView: ViewMode) {
    if (nextView === view) return;
    const nextSort = nextView === 'watchlist' && sortMode === 'confidence' ? 'default' : sortMode;
    pushViewHistory(
      currentSnapshot({
        view: nextView,
        sortMode: nextSort,
        onlyFavorites: false,
        freshnessFilter: '',
        onlyEvidenceA: false,
      }),
    );
    setSliceLoading(!isTargetCached(nextView));
    setView(nextView);
    setFreshnessFilter('');
    setOnlyEvidenceA(false);
    setOnlyFavorites(false);
    setSortMode(nextSort);
    setMobileDossierOpen(false);
    resetPosition();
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
    setSliceLoading(!isTargetCached('human', cat));
    setHumanCategory(cat);
    resetPosition();
  }

  function switchWatchCategory(cat: Category) {
    if (cat === watchCategory) return;
    pushViewHistory(currentSnapshot({ watchCategory: cat }));
    setSliceLoading(!isTargetCached('watchlist', humanCategory, cat));
    setWatchCategory(cat);
    resetPosition();
  }

  function handleSearchSubmit(event: FormEvent) {
    event.preventDefault();
    setSearchQuery(searchInput);
    resetPosition();
  }

  function openSheetWithHistory(sheet: 'dossier' | 'filter' | 'guide') {
    if (typeof window !== 'undefined' && !sheetHistoryPushedRef.current) {
      window.history.pushState({ sheet }, '', window.location.href);
      sheetHistoryPushedRef.current = true;
    }
    if (sheet === 'dossier') setMobileDossierOpen(true);
    else if (sheet === 'filter') setFilterDialogOpen(true);
    else setGuideOpen(true);
  }

  function requestSheetClose(sheet: 'dossier' | 'filter' | 'guide') {
    if (typeof window !== 'undefined' && sheetHistoryPushedRef.current) {
      window.history.back();
      return;
    }
    if (sheet === 'dossier') setMobileDossierOpen(false);
    else if (sheet === 'filter') setFilterDialogOpen(false);
    else setGuideOpen(false);
  }

  function toggleFavorite(id: string) {
    trackMonitoringEvent('save_toggle', { opportunity_id: id, state: favorites.has(id) ? 'removed' : 'added', entry: 'radar' });
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        window.localStorage.setItem(FAVORITES_KEY, JSON.stringify([...next]));
      } catch {
        // Ignore storage restrictions.
      }
      return next;
    });
  }

  function selectRecord(id: string) {
    setSelectedId(id);
    if (typeof window !== 'undefined' && window.innerWidth < 1120) {
      openSheetWithHistory('dossier');
    }
    trackMonitoringEvent('opportunity_open', {
      opportunity_id: id,
      category: view === 'agent' ? 'Agent' : view === 'human' ? humanCategory : watchCategory,
      evidence_layer: view,
      entry: 'table_row',
    });
  }

  function goToPage(nextPage: number) {
    setPage(nextPage);
    listTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
        : Number(Boolean(obsStatusFilter))) +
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
  const endedAgentCount = manifest ? (manifest.totals.lifecycle.ended ?? 0) : '--';
  const latestCheckedDate = manifest?.latest_checked ?? manifest?.reference_date ?? '--';

  const currentHeading =
    view === 'agent'
      ? agentSubView === 'top'
        ? 'AI 自动赚钱 · 规则精选'
        : agentSubView === 'watch'
          ? 'AI 自动赚钱 · 有门槛 / 观望'
          : agentSubView === 'ended'
            ? 'AI 自动赚钱 · 已结束存档'
            : 'AI 自动赚钱 · 避坑 / 停服'
      : view === 'human'
        ? `真人远程接单 · ${shortRegionLabel(humanCategory)}`
        : `待核实线索 · ${shortRegionLabel(watchCategory)}`;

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
            ...(view !== 'watchlist' ? [{ value: 'confidence', label: '核实程度' }] : []),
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
                已核规则 (L2+)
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
                国内可直接参与
              </button>
              <button
                type="button"
                className="filter-chip btn-press"
                aria-pressed={onlyOpenHuman}
                onClick={() => { trackMonitoringEvent('filter_apply', { filter: 'OnlyOpenHuman', value: !onlyOpenHuman }); setOnlyOpenHuman((v) => !v); resetPosition(); }}
              >
                当前开放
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
                已核规则 (L2+)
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
      ) : (
        <div className="sheet-select-grid">
          <SelectControl
            label="暂缓原因"
            value={obsStatusFilter}
            onChange={(v) => { trackMonitoringEvent('filter_apply', { filter: 'ObsStatusFilter', value: v }); setObsStatusFilter(v); resetPosition(); }}
            options={[
              { value: '', label: '全部' },
              ...(manifest?.facet_options.observation_status ?? []).map((o) => ({ value: o, label: o })),
            ]}
          />
        </div>
      )}

      <div className="sheet-select-grid">
        <SelectControl
          label="更新时间"
          value={freshnessFilter}
          onChange={(v) => { trackMonitoringEvent('filter_apply', { filter: 'FreshnessFilter', value: v }); setFreshnessFilter(v); resetPosition(); }}
          options={[
            { value: '', label: '全部' },
            { value: 'fresh', label: '近期已复查 (<=30天)' },
            { value: 'due', label: '建议复查 (31-90天)' },
            { value: 'stale', label: '较早记录 (>90天)' },
          ]}
        />
      </div>

      {inSheet ? (
        <div style={{ display: 'flex', gap: 12, paddingTop: 8 }}>
          <button type="button" className="cta-secondary btn-press" style={{ flex: 1 }} onClick={clearFilters}>
            重置全部
          </button>
          <button type="button" className="cta-primary btn-press" style={{ flex: 1 }} onClick={() => requestSheetClose('filter')}>
            查看 {activeCount} 条结果
          </button>
        </div>
      ) : null}
    </>
  );

  return (
    <main className="app-shell">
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
            <button
              type="button"
              className="tab-btn btn-press"
              aria-pressed={view === 'agent'}
              onClick={() => switchView('agent')}
            >
              AI 自动赚钱
              <span className="tab-count tabular">{manifest?.totals.agent_radar ?? '--'}</span>
            </button>
            <button
              type="button"
              className="tab-btn btn-press"
              aria-pressed={view === 'human'}
              onClick={() => switchView('human')}
            >
              真人远程接单
              <span className="tab-count tabular">{manifest?.totals.human ?? '--'}</span>
            </button>
            <span className="primary-tabs-divider" aria-hidden="true" />
            <button
              type="button"
              className="tab-btn tab-btn-muted btn-press"
              aria-pressed={view === 'watchlist'}
              onClick={() => switchView('watchlist')}
            >
              待核实
              <span className="tab-count tabular">{manifest?.totals.watchlist ?? '--'}</span>
            </button>
          </SlidingTabList>

          <form className="masthead-search" onSubmit={handleSearchSubmit} role="search">
            <span className="icon-box" aria-hidden="true">
              <Search size={18} strokeWidth={1.5} absoluteStrokeWidth />
            </span>
            <input
              ref={searchInputRef}
              type="search"
              value={searchInput}
              onChange={(event) => {
                setSearchInput(event.target.value);
                if (!event.target.value) setSearchQuery('');
              }}
              placeholder="搜全库平台 / 关键词"
              aria-label="搜全库平台或关键词"
            />
            {searchInput ? (
              <button
                type="button"
                className="search-clear-btn btn-press is-visible"
                aria-label="清空搜索"
                onClick={() => {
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
              className={`masthead-btn btn-press ${onlyFavorites && view !== 'watchlist' ? 'active' : ''}`}
              disabled={view === 'watchlist'}
              aria-pressed={view !== 'watchlist' && onlyFavorites}
              aria-label="我的收藏"
              title={view === 'watchlist' ? '待核实线索暂不计入收藏' : '切换仅看收藏'}
              onClick={() => {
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
              onClick={() => setGuideOpen(true)}
            >
              <span className="icon-box" aria-hidden="true">
                <HelpCircle size={18} strokeWidth={1.5} absoluteStrokeWidth />
              </span>
              <span className="btn-label">指南</span>
            </button>
          </div>
        </div>
      </header>

      {/* Bar 2: Compact 48px Subview & Unified Filter Bar */}
      <section className="ledger-subbar" aria-label="视图与筛选">
        <h1 className="sr-only">{currentHeading}</h1>
        <div className="ledger-subbar-inner">
          {view === 'agent' ? (
            <SlidingTabList
              ariaLabel="AI 自动赚钱分类"
              activeKey={agentSubView}
              className="subview-tabs"
            >
              <button
                type="button"
                role="tab"
                className="tab-btn btn-press"
                aria-selected={agentSubView === 'top'}
                onClick={() => switchAgentSubView('top')}
              >
                规则精选
                <span className="tab-count tabular">{manifest?.totals.top10 ?? '--'}</span>
              </button>
              <button
                type="button"
                role="tab"
                className="tab-btn btn-press"
                aria-selected={agentSubView === 'watch'}
                onClick={() => switchAgentSubView('watch')}
              >
                有门槛 / 观望
                <span className="tab-count tabular">{watchAgentCount}</span>
              </button>
              <button
                type="button"
                role="tab"
                className="tab-btn btn-press"
                aria-selected={agentSubView === 'pitfall'}
                onClick={() => switchAgentSubView('pitfall')}
              >
                避坑 / 停服
                <span className="tab-count tabular">{pitfallAgentCount}</span>
              </button>
              <button
                type="button"
                role="tab"
                className="tab-btn btn-press"
                aria-selected={agentSubView === 'ended'}
                onClick={() => switchAgentSubView('ended')}
              >
                已结束存档
                <span className="tab-count tabular">{endedAgentCount}</span>
              </button>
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
                  className="tab-btn btn-press"
                  aria-selected={humanCategory === cat}
                  onClick={() => switchHumanCategory(cat)}
                >
                  {shortRegionLabel(cat)}
                  <span className="tab-count tabular">{manifest?.counts.library[cat] ?? '--'}</span>
                </button>
              ))}
            </SlidingTabList>
          ) : (
            <SlidingTabList
              ariaLabel="待核实地区"
              activeKey={watchCategory}
              className="subview-tabs"
            >
              {ALL_CATEGORIES.filter((cat) => (manifest?.counts.watchlist[cat] ?? 1) > 0).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  className="tab-btn btn-press"
                  aria-selected={watchCategory === cat}
                  onClick={() => switchWatchCategory(cat)}
                >
                  {shortRegionLabel(cat)}
                  <span className="tab-count tabular">{manifest?.counts.watchlist[cat] ?? '--'}</span>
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

            <button
              type="button"
              className={`filter-chip btn-press ${activeFilterCount > 0 ? 'has-active' : ''}`}
              onClick={() => openSheetWithHistory('filter')}
            >
              <span className="icon-box" aria-hidden="true">
                <SlidersHorizontal size={16} strokeWidth={1.5} absoluteStrokeWidth />
              </span>
              筛选{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
            </button>

            <div className="subbar-sort-desktop">
              <SelectControl
                label="排序"
                value={sortMode}
                onChange={(val) => { setSortMode(val as SortMode); resetPosition(); }}
                options={[
                  { value: 'default', label: '默认' },
                  { value: 'latest', label: '资料日期' },
                  ...(view !== 'watchlist' ? [{ value: 'confidence', label: '核实程度' }] : []),
                  { value: 'name', label: '名称' },
                ]}
              />
            </div>

            {activeFilterCount > 0 ? (
              <button type="button" className="reset-link btn-press" onClick={clearFilters}>
                <RotateCcw size={14} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
                重置
              </button>
            ) : null}

            <span className="subbar-meta-summary tabular">
              {loading ? '读取中…' : `${activeCount} 条 · 资料更新 ${latestCheckedDate}`}
            </span>
          </div>
        </div>
      </section>

      {/* Main Master-Detail Split */}
      <div id="workspace" className="workspace-split">
        <section ref={listTopRef} className="ledger-column" aria-label="渠道与机会列表">
          {loading ? (
            <LoadingSkeleton />
          ) : loadError ? (
            <div className="state-panel" role="alert">
              <ShieldAlert size={28} strokeWidth={1.5} absoluteStrokeWidth color="var(--red)" aria-hidden="true" />
              <h2>数据读取失败</h2>
              <p>{loadError}</p>
              <button type="button" className="cta-primary btn-press" onClick={() => setRetryNonce((v) => v + 1)}>
                重新加载
              </button>
            </div>
          ) : activeCount === 0 ? (
            <div className="state-panel">
              <Search size={28} strokeWidth={1.5} absoluteStrokeWidth color="var(--tx-muted)" aria-hidden="true" />
              <h2>当前分类下没有匹配条目</h2>
              <p>
                {crossTabJumps.length > 0
                  ? `当前视图中未找到「${searchQuery.trim()}」，但全库其他分类共有匹配结果：`
                  : '当前筛选条件或搜索词没有命中记录，点下方按钮即可恢复列表。'}
              </p>
              {crossTabJumps.length > 0 ? (
                <div className="cross-tab-jumps">
                  {crossTabJumps.map((jump) => (
                    <button
                      key={jump.key}
                      type="button"
                      className="cta-secondary btn-press"
                      onClick={jump.apply}
                    >
                      去「{jump.label}」查看 <strong className="tabular">{jump.count}</strong> 条
                      <ArrowRight size={16} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
                    </button>
                  ))}
                </div>
              ) : null}
              <button type="button" className="cta-primary btn-press" onClick={clearFilters}>
                重置所有筛选
              </button>
            </div>
          ) : view === 'watchlist' ? (
            <ObservationList
              items={pageObservations}
              selectedId={selectedObservation?.id}
              onSelect={selectRecord}
            />
          ) : (
            <OpportunityList
              items={pageOpportunities}
              selectedId={selectedOpportunity?.id}
              isAgentView={view === 'agent'}
              isTopSubView={view === 'agent' && agentSubView === 'top'}
              latestChecked={latestCheckedDate}
              onSelect={selectRecord}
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
            说明：所有结论均基于公开官网与实测访问记录整理，证据等级仅代表公开核实深度，不构成收益保证；动手前请核对官网最新规则。
          </p>
        </section>

        {/* Sticky Right Inspector (Desktop >= 1120px) */}
        <aside ref={dossierColumnRef} className="dossier-column" aria-label="平台详情">
          {!loading && !loadError && view === 'watchlist' && selectedObservation ? (
            <ObservationDossier
              item={selectedObservation}
              onSourceClick={(sourceType) =>
                trackMonitoringEvent('source_click', {
                  opportunity_id: selectedObservation.id,
                  source_type: sourceType,
                  entry: 'observation_detail',
                })
              }
            />
          ) : !loading && !loadError && view !== 'watchlist' && selectedOpportunity ? (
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
          ) : (
            <div className="state-panel">
              <strong>点击左侧任一平台查看详情</strong>
              <p>点击即可查看怎么收钱、真实限制与官网链接。</p>
            </div>
          )}
        </aside>
      </div>

      {/* Native <dialog> — Guide Modal */}
      <EditorialDialog
        open={guideOpen}
        title="机会坐标 · 使用指南"
        onClose={() => setGuideOpen(false)}
      >
        <div className="guide-step-row">
          <span className="guide-num tabular">1</span>
          <div>
            <h3>先区分 AI 自动赚钱、真人远程接单与待核实</h3>
            <p className="tabular">
              「AI 自动赚钱 {manifest?.totals.agent_radar ?? '--'}」（规则精选 {manifest?.totals.top10 ?? '--'} · 有门槛/观望 {watchAgentCount} · 避坑 {pitfallAgentCount} · 已结束赛事 {endedAgentCount}）面向自动化工具变现，「真人远程接单 {manifest?.totals.human ?? '--'}」面向人工远程与外包，「待核实 {manifest?.totals.watchlist ?? '--'}」为暂存候选。
            </p>
          </div>
        </div>
        <div className="guide-step-row">
          <span className="guide-num tabular">2</span>
          <div>
            <h3>绕开停服、空壳、积分盘和花钱雇人的坑</h3>
            <p>已把停服关站、零成交空壳、只发内部积分不能变现、以及本质上是花钱请人干活的平台收进「避坑 / 停服」，并把正规结束的活动独立划入「已结束存档」。</p>
          </div>
        </div>
        <div className="guide-step-row">
          <span className="guide-num tabular">3</span>
          <div>
            <h3>全库搜索支持 ⌘K 与跨分类直达</h3>
            <p>顶栏搜索一次检索所有主分类，右侧和独立详情页均提供收款规则与官网原文链接。</p>
          </div>
        </div>
      </EditorialDialog>

      {/* Native <dialog> — Shared Unified Filter Sheet (Desktop + Mobile) */}
      <EditorialDialog
        open={filterDialogOpen}
        title="筛选与排序"
        sheet
        onRequestClose={() => requestSheetClose('filter')}
        onClose={() => {
          sheetHistoryPushedRef.current = false;
          setFilterDialogOpen(false);
        }}
      >
        <div className="sheet-filters-grid">{renderFilterFields(true)}</div>
      </EditorialDialog>

      {/* Native <dialog> — Mobile Dossier Sheet (< 1120px) */}
      <EditorialDialog
        open={mobileDossierOpen}
        title={
          view === 'watchlist'
            ? (selectedObservation ? splitOpportunityName(selectedObservation.name).shortName : '观察线索详情')
            : (selectedOpportunity ? splitOpportunityName(selectedOpportunity.name).shortName : '渠道核验档案')
        }
        sheet
        onRequestClose={() => requestSheetClose('dossier')}
        onClose={() => {
          sheetHistoryPushedRef.current = false;
          setMobileDossierOpen(false);
        }}
      >
        {view === 'watchlist' && selectedObservation ? (
          <ObservationDossier
            item={selectedObservation}
            compact
            onSourceClick={(sourceType) =>
              trackMonitoringEvent('source_click', {
                opportunity_id: selectedObservation.id,
                source_type: sourceType,
                entry: 'observation_sheet',
              })
            }
          />
        ) : view !== 'watchlist' && selectedOpportunity ? (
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

function OpportunityList({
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
    <div>
      <div className={`ledger-head ${isTopSubView ? 'top-compact' : ''}`} aria-hidden="true">
        <span>平台与方向</span>
        {!isTopSubView ? <span>{isAgentView ? '当前状态' : '开放状态'}</span> : null}
        <span>{isAgentView ? '怎么收钱' : '国内可参与'}</span>
        {isTopSubView ? (
          <span className="ledger-head-summary tabular">最近记录 {latestChecked}</span>
        ) : (
          <>
            <span>核实程度</span>
            <span>巡检日期</span>
          </>
        )}
        <span />
      </div>
      {items.map((item) => {
        const { shortLabel: stageShort, cssStage: stageKey } = getStageDisplay(item);
        const cnPayOk = isAgentView ? isCnIndividualPayoutSupported(item.payout_rail_cn) : item.china_access === '可参与';
        const cnPayNo = isAgentView ? item.payout_rail_cn === '不可提现' : item.china_access === '不可参与';
        const payoutText = isAgentView
          ? (payoutDisplayLabels[item.payout_rail_cn ?? ''] ?? item.payout_rail_cn ?? item.china_access)
          : item.china_access;
        const { shortName, detailTag } = splitOpportunityName(item.name);
        const cleanTag = isAgentView ? plainDetailTag(item.id, detailTag) : detailTag;
        const paradigmText = item.monetization_paradigm
          ? (paradigmDisplayLabels[item.monetization_paradigm] ?? item.monetization_paradigm)
          : item.facet_type;
        const liquidityText = item.liquidity_signal
          ? (liquidityDisplayLabels[item.liquidity_signal] ?? item.liquidity_signal)
          : item.income_model;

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
                {item.top10_rank ? <span className="row-rank-serif tabular">#{item.top10_rank}</span> : null}
                <span className="row-name-text">{shortName}</span>
                {cleanTag ? <span className="row-detail-pill">{cleanTag}</span> : null}
              </span>
              <span className="row-sub-line">
                {isAgentView
                  ? `${paradigmText} · ${liquidityText}`
                  : `${item.facet_type} · ${item.income_model}`}
              </span>
            </span>

            {!isTopSubView ? (
              isAgentView ? (
                <span className="col-status-cell">
                  <span className={`stage-tag stage-${stageKey}`}>{stageShort}</span>
                </span>
              ) : (
                <span className={`status-inline status-${item.status} col-status-cell`}>
                  <span className="status-dot" aria-hidden="true" />
                  {statusLabels[item.status]}
                </span>
              )
            ) : null}

            <span className={`col-payout ${cnPayOk ? 'payout-ok' : cnPayNo ? 'payout-no' : ''}`}>
              {cnPayOk ? <Check size={14} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" /> : null}
              <span>{payoutText}</span>
            </span>

            {!isTopSubView ? (
              <>
                <span className="col-grade grade-text tabular" title={evidenceLabels[item.evidence_level]}>
                  L{item.evidence_level}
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
}

function ObservationList({
  items,
  selectedId,
  onSelect,
}: {
  items: Observation[];
  selectedId?: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div>
      <div className="ledger-head watch-grid" aria-hidden="true">
        <span>平台或来源名称</span>
        <span>暂缓收录原因</span>
        <span>巡检日期</span>
        <span />
      </div>
      {items.map((item) => (
        <button
          type="button"
          key={item.id}
          data-row-id={item.id}
          className={`ledger-row watch-grid ${selectedId === item.id ? 'selected' : ''}`}
          aria-current={selectedId === item.id ? 'true' : undefined}
          onClick={() => onSelect(item.id)}
        >
          <span className="col-main">
            <span className="row-title-line">
              <span className="row-name-text">{item.name}</span>
            </span>
            <span className="row-sub-line">{domainOf(item.url)}</span>
          </span>
          <span className="col-status-cell">
            <span className="stage-tag stage-S3">{item.status_label}</span>
          </span>
          <span className="col-date tabular">
            <span className={`fresh-text fresh-${item.freshness}`}>{item.freshness_label}</span>
            <span>{item.last_checked}</span>
          </span>
          <span className="col-caret" aria-hidden="true">
            <ChevronRight size={18} strokeWidth={1.5} absoluteStrokeWidth />
          </span>
        </button>
      ))}
    </div>
  );
}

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
  const reasonText = item.lifecycle_reason
    ? (lifecycleReasonLabels[item.lifecycle_reason] ?? item.lifecycle_reason)
    : null;
  const pitfall = isTruePitfall(item);
  const ended = isCampaignEnded(item);
  const unreachable = isUnreachableSite(item);

  const [poppingFav, setPoppingFav] = useState(false);
  const popTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setPoppingFav(false), 0);
    return () => {
      window.clearTimeout(t);
      if (popTimerRef.current !== null) window.clearTimeout(popTimerRef.current);
    };
  }, [item.id]);

  function handleBookmarkClick() {
    onFavorite();
    setPoppingFav(true);
    if (popTimerRef.current !== null) window.clearTimeout(popTimerRef.current);
    popTimerRef.current = window.setTimeout(() => setPoppingFav(false), 380);
  }

  const { shortName, detailTag } = splitOpportunityName(item.name);
  const cleanDetailTag = item.is_agent_radar ? plainDetailTag(item.id, detailTag) : detailTag;
  const plainPayout = item.payout_rail_cn
    ? (payoutDisplayLabels[item.payout_rail_cn] ?? item.payout_rail_cn)
    : undefined;
  const quickstart = !pitfall && !ended && item.top10_rank ? getQuickstartGuide(item.id) : null;
  const accessAlert = unreachable || item.access_result === 'sunset_notice';
  const contextTools = pitfall || ended || accessAlert ? [] : getToolsForOpportunity(item);
  const hasAffiliateTool = contextTools.some((tool) => Boolean(resolveOutboundTarget(tool)?.isAffiliate));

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
        {stageText ? (
          <span className={`stage-tag stage-${cssStage}`}>
            {stageText}
          </span>
        ) : null}
        <span className={`status-inline status-${item.status}`}>
          <span className="status-dot" aria-hidden="true" />
          {statusLabels[item.status]}
        </span>
        <span className="tabular">{categoryDisplayLabels[item.category]}</span>
        <a href="/cases#levels" className="grade-text">L{item.evidence_level} · {evidenceLabels[item.evidence_level]}</a>
        <span className={`fresh-text fresh-${item.freshness} tabular`}>
          {item.freshness_label} · {item.last_checked}
        </span>
      </div>

      <div className="dossier-actions">
        {pitfall || ended || unreachable || item.access_result === 'sunset_notice' ? (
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
              独立详情页
            </a>
          </>
        )}
        <button
          type="button"
          className={`icon-toggle-btn btn-press ${saved ? 'saved' : ''} ${poppingFav ? 'is-popping' : ''}`}
          aria-label={saved ? '取消收藏' : '加入收藏'}
          title={saved ? '取消收藏' : '加入收藏'}
          onClick={handleBookmarkClick}
        >
          <Bookmark size={18} strokeWidth={1.5} absoluteStrokeWidth fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />
        </button>
      </div>

      {item.top10_rank || item.evidence_level >= 2 ? (
        <section className="score-seal-block" aria-label="证据等级">
          <div className="score-seal-num">
            <span className="score-seal-serif tabular">L{item.evidence_level}</span>
            <span className="tabular">/ L5</span>
          </div>
          <div className="score-seal-meta">
            <p>{evidenceLabels[item.evidence_level]} · {item.top10_reason ?? '按公开规则与真实交易凭证分级'}</p>
            <a href="/cases#levels" className="archive-score-levels-link">了解 L0–L5 分级标准</a>
          </div>
          <div className="evidence-ladder-list tabular" style={{ gridColumn: '1 / -1' }}>
            <div className="evidence-ladder-row">
              <span>公开规则</span>
              <b>{item.policy_url && item.policy_checked_at ? '已核对' : '待核对'}</b>
            </div>
            <div className="evidence-ladder-row">
              <span>费用说明</span>
              <b>{item.fee_model && item.fee_model !== '未说明' ? item.fee_model : '待补充'}</b>
            </div>
            <div className="evidence-ladder-row">
              <span>入驻凭证</span>
              <b>{item.evidence_level >= 3 ? '已核验' : '待实测'}</b>
            </div>
            <div className="evidence-ladder-row">
              <span>成交凭证</span>
              <b>{item.evidence_level >= 4 ? '已核验' : '待实测'}</b>
            </div>
            <div className="evidence-ladder-row">
              <span>到账凭证</span>
              <b>{item.evidence_level >= 5 ? '已核验' : '待实测'}</b>
            </div>
          </div>
        </section>
      ) : null}

      <div key={item.id} className="dossier-facts dossier-enter">
        <div className="dossier-fact-item">
          <div className="dossier-fact-label">
            <span className="icon-box" aria-hidden="true"><Flag size={18} strokeWidth={1.5} absoluteStrokeWidth /></span>
            <span>资料摘要</span>
          </div>
          <p className="dossier-fact-body">{displayText(item.current_supply)}</p>
          <p><strong>L{item.evidence_level} · {evidenceLabels[item.evidence_level]}</strong></p>
          <p>网址检查 {item.access_checked_at ?? '无记录'} · 规则核对 {item.policy_checked_at ?? '未确认'}</p>
          {item.access_result && item.access_result !== 'verified_online' && <p>网址或停服信息待核实</p>}
          {reasonText ? <p className="dossier-fact-note">记录依据：{reasonText}</p> : null}
        </div>

        <div className="dossier-fact-item">
          <div className="dossier-fact-label">
            <span className="icon-box" aria-hidden="true"><User size={18} strokeWidth={1.5} absoluteStrokeWidth /></span>
            <span>{item.is_agent_radar ? '国内能不能做、怎么收钱' : '国内参与条件'}</span>
          </div>
          <p className="dossier-fact-body">{displayText(item.china_eligibility)}</p>
          {item.is_agent_radar ? (
            <p className="dossier-fact-note">
              收款方式：{displayText(plainPayout)} · 运作方式：{displayText(item.agent_automation_role)}
            </p>
          ) : null}
        </div>

        <div className="dossier-fact-item">
          <div className="dossier-fact-label">
            <span className="icon-box" aria-hidden="true"><Coins size={18} strokeWidth={1.5} absoluteStrokeWidth /></span>
            <span>收费与提现规则</span>
          </div>
          <p className="dossier-fact-body">{displayText(item.fees_payout)}</p>
        </div>

        <div className="dossier-fact-item">
          <div className="dossier-fact-label">
            <span className="icon-box" aria-hidden="true"><ShieldAlert size={18} strokeWidth={1.5} absoluteStrokeWidth /></span>
            <span>{pitfall ? '踩坑提醒' : '资料备注'}</span>
          </div>
          <div className={pitfall ? 'dossier-risk-callout' : 'dossier-tip-callout'}>
            <p className="dossier-fact-body">{displayText(item.notes)}</p>
          </div>
        </div>

        <div className="dossier-fact-item">
          <div className="dossier-fact-label">
            <span className="icon-box" aria-hidden="true"><Crosshair size={18} strokeWidth={1.5} absoluteStrokeWidth /></span>
            <span>AI 支持与接口</span>
          </div>
          <p className="dossier-fact-body">{joinDistinctAiFields(item.ai_policy, item.automation_api)}</p>
        </div>

        {quickstart ? (
          <div className="dossier-fact-item">
            <div className="dossier-fact-label">
              <span className="icon-box" aria-hidden="true"><Compass size={18} strokeWidth={1.5} absoluteStrokeWidth /></span>
              <span>新手 3 步上手指南</span>
            </div>
            <p className="dossier-fact-note" style={{ marginTop: 0, marginBottom: 8 }}>
              <strong>前置条件：</strong>{quickstart.prerequisite}
            </p>
            <ol className="archive-checklist tabular">
              {quickstart.steps.map((step: string, index: number) => (
                <li key={index}>{step}</li>
              ))}
            </ol>
          </div>
        ) : null}

        {contextTools.length > 0 ? (
          <div className="dossier-fact-item">
            <div className="dossier-fact-label">
              <span className="icon-box" aria-hidden="true"><ArrowUpRight size={18} strokeWidth={1.5} absoluteStrokeWidth /></span>
              <span>常用配套工具</span>
            </div>
            <p className="tools-ledger-disclosure" style={{ marginBottom: 10 }}>
              {hasAffiliateTool
                ? '标有「推广」的链接含站长推荐参数，不影响平台核实结论。'
                : '以下均为官方网站直达入口，无推广返佣关系。'}
            </p>
            <div className="archive-tools-list">
              {contextTools.map((tool) => {
                const resolved = resolveOutboundTarget(tool);
                if (!resolved) return null;
                return (
                  <a
                    key={tool.slug}
                    data-event="tool_click"
                    data-entry="radar"
                    data-tool={tool.slug}
                    href={`/go/${encodeURIComponent(tool.slug)}`}
                    target="_blank"
                    rel={resolved.rel}
                    className="archive-tool-row"
                  >
                    <div className="archive-tool-info">
                      <strong>{tool.name}</strong>
                      <span>{tool.use_case}</span>
                    </div>
                    <span className={`tools-ledger-badge ${resolved.isAffiliate ? 'is-affiliate' : ''}`}>
                      {resolved.isAffiliate ? `推广 · ${resolved.hostname}` : `官网 · ${resolved.hostname}`}
                      <ArrowUpRight size={14} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
                    </span>
                  </a>
                );
              })}
            </div>
          </div>
        ) : null}

        <div className="dossier-fact-item">
          <div className="dossier-fact-label">
            <span className="icon-box" aria-hidden="true"><ShieldCheck size={18} strokeWidth={1.5} absoluteStrokeWidth /></span>
            <span>官网核实记录 (L{item.evidence_level})</span>
          </div>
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
      </div>
    </article>
  );
}

function ObservationDossier({
  item,
  compact = false,
  onSourceClick,
}: {
  item: Observation;
  compact?: boolean;
  onSourceClick: (sourceType: string) => void;
}) {
  const { shortName, detailTag } = splitOpportunityName(item.name);

  return (
    <article className="dossier-sheet" style={compact ? { padding: 0 } : undefined}>
      {!compact ? (
        <>
          <h2 className="dossier-heading" title={item.id}>{shortName}</h2>
          {detailTag ? <p className="dossier-detail-tag">{detailTag}</p> : null}
        </>
      ) : detailTag ? (
        <p className="dossier-detail-tag compact">{detailTag}</p>
      ) : null}
      <div className="dossier-submeta">
        <span className="stage-tag stage-S3">{item.status_label}</span>
        <span className="tabular">待核实</span>
        <span className={`fresh-text fresh-${item.freshness} tabular`}>
          {item.freshness_label} · {item.last_checked}
        </span>
      </div>
      <div className="dossier-actions">
        <a
          className="cta-primary btn-press"
          href={item.url}
          target="_blank"
          rel="noopener noreferrer nofollow"
          onClick={() => onSourceClick('primary')}
        >
          查看来源页面
          <span className="icon-box" aria-hidden="true">
            <ArrowUpRight size={18} strokeWidth={1.5} absoluteStrokeWidth />
          </span>
        </a>
      </div>
      <div key={item.id} className="dossier-facts dossier-enter">
        <div className="dossier-fact-item">
          <div className="dossier-fact-label">
            <span className="icon-box" aria-hidden="true"><ShieldAlert size={18} strokeWidth={1.5} absoluteStrokeWidth /></span>
            <span>未进入正式库原因</span>
          </div>
          <p className="dossier-fact-body">{item.status_label}。{item.notes}</p>
        </div>
        <div className="dossier-fact-item">
          <div className="dossier-fact-label">
            <span className="icon-box" aria-hidden="true"><Compass size={18} strokeWidth={1.5} absoluteStrokeWidth /></span>
            <span>下一步核验</span>
          </div>
          <p className="dossier-fact-body">{item.next_step}</p>
          {item.related_library_id && <a href={'/opportunities/'+encodeURIComponent(item.related_library_id)}>查看同一网址的正式记录</a>}
        </div>
        <div className="dossier-fact-item">
          <div className="dossier-fact-label">
            <span className="icon-box" aria-hidden="true"><ShieldCheck size={18} strokeWidth={1.5} absoluteStrokeWidth /></span>
            <span>现有证据</span>
          </div>
          <div className="evidence-links-col">
            {item.evidence_urls.map((url, idx) => (
              <a
                key={`${url}-${idx}`}
                href={url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="evidence-link-item btn-press"
                onClick={() => onSourceClick('evidence')}
              >
                <span>{domainOf(url)}</span>
                <ArrowUpRight size={16} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
              </a>
            ))}
          </div>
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

'use client';

import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowCounterClockwise,
  ArrowLeft,
  ArrowRight,
  ArrowSquareOut,
  BookmarkSimple,
  CaretDown,
  CaretRight,
  CheckCircle,
  ClipboardText,
  Coins,
  Crosshair,
  Flag,
  GlobeHemisphereEast,
  Heartbeat,
  MagnifyingGlass,
  Question,
  Rows,
  ShieldCheck,
  SortAscending,
  SquaresFour,
  Tag,
  User,
  Warning,
  X,
} from '@phosphor-icons/react';
import { getQueryLengthBucket, trackMonitoringEvent } from '../lib/monitoring.mjs';

type Category = '真人国内' | '真人国外' | 'Agent 国内' | 'Agent 国外';
type Status = 'open' | 'rolling' | 'closed' | 'waitlist' | 'login_required' | 'unclear';
type Recommendation = 'priority' | 'watch' | 'avoid';
type Confidence = 'A' | 'B' | 'C';
type SortMode = 'default' | 'latest' | 'confidence' | 'name';
type ViewMode = 'library' | 'featured' | 'index' | 'watchlist';
type FeaturedMode = 'top10' | 'all';
type Freshness = 'fresh' | 'due' | 'stale';

type ScoreBreakdown = {
  evidence: number;
  supply: number;
  china: number;
  payout: number;
  cost: number;
  automation: number;
  risk: number;
};

type Opportunity = {
  id: string;
  category: Category;
  name: string;
  url: string;
  official: boolean | 'unknown';
  reachable: 'yes' | 'no' | 'partial';
  status: Status;
  opportunity_type: string;
  china_eligibility: string;
  identity_requirements: string;
  fees_payout: string;
  ai_policy: string;
  automation_api: string;
  current_supply: string;
  evidence_urls: string[];
  last_checked: string;
  confidence: Confidence;
  recommendation: Recommendation;
  notes: string;
  source_record_ids?: string[];
  source_batch?: string;
  collection_tier?: 'featured' | 'index';
  facet_type: string;
  income_model: string;
  china_access: '可参与' | '不可参与' | '需核验';
  fee_model: '无前置费用' | '可能收费' | '未说明';
  automation_level: string;
  freshness: Freshness;
  freshness_label: string;
  age_days: number;
  decision_score?: number;
  score_breakdown?: ScoreBreakdown;
  top10_reason?: string;
  top10_rank?: number | null;
};

type Observation = {
  id: string;
  category: Category;
  name: string;
  url: string;
  observation_status: string;
  status_label: string;
  source_record_ids: string[];
  evidence_urls: string[];
  notes: string;
  next_step: string;
  last_checked: string;
  source_batch: string;
  freshness: Freshness;
  freshness_label: string;
  age_days: number;
};

type Manifest = {
  data_version: string;
  page_size: number;
  totals: Record<ViewMode | 'top10', number>;
  counts: Record<ViewMode, Record<Category, number>>;
  facet_options: {
    type: string[];
    income: string[];
    automation: string[];
    freshness: string[];
    observation_status: string[];
  };
};

const categories: Category[] = ['真人国内', '真人国外', 'Agent 国内', 'Agent 国外'];
const categorySlugs: Record<Category, string> = {
  '真人国内': 'human-cn',
  '真人国外': 'human-global',
  'Agent 国内': 'agent-cn',
  'Agent 国外': 'agent-global',
};
const slugCategories = Object.fromEntries(Object.entries(categorySlugs).map(([category, slug]) => [slug, category])) as Record<string, Category>;

const defaultCounts: Record<ViewMode, Record<Category, number>> = {
  library: { '真人国内': 32, '真人国外': 269, 'Agent 国内': 30, 'Agent 国外': 38 },
  featured: { '真人国内': 0, '真人国外': 18, 'Agent 国内': 0, 'Agent 国外': 0 },
  index: { '真人国内': 0, '真人国外': 215, 'Agent 国内': 0, 'Agent 国外': 0 },
  watchlist: { '真人国内': 3, '真人国外': 258, 'Agent 国内': 0, 'Agent 国外': 0 },
};

const defaultManifest: Manifest = {
  data_version: '2026-08-30-v1',
  page_size: 30,
  totals: { library: 369, featured: 18, index: 215, watchlist: 261, top10: 10 },
  counts: defaultCounts,
  facet_options: { type: [], income: [], automation: [], freshness: ['新鲜', '待复核', '已陈旧'], observation_status: [] },
};

const viewCopy: Record<ViewMode, { label: string; description: string }> = {
  library: { label: '已验证库', description: '原有 136 + 新增 233' },
  featured: { label: '本轮精选', description: 'A级正文证据' },
  index: { label: '机会索引', description: 'B级官方入口' },
  watchlist: { label: '观察区', description: '证据未达入库线' },
};

const statusRank: Record<Status, number> = { open: 0, rolling: 1, waitlist: 2, login_required: 3, unclear: 4, closed: 5 };
const recommendationRank: Record<Recommendation, number> = { priority: 0, watch: 1, avoid: 2 };
const confidenceRank: Record<Confidence, number> = { A: 0, B: 1, C: 2 };
const statusLabels: Record<Status, string> = {
  open: '当前开放',
  rolling: '常驻开放',
  closed: '已结束',
  waitlist: '候补中',
  login_required: '需登录核验',
  unclear: '状态不明',
};
const confidenceLabels: Record<Confidence, string> = { A: '官网正文已读', B: '官网入口已核', C: '证据仍偏弱' };
const freshnessOptions: Array<{ value: Freshness; label: string }> = [
  { value: 'fresh', label: '新鲜（30 天内）' },
  { value: 'due', label: '待复核（31–60 天）' },
  { value: 'stale', label: '已陈旧（超过 60 天）' },
];

function displayText(value: string) {
  return value === 'not_found' ? '官网未找到明确说明' : value;
}

function domainOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '原始证据';
  }
}

function sourceLabel(item: Opportunity) {
  if (!item.source_batch) return '原有核验';
  return item.collection_tier === 'featured' ? '合集新增 · 精选' : '合集新增 · 索引';
}

function scoreLabel(key: keyof ScoreBreakdown) {
  return ({ evidence: '证据', supply: '供应', china: '中国适配', payout: '收益', cost: '成本', automation: '自动化', risk: '风险透明' })[key];
}

export default function Home() {
  const [manifest, setManifest] = useState<Manifest>(defaultManifest);
  const [view, setView] = useState<ViewMode>('library');
  const [featuredMode, setFeaturedMode] = useState<FeaturedMode>('top10');
  const [category, setCategory] = useState<Category>('真人国内');
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [observations, setObservations] = useState<Observation[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [retryNonce, setRetryNonce] = useState(0);
  const [queryDraft, setQueryDraft] = useState('');
  const [query, setQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('default');
  const [openOnly, setOpenOnly] = useState(false);
  const [chinaOnly, setChinaOnly] = useState(false);
  const [freeOnly, setFreeOnly] = useState(false);
  const [aOnly, setAOnly] = useState(false);
  const [facetType, setFacetType] = useState('');
  const [incomeModel, setIncomeModel] = useState('');
  const [automationLevel, setAutomationLevel] = useState('');
  const [freshness, setFreshness] = useState<'' | Freshness>('');
  const [observationReason, setObservationReason] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [urlReady, setUrlReady] = useState(false);
  const guideCloseRef = useRef<HTMLButtonElement>(null);
  const lastTrackedQuery = useRef('');

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const params = new URLSearchParams(window.location.search);
      const nextView = params.get('view') as ViewMode | null;
      const nextCategory = slugCategories[params.get('category') ?? ''];
      const nextSort = params.get('sort') as SortMode | null;
      const nextFreshness = params.get('freshness') as Freshness | null;
      if (nextView && Object.hasOwn(viewCopy, nextView)) setView(nextView);
      if (nextCategory) setCategory(nextCategory);
      if (nextSort && ['default', 'latest', 'confidence', 'name'].includes(nextSort)) setSortMode(nextSort);
      if (nextFreshness && ['fresh', 'due', 'stale'].includes(nextFreshness)) setFreshness(nextFreshness);
      const restoredQuery = params.get('q') ?? '';
      setQueryDraft(restoredQuery);
      setQuery(restoredQuery);
      setOpenOnly(params.get('open') === '1');
      setChinaOnly(params.get('china') === '1');
      setFreeOnly(params.get('free') === '1');
      setAOnly(params.get('grade') === 'A');
      setFacetType(params.get('type') ?? '');
      setIncomeModel(params.get('income') ?? '');
      setAutomationLevel(params.get('automation') ?? '');
      setObservationReason(params.get('reason') ?? '');
      setFeaturedMode(params.get('featured') === 'all' ? 'all' : 'top10');
      setPage(Math.max(1, Number(params.get('page')) || 1));
      setUrlReady(true);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    fetch('/data/manifest.json')
      .then((response) => response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`)))
      .then((data: Manifest) => setManifest(data))
      .catch(() => setManifest(defaultManifest));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const target = `/data/${view}/${categorySlugs[category]}.json`;
    queueMicrotask(() => {
      if (!active) return;
      setLoading(true);
      setLoadError('');
      setSelectedId('');
    });
    fetch(target, { signal: controller.signal, cache: 'force-cache' })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`)))
      .then((data: Opportunity[] | Observation[]) => {
        if (!active) return;
        if (view === 'watchlist') {
          setObservations(data as Observation[]);
          setOpportunities([]);
        } else {
          setOpportunities(data as Opportunity[]);
          setObservations([]);
        }
      })
      .catch((error: Error) => {
        if (active && error.name !== 'AbortError') setLoadError('当前数据文件读取失败，请重试。');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => {
      active = false;
      controller.abort();
    };
  }, [category, retryNonce, view]);

  useEffect(() => {
    if (guideOpen) guideCloseRef.current?.focus();
  }, [guideOpen]);

  useEffect(() => {
    if (!urlReady) return;
    const params = new URLSearchParams();
    if (view !== 'library') params.set('view', view);
    if (category !== '真人国内') params.set('category', categorySlugs[category]);
    if (query) params.set('q', query);
    if (sortMode !== 'default') params.set('sort', sortMode);
    if (openOnly) params.set('open', '1');
    if (chinaOnly) params.set('china', '1');
    if (freeOnly) params.set('free', '1');
    if (aOnly) params.set('grade', 'A');
    if (facetType) params.set('type', facetType);
    if (incomeModel) params.set('income', incomeModel);
    if (automationLevel) params.set('automation', automationLevel);
    if (freshness) params.set('freshness', freshness);
    if (observationReason) params.set('reason', observationReason);
    if (view === 'featured' && featuredMode === 'all') params.set('featured', 'all');
    if (page > 1) params.set('page', String(page));
    const suffix = params.toString();
    window.history.replaceState(null, '', suffix ? `${window.location.pathname}?${suffix}` : window.location.pathname);
  }, [aOnly, automationLevel, category, chinaOnly, facetType, featuredMode, freeOnly, freshness, incomeModel, observationReason, openOnly, page, query, sortMode, urlReady, view]);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase('zh-CN');
    return opportunities
      .filter((item) => {
        const haystack = Object.values(item).flat().join(' ').toLocaleLowerCase('zh-CN');
        return (!normalized || haystack.includes(normalized))
          && (!openOnly || item.status === 'open' || item.status === 'rolling')
          && (!chinaOnly || item.china_access === '可参与')
          && (!freeOnly || item.fee_model === '无前置费用')
          && (!aOnly || item.confidence === 'A')
          && (!facetType || item.facet_type === facetType)
          && (!incomeModel || item.income_model === incomeModel)
          && (!automationLevel || item.automation_level === automationLevel)
          && (!freshness || item.freshness === freshness)
          && (!(view === 'featured' && featuredMode === 'top10') || Boolean(item.top10_rank))
          && (!favoritesOnly || favorites.has(item.id));
      })
      .sort((a, b) => {
        if (view === 'featured' && featuredMode === 'top10') return (a.top10_rank ?? 99) - (b.top10_rank ?? 99);
        if (sortMode === 'latest') return b.last_checked.localeCompare(a.last_checked) || a.name.localeCompare(b.name, 'zh-CN');
        if (sortMode === 'confidence') return confidenceRank[a.confidence] - confidenceRank[b.confidence] || a.name.localeCompare(b.name, 'zh-CN');
        if (sortMode === 'name') return a.name.localeCompare(b.name, 'zh-CN');
        return recommendationRank[a.recommendation] - recommendationRank[b.recommendation]
          || statusRank[a.status] - statusRank[b.status]
          || confidenceRank[a.confidence] - confidenceRank[b.confidence]
          || a.name.localeCompare(b.name, 'zh-CN');
      });
  }, [aOnly, automationLevel, chinaOnly, facetType, featuredMode, favorites, favoritesOnly, freeOnly, freshness, incomeModel, openOnly, opportunities, query, sortMode, view]);

  const filteredObservations = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase('zh-CN');
    return observations
      .filter((item) => {
        const haystack = Object.values(item).flat().join(' ').toLocaleLowerCase('zh-CN');
        return (!normalized || haystack.includes(normalized))
          && (!observationReason || item.status_label === observationReason)
          && (!freshness || item.freshness === freshness);
      })
      .sort((a, b) => sortMode === 'name'
        ? a.name.localeCompare(b.name, 'zh-CN')
        : b.last_checked.localeCompare(a.last_checked) || a.name.localeCompare(b.name, 'zh-CN'));
  }, [freshness, observationReason, observations, query, sortMode]);

  const allResults = view === 'watchlist' ? filteredObservations : filtered;
  const pageSize = manifest.page_size || 30;
  const pageCount = Math.max(1, Math.ceil(allResults.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const pageStart = (safePage - 1) * pageSize;
  const pageItems = allResults.slice(pageStart, pageStart + pageSize);
  const pageOpportunities = view === 'watchlist' ? [] : pageItems as Opportunity[];
  const pageObservations = view === 'watchlist' ? pageItems as Observation[] : [];
  const selected = pageOpportunities.find((item) => item.id === selectedId) ?? pageOpportunities[0];
  const selectedObservation = pageObservations.find((item) => item.id === selectedId) ?? pageObservations[0];
  const activeView = viewCopy[view];
  const categoryCounts = manifest.counts[view] ?? defaultCounts[view];
  const activeFilterCount = view === 'watchlist'
    ? [observationReason, freshness].filter(Boolean).length
    : [openOnly, chinaOnly, freeOnly, aOnly, facetType, incomeModel, automationLevel, freshness].filter(Boolean).length;

  useEffect(() => {
    if (!urlReady) return;
    const normalized = query.trim();
    const queryLengthBucket = getQueryLengthBucket(normalized);
    if (!queryLengthBucket) {
      lastTrackedQuery.current = '';
      return;
    }
    const timer = window.setTimeout(() => {
      if (lastTrackedQuery.current === normalized) return;
      trackMonitoringEvent('search_used', { query_length_bucket: queryLengthBucket, result_count: allResults.length });
      lastTrackedQuery.current = normalized;
    }, 700);
    return () => window.clearTimeout(timer);
  }, [allResults.length, query, urlReady]);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setQuery(queryDraft.trim());
    resetResultPosition();
  }

  function resetResultPosition() {
    setPage(1);
    setSelectedId('');
  }

  function clearFilters() {
    trackMonitoringEvent('filter_apply', { filter: 'reset', value: 'defaults' });
    setQueryDraft('');
    setQuery('');
    setOpenOnly(false);
    setChinaOnly(false);
    setFreeOnly(false);
    setAOnly(false);
    setFacetType('');
    setIncomeModel('');
    setAutomationLevel('');
    setFreshness('');
    setObservationReason('');
    setFavoritesOnly(false);
    setPage(1);
    setSelectedId('');
  }

  function changeView(nextView: ViewMode) {
    trackMonitoringEvent('filter_apply', { filter: 'evidence_layer', value: nextView });
    setView(nextView);
    setSelectedId('');
    setPage(1);
    setFavoritesOnly(false);
    setOpenOnly(false);
    setChinaOnly(false);
    setFreeOnly(false);
    setAOnly(false);
    setFacetType('');
    setIncomeModel('');
    setAutomationLevel('');
    setFreshness('');
    setObservationReason('');
    if (nextView !== 'library') setCategory('真人国外');
    if (nextView === 'featured') setFeaturedMode('top10');
    if (nextView === 'watchlist' && sortMode === 'confidence') setSortMode('default');
  }

  function toggleFavorite(id: string) {
    trackMonitoringEvent('save_toggle', {
      opportunity_id: id,
      state: favorites.has(id) ? 'removed' : 'added',
      entry: 'detail',
    });
    setFavorites((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectRecord(id: string) {
    trackMonitoringEvent('opportunity_open', {
      opportunity_id: id,
      category,
      evidence_layer: view,
      entry: query ? 'search' : 'list',
    });
    setSelectedId(id);
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-group">
          <a className="brand" href="#workspace" aria-label="机会坐标首页">机会坐标</a>
          <span className="divider" aria-hidden="true" />
          <span className="verified-count"><strong>{manifest.totals.library}</strong> 条正式核验</span>
          <span className="observation-count">+ {manifest.totals.watchlist} 观察</span>
          <span className="divider optional" aria-hidden="true" />
          <span className="updated-at">更新于 2026-08-30</span>
        </div>

        <form className="global-search" role="search" onSubmit={submitSearch}>
          <MagnifyingGlass size={20} aria-hidden="true" />
          <label className="sr-only" htmlFor="opportunity-search">搜索机会</label>
          <input id="opportunity-search" value={queryDraft} onChange={(event) => setQueryDraft(event.target.value)} placeholder="搜索机会、机构或核验结论" />
          <button type="submit">搜索</button>
        </form>

        <div className="topbar-actions">
          <Link className="monitoring-link" href="/monitoring" aria-label="查看数据健康监控"><Heartbeat size={20} aria-hidden="true" /><span>数据健康</span></Link>
          <button className={favoritesOnly ? 'active' : ''} type="button" onClick={() => { if (view === 'watchlist') setView('library'); setFavoritesOnly((value) => !value); resetResultPosition(); }} aria-pressed={favoritesOnly} aria-label={favoritesOnly ? '显示全部机会' : '只显示收藏的机会'}>
            <BookmarkSimple size={20} weight={favoritesOnly ? 'fill' : 'regular'} aria-hidden="true" />
            <span>收藏夹</span>
            {favorites.size > 0 && <em>{favorites.size}</em>}
          </button>
          <button type="button" onClick={() => setGuideOpen(true)} aria-label="打开使用指南"><Question size={20} aria-hidden="true" /><span>使用指南</span></button>
        </div>
      </header>

      <nav className="collection-tabs" aria-label="证据分层">
        {(Object.keys(viewCopy) as ViewMode[]).map((item) => (
          <button className={`${view === item ? 'active' : ''} ${item === 'watchlist' ? 'watch' : ''}`} type="button" key={item} onClick={() => changeView(item)} aria-pressed={view === item}>
            <span><strong>{viewCopy[item].label}</strong><small>{viewCopy[item].description}</small></span><b>{manifest.totals[item]}</b>
          </button>
        ))}
      </nav>

      <div className="workspace" id="workspace">
        <aside className="sidebar" aria-label="机会筛选">
          <section className="sidebar-section quadrant-section">
            <div className="section-heading"><div><h2>四象限导航</h2><p>当前统计仅对应“{activeView.label}”</p></div></div>
            <div className="quadrant-grid">
              {categories.map((item) => (
                <button className={category === item ? 'active' : ''} type="button" key={item} onClick={() => { trackMonitoringEvent('filter_apply', { filter: 'category', value: item }); setCategory(item); setSelectedId(''); setPage(1); }} aria-pressed={category === item}>
                  <span>{item}</span><strong>{categoryCounts[item]}</strong><small>条</small>
                </button>
              ))}
              <span className="quadrant-center" aria-hidden="true"><Crosshair size={25} weight="bold" /></span>
            </div>
          </section>

          {view !== 'watchlist' ? (
            <>
              <section className="sidebar-section quick-filter-section">
                <div className="section-heading inline"><div><h2>快速筛选</h2></div><button className="clear-button" type="button" onClick={clearFilters} disabled={activeFilterCount === 0 && !query && !favoritesOnly}>清空 <ArrowCounterClockwise size={15} aria-hidden="true" /></button></div>
                <div className="quick-filters">
                  <FilterToggle icon={<CheckCircle size={23} weight="duotone" />} title="当前开放" description="机构或活动仍在接受申请" active={openOnly} onClick={() => { trackMonitoringEvent('filter_apply', { filter: 'open_only', value: !openOnly }); setOpenOnly((value) => !value); resetResultPosition(); }} tone="green" />
                  <FilterToggle icon={<GlobeHemisphereEast size={23} weight="duotone" />} title="中国可参与" description="公开证据支持中国个人或团队" active={chinaOnly} onClick={() => { trackMonitoringEvent('filter_apply', { filter: 'china_only', value: !chinaOnly }); setChinaOnly((value) => !value); resetResultPosition(); }} />
                  <FilterToggle icon={<Tag size={23} weight="duotone" />} title="无前置费用" description="公开说明无需报名费或押金" active={freeOnly} onClick={() => { trackMonitoringEvent('filter_apply', { filter: 'free_only', value: !freeOnly }); setFreeOnly((value) => !value); resetResultPosition(); }} tone="yellow" />
                  <FilterToggle icon={<ShieldCheck size={23} weight="duotone" />} title="A级证据" description="官方原始页面或权威公告" active={aOnly} onClick={() => { trackMonitoringEvent('filter_apply', { filter: 'grade_a', value: !aOnly }); setAOnly((value) => !value); resetResultPosition(); }} tone="green" />
                </div>
              </section>
              <section className="sidebar-section facet-section">
                <div className="section-heading inline"><div><h2>决策条件</h2></div><span>{activeFilterCount} 项</span></div>
                <div className="facet-grid">
                  <FilterSelect label="机会类型" value={facetType} onChange={(value) => { setFacetType(value); resetResultPosition(); }} options={manifest.facet_options.type} />
                  <FilterSelect label="收益方式" value={incomeModel} onChange={(value) => { setIncomeModel(value); resetResultPosition(); }} options={manifest.facet_options.income} />
                  <FilterSelect label="自动化程度" value={automationLevel} onChange={(value) => { setAutomationLevel(value); resetResultPosition(); }} options={manifest.facet_options.automation} />
                  <FilterSelect label="新鲜度" value={freshness} onChange={(value) => { setFreshness(value as '' | Freshness); resetResultPosition(); }} options={freshnessOptions.map((item) => item.value)} optionLabels={Object.fromEntries(freshnessOptions.map((item) => [item.value, item.label]))} />
                </div>
              </section>
            </>
          ) : (
            <>
              <section className="sidebar-section watch-rules">
                <span className="watch-kicker">观察区规则</span><h2>未达到正式入库线</h2><p>这些来源存在机会线索，但缺少当前供应、官方招聘入口或可读正文。它们不会计入 369 条正式核验。</p><button type="button" onClick={clearFilters}>清空搜索条件</button>
              </section>
              <section className="sidebar-section facet-section watch-facets">
                <div className="section-heading inline"><div><h2>观察条件</h2></div><span>{activeFilterCount} 项</span></div>
                <div className="facet-grid">
                  <FilterSelect label="未入库原因" value={observationReason} onChange={(value) => { setObservationReason(value); resetResultPosition(); }} options={manifest.facet_options.observation_status} />
                  <FilterSelect label="新鲜度" value={freshness} onChange={(value) => { setFreshness(value as '' | Freshness); resetResultPosition(); }} options={freshnessOptions.map((item) => item.value)} optionLabels={Object.fromEntries(freshnessOptions.map((item) => [item.value, item.label]))} />
                </div>
              </section>
            </>
          )}

          <section className="current-view" aria-label="当前视图">
            <h3>当前视图</h3><span className={`view-category ${view === 'watchlist' ? 'watch' : ''}`}>{activeView.label} · {category}</span>
            <p>{activeFilterCount > 0 ? `已应用 ${activeFilterCount} 个条件` : view === 'watchlist' ? '仅展示待补验线索' : '未应用筛选'}{query ? ` · 关键词“${query}”` : ''}</p><button type="button" onClick={() => setGuideOpen(true)}>查看分层说明</button>
          </section>
        </aside>

        <section className="content-area" aria-labelledby="list-title">
          <div className={`scope-note ${view === 'watchlist' ? 'watch' : ''}`}>
            <ShieldCheck size={19} weight="duotone" aria-hidden="true" />
            <p><strong>{activeView.label}</strong>{view === 'library' && '包含原有 136 条与本轮新增 233 条，已排除 28 条重复。'}{view === 'featured' && (featuredMode === 'top10' ? '按透明评分展示最值得优先评估的 10 条；不代表收益保证。' : '展示全部 18 条 A 级结果。')}{view === 'index' && '收录本轮 215 条 B 级结果，官方入口有效，但行动前仍需复核具体岗位。'}{view === 'watchlist' && '共 261 条，证据不足是已知结论，不代表机会已开放。'}</p>
          </div>

          {view === 'featured' && (
            <section className="decision-mode" aria-label="精选展示方式">
              <div><span>DECISION SHORTLIST</span><strong>中国大陆用户优先榜</strong><p>证据、供应、中国适配、收益、成本、自动化与风险透明度合计 100 分。</p></div>
              <div className="segmented-control"><button className={featuredMode === 'top10' ? 'active' : ''} type="button" onClick={() => { setFeaturedMode('top10'); resetResultPosition(); }} aria-pressed={featuredMode === 'top10'}>Top 10</button><button className={featuredMode === 'all' ? 'active' : ''} type="button" onClick={() => { setFeaturedMode('all'); resetResultPosition(); }} aria-pressed={featuredMode === 'all'}>全部 18 条</button></div>
            </section>
          )}

          <div className="list-toolbar">
            <div className="list-title"><h1 id="list-title">{activeView.label}（{category}）</h1><span>{allResults.length} 条结果</span></div>
            <div className="list-controls">
              <label className="sort-control"><SortAscending size={18} aria-hidden="true" /><span className="sr-only">排序方式</span><select value={sortMode} onChange={(event) => { setSortMode(event.target.value as SortMode); resetResultPosition(); }}><option value="default">默认排序</option><option value="latest">最近更新</option>{view !== 'watchlist' && <option value="confidence">证据等级</option>}<option value="name">名称排序</option></select><CaretDown size={14} aria-hidden="true" /></label>
              <button className="view-icon active" type="button" title="列表视图" aria-label="列表视图"><Rows size={22} weight="bold" /></button><button className="view-icon" type="button" title="网格视图（即将支持）" aria-label="网格视图（即将支持）" disabled><SquaresFour size={22} /></button>
            </div>
          </div>

          {loading && <LoadingState />}
          {!loading && loadError && <LoadError message={loadError} onRetry={() => setRetryNonce((value) => value + 1)} />}
          {!loading && !loadError && view === 'watchlist' && <ObservationTable items={pageObservations} selectedId={selectedObservation?.id} onSelect={selectRecord} onClear={clearFilters} category={category} total={filteredObservations.length} start={pageStart} />}
          {!loading && !loadError && view !== 'watchlist' && <OpportunityTable items={pageOpportunities} selectedId={selected?.id} onSelect={selectRecord} onClear={clearFilters} category={category} total={filtered.length} start={pageStart} />}

          {!loading && !loadError && allResults.length > 0 && <Pagination page={safePage} pageCount={pageCount} total={allResults.length} pageSize={pageSize} onPage={setPage} />}
          {!loading && !loadError && view === 'watchlist' && selectedObservation && <ObservationDetail item={selectedObservation} onSourceClick={(sourceType) => trackMonitoringEvent('source_click', { opportunity_id: selectedObservation.id, source_type: sourceType, entry: 'observation_detail' })} />}
          {!loading && !loadError && view !== 'watchlist' && selected && <OpportunityDetail item={selected} saved={favorites.has(selected.id)} onFavorite={() => toggleFavorite(selected.id)} onSourceClick={(sourceType) => trackMonitoringEvent('source_click', { opportunity_id: selected.id, source_type: sourceType, entry: 'opportunity_detail' })} />}

          <p className="legal-note">提示：正式库与观察区严格分层。评分用于排序信息质量与可执行性，不构成收入预测；行动前请回到原始页面复核。</p>
        </section>
      </div>

      {guideOpen && (
        <div className="guide-backdrop" role="presentation" onMouseDown={() => setGuideOpen(false)}>
          <section className="guide-dialog" role="dialog" aria-modal="true" aria-labelledby="guide-title" onMouseDown={(event) => event.stopPropagation()} onKeyDown={(event) => { if (event.key === 'Escape') setGuideOpen(false); }}>
            <button ref={guideCloseRef} className="guide-close" type="button" aria-label="关闭使用指南" onClick={() => setGuideOpen(false)}><X size={22} /></button><span className="guide-kicker">EVIDENCE FIRST</span><h2 id="guide-title">怎样使用机会坐标</h2>
            <div className="guide-steps"><div><strong>1</strong><p><b>先选证据层</b><br />正式库、精选、索引和观察区不会混算。</p></div><div><strong>2</strong><p><b>用决策条件收窄</b><br />机会类型、收益、自动化和新鲜度都来自可解释规则；未知项不会被猜测。</p></div><div><strong>3</strong><p><b>行动前回源</b><br />开放状态、资格、费用和结算规则都可能变化。</p></div></div><button className="guide-confirm" type="button" onClick={() => setGuideOpen(false)}>开始探索</button>
          </section>
        </div>
      )}
    </main>
  );
}

function OpportunityTable({ items, selectedId, onSelect, onClear, category, total, start }: { items: Opportunity[]; selectedId?: string; onSelect: (id: string) => void; onClear: () => void; category: Category; total: number; start: number }) {
  return <div className="opportunity-table" aria-label={`${category}机会列表`}><div className="table-head" aria-hidden="true"><span>#</span><span>机会名称</span><span>状态</span><span>中国可参与</span><span>证据等级</span><span>更新时间</span><span /></div><div className="table-body">{items.map((item, index) => <button className={`table-row ${selectedId === item.id ? 'selected' : ''}`} type="button" key={item.id} onClick={() => onSelect(item.id)} aria-label={`查看 ${item.name} 详情`} aria-current={selectedId === item.id ? 'true' : undefined}><span className="row-index">{start + index + 1}</span><span className="row-name"><strong>{item.top10_rank && <em className="top-rank">TOP {item.top10_rank}</em>}{item.name}</strong><small>{item.facet_type} · {item.income_model}</small></span><span className={`row-status status-${item.status}`}><i aria-hidden="true" />{statusLabels[item.status]}</span><span className={`row-eligibility eligibility-${item.china_access === '可参与' ? 'yes' : item.china_access === '不可参与' ? 'no' : 'check'}`}>{item.china_access === '可参与' && <CheckCircle size={18} weight="bold" aria-hidden="true" />}{item.china_access}</span><span><b className={`grade grade-${item.confidence}`}>{item.confidence} 级</b></span><span className="row-date"><FreshnessBadge item={item} />{item.last_checked}</span><span className="row-caret"><CaretRight size={19} aria-hidden="true" /></span></button>)}</div>{total === 0 && <EmptyState onClear={onClear} />}{total > 0 && <div className="table-summary">本页展示 {start + 1}–{start + items.length} 条，共 {total} 条</div>}</div>;
}

function ObservationTable({ items, selectedId, onSelect, onClear, category, total, start }: { items: Observation[]; selectedId?: string; onSelect: (id: string) => void; onClear: () => void; category: Category; total: number; start: number }) {
  return <div className="opportunity-table observation-table" aria-label={`${category}观察列表`}><div className="observation-head" aria-hidden="true"><span>#</span><span>来源名称</span><span>未入库原因</span><span>核验日期</span><span /></div><div className="table-body">{items.map((item, index) => <button className={`observation-row ${selectedId === item.id ? 'selected' : ''}`} type="button" key={item.id} onClick={() => onSelect(item.id)} aria-label={`查看 ${item.name} 的观察记录`} aria-current={selectedId === item.id ? 'true' : undefined}><span className="row-index">{start + index + 1}</span><span className="row-name"><strong>{item.name}</strong><small>{domainOf(item.url)}</small></span><span className="observation-reason"><Warning size={16} weight="fill" aria-hidden="true" />{item.status_label}</span><span className="row-date"><FreshnessBadge item={item} />{item.last_checked}</span><span className="row-caret"><CaretRight size={19} aria-hidden="true" /></span></button>)}</div>{total === 0 && <EmptyState onClear={onClear} />}{total > 0 && <div className="table-summary">本页展示 {start + 1}–{start + items.length} 条，共 {total} 条观察项</div>}</div>;
}

function EmptyState({ onClear }: { onClear: () => void }) {
  return <div className="empty-state"><MagnifyingGlass size={28} aria-hidden="true" /><strong>没有匹配结果</strong><p>本象限可能确实为 0，或当前搜索与筛选条件没有命中。</p><button type="button" onClick={onClear}>清空搜索与筛选</button></div>;
}

function LoadingState() {
  return <div className="loading-state" role="status"><span className="loading-spinner" aria-hidden="true" /><strong>正在读取当前象限</strong><p>只加载你正在查看的数据。</p></div>;
}

function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return <div className="load-error" role="alert"><Warning size={28} weight="fill" /><strong>数据暂时不可用</strong><p>{message}</p><button type="button" onClick={onRetry}>重新读取</button></div>;
}

function Pagination({ page, pageCount, total, pageSize, onPage }: { page: number; pageCount: number; total: number; pageSize: number; onPage: (page: number) => void }) {
  return <nav className="pagination" aria-label="结果分页"><button type="button" onClick={() => onPage(Math.max(1, page - 1))} disabled={page === 1}><ArrowLeft size={16} />上一页</button><span>第 <strong>{page}</strong> / {pageCount} 页 · 每页 {pageSize} 条 · 共 {total} 条</span><button type="button" onClick={() => onPage(Math.min(pageCount, page + 1))} disabled={page === pageCount}>下一页<ArrowRight size={16} /></button></nav>;
}

function OpportunityDetail({ item, saved, onFavorite, onSourceClick }: { item: Opportunity; saved: boolean; onFavorite: () => void; onSourceClick: (sourceType: string) => void }) {
  return <article className="detail-panel" aria-labelledby="detail-title"><div className="detail-header"><div className="detail-title-group"><div className="title-with-save"><h2 id="detail-title">{item.name}</h2><button className={saved ? 'saved' : ''} type="button" title={saved ? '取消收藏' : '加入收藏'} aria-label={saved ? '取消收藏' : '加入收藏'} onClick={onFavorite}><BookmarkSimple size={24} weight={saved ? 'fill' : 'regular'} /></button></div><div className="detail-meta"><span>{item.facet_type} · {item.income_model}</span><span className={`source-badge ${item.source_batch ? 'new' : ''}`}>{sourceLabel(item)}</span><span className={`row-status status-${item.status}`}><i aria-hidden="true" />{statusLabels[item.status]}</span><b className={`grade grade-${item.confidence}`}>{item.confidence} 级证据</b><FreshnessBadge item={item} /></div></div><div className="detail-actions"><Link href={`/opportunities/${encodeURIComponent(item.id)}`} onClick={() => trackMonitoringEvent('opportunity_open', { opportunity_id: item.id, category: item.category, evidence_layer: 'library', entry: 'public_detail_link' })}>独立详情</Link><a href={item.url} target="_blank" rel="noreferrer" onClick={() => onSourceClick('primary')}>查看原始页面 <ArrowSquareOut size={17} /></a><button type="button" className={saved ? 'saved' : ''} onClick={onFavorite}><BookmarkSimple size={18} weight={saved ? 'fill' : 'regular'} />{saved ? '已收藏' : '加入收藏'}</button></div></div>{item.top10_rank && item.score_breakdown && <ScoreOverview item={item} />}<div className="detail-grid"><DetailBlock icon={<Flag size={23} weight="fill" />} title="结论"><p>{displayText(item.current_supply)}</p></DetailBlock><DetailBlock icon={<User size={23} weight="fill" />} title="中国资格"><p>{displayText(item.china_eligibility)}</p></DetailBlock><DetailBlock icon={<Coins size={23} weight="fill" />} title="费用与收益"><p>{displayText(item.fees_payout)}</p></DetailBlock><DetailBlock icon={<Warning size={23} weight="fill" />} title="风险"><p>{displayText(item.notes)}</p></DetailBlock><DetailBlock icon={<ClipboardText size={23} weight="fill" />} title="下一步"><ol><li>打开原始页面，确认入口仍有效</li><li>对照身份要求、费用与结算条件</li><li>行动前按本页核验日期再次检查</li></ol></DetailBlock><DetailBlock icon={<ShieldCheck size={23} weight="fill" />} title="官方证据"><p className="source-note">{confidenceLabels[item.confidence]} · {item.freshness_label} · 核验于 {item.last_checked}</p><EvidenceLinks urls={item.evidence_urls} onSourceClick={() => onSourceClick('evidence')} /></DetailBlock></div></article>;
}

function ScoreOverview({ item }: { item: Opportunity }) {
  return <section className="score-overview" aria-label="推荐评分"><div className="score-total"><span>TOP {item.top10_rank}</span><strong>{item.decision_score}</strong><small>/ 100</small></div><div className="score-copy"><h3>为什么进入优先榜</h3><p>{item.top10_reason}</p><div className="score-breakdown">{Object.entries(item.score_breakdown ?? {}).map(([key, value]) => <span key={key}><b>{scoreLabel(key as keyof ScoreBreakdown)}</b>{value}</span>)}</div></div></section>;
}

function ObservationDetail({ item, onSourceClick }: { item: Observation; onSourceClick: (sourceType: string) => void }) {
  return <article className="detail-panel observation-detail" aria-labelledby="detail-title"><div className="detail-header"><div className="detail-title-group"><span className="observation-label">观察项 · 不计入正式库</span><h2 id="detail-title">{item.name}</h2><div className="detail-meta"><span>{domainOf(item.url)}</span><span className="observation-status"><Warning size={14} weight="fill" />{item.status_label}</span><FreshnessBadge item={item} /><span>核验于 {item.last_checked}</span></div></div><div className="detail-actions"><a href={item.url} target="_blank" rel="noreferrer" onClick={() => onSourceClick('primary')}>查看来源页面 <ArrowSquareOut size={17} /></a></div></div><div className="detail-grid observation-grid"><DetailBlock icon={<Warning size={23} weight="fill" />} title="为什么未进入正式库"><p>{item.status_label}。{item.notes}</p></DetailBlock><DetailBlock icon={<ClipboardText size={23} weight="fill" />} title="下一步核验"><p>{item.next_step}</p></DetailBlock><DetailBlock icon={<ShieldCheck size={23} weight="fill" />} title="现有证据"><EvidenceLinks urls={item.evidence_urls} onSourceClick={() => onSourceClick('evidence')} /></DetailBlock><DetailBlock icon={<Flag size={23} weight="fill" />} title="来源记录"><p>{item.source_record_ids.length ? item.source_record_ids.join(' · ') : '未提供来源记录 ID'}</p></DetailBlock></div></article>;
}

function FreshnessBadge({ item }: { item: { freshness: Freshness; freshness_label: string } }) {
  return <span className={`freshness-badge freshness-${item.freshness}`}>{item.freshness_label}</span>;
}

function EvidenceLinks({ urls, onSourceClick }: { urls: string[]; onSourceClick?: () => void }) {
  return <div className="evidence-list">{urls.map((url, index) => <a href={url} target="_blank" rel="noreferrer" key={`${url}-${index}`} onClick={onSourceClick}>{index === 0 ? '主要页面' : domainOf(url)} <ArrowSquareOut size={15} /></a>)}</div>;
}

function FilterSelect({ label, value, onChange, options, optionLabels = {} }: { label: string; value: string; onChange: (value: string) => void; options: string[]; optionLabels?: Record<string, string> }) {
  return <label className="facet-select"><span>{label}</span><div><select value={value} onChange={(event) => onChange(event.target.value)}><option value="">全部</option>{options.map((option) => <option value={option} key={option}>{optionLabels[option] ?? option}</option>)}</select><CaretDown size={13} aria-hidden="true" /></div></label>;
}

function FilterToggle({ icon, title, description, active, onClick, tone = 'blue' }: { icon: React.ReactNode; title: string; description: string; active: boolean; onClick: () => void; tone?: 'blue' | 'green' | 'yellow' }) {
  return <button className={`filter-toggle tone-${tone}`} type="button" onClick={onClick} aria-pressed={active}><span className="filter-icon" aria-hidden="true">{icon}</span><span className="filter-copy"><strong>{title}</strong><small>{description}</small></span><span className={`switch ${active ? 'on' : ''}`} aria-hidden="true"><i /></span></button>;
}

function DetailBlock({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return <section className="detail-block"><div className="detail-block-icon" aria-hidden="true">{icon}</div><div><h3>{title}</h3>{children}</div></section>;
}

'use client';

import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowCounterClockwise,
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
import humanCn from './data/human-cn.json';
import humanGlobal from './data/human-global.json';
import agentCn from './data/agent-cn.json';
import agentGlobal from './data/agent-global.json';

type Category = '真人国内' | '真人国外' | 'Agent 国内' | 'Agent 国外';
type Status = 'open' | 'rolling' | 'closed' | 'waitlist' | 'login_required' | 'unclear';
type Recommendation = 'priority' | 'watch' | 'avoid';
type Confidence = 'A' | 'B' | 'C';
type SortMode = 'default' | 'latest' | 'confidence' | 'name';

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
};

const opportunities = [...humanCn, ...humanGlobal, ...agentCn, ...agentGlobal] as Opportunity[];
const categories: Category[] = ['真人国内', '真人国外', 'Agent 国内', 'Agent 国外'];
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

function isCurrentlyOpen(item: Opportunity) {
  return item.status === 'open' || item.status === 'rolling';
}

function isChinaEligible(item: Opportunity) {
  if (item.category.endsWith('国内')) return true;
  const text = item.china_eligibility;
  const exclusion = /不接受中国|中国不可|排除中国|不支持中国|仅限(?:美国|加拿大|欧洲|英国|澳洲)/;
  return !exclusion.test(text) && /中国|大陆|全球|中文|不限地区|地区限制未/.test(text);
}

function isNoUpfrontFee(item: Opportunity) {
  return /免费|不收费|零押金|零抽成|无前置费用|无需[^，。；]*费/.test(item.fees_payout);
}

function eligibilityLabel(item: Opportunity) {
  if (isChinaEligible(item)) return '可参与';
  if (/不接受中国|中国不可|排除中国|不支持中国/.test(item.china_eligibility)) return '不可参与';
  return '需核验';
}

export default function Home() {
  const [category, setCategory] = useState<Category>('真人国内');
  const [queryDraft, setQueryDraft] = useState('');
  const [query, setQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('default');
  const [openOnly, setOpenOnly] = useState(false);
  const [chinaOnly, setChinaOnly] = useState(false);
  const [freeOnly, setFreeOnly] = useState(false);
  const [aOnly, setAOnly] = useState(false);
  const [selectedId, setSelectedId] = useState('');
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const guideCloseRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (guideOpen) guideCloseRef.current?.focus();
  }, [guideOpen]);

  const categoryCounts = useMemo(() => Object.fromEntries(
    categories.map((item) => [item, opportunities.filter((record) => record.category === item).length]),
  ) as Record<Category, number>, []);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase('zh-CN');
    return opportunities
      .filter((item) => {
        const haystack = Object.values(item).flat().join(' ').toLocaleLowerCase('zh-CN');
        return item.category === category
          && (!normalized || haystack.includes(normalized))
          && (!openOnly || isCurrentlyOpen(item))
          && (!chinaOnly || isChinaEligible(item))
          && (!freeOnly || isNoUpfrontFee(item))
          && (!aOnly || item.confidence === 'A')
          && (!favoritesOnly || favorites.has(item.id));
      })
      .sort((a, b) => {
        if (sortMode === 'latest') return b.last_checked.localeCompare(a.last_checked) || a.name.localeCompare(b.name, 'zh-CN');
        if (sortMode === 'confidence') return confidenceRank[a.confidence] - confidenceRank[b.confidence] || a.name.localeCompare(b.name, 'zh-CN');
        if (sortMode === 'name') return a.name.localeCompare(b.name, 'zh-CN');
        return recommendationRank[a.recommendation] - recommendationRank[b.recommendation]
          || statusRank[a.status] - statusRank[b.status]
          || confidenceRank[a.confidence] - confidenceRank[b.confidence]
          || a.name.localeCompare(b.name, 'zh-CN');
      });
  }, [aOnly, category, chinaOnly, favorites, favoritesOnly, freeOnly, openOnly, query, sortMode]);

  const selected = filtered.find((item) => item.id === selectedId) ?? filtered[0];
  const activeFilterCount = [openOnly, chinaOnly, freeOnly, aOnly].filter(Boolean).length;

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setQuery(queryDraft.trim());
  }

  function clearFilters() {
    setQueryDraft('');
    setQuery('');
    setOpenOnly(false);
    setChinaOnly(false);
    setFreeOnly(false);
    setAOnly(false);
    setFavoritesOnly(false);
  }

  function toggleFavorite(id: string) {
    setFavorites((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-group">
          <a className="brand" href="#workspace" aria-label="机会坐标首页">机会坐标</a>
          <span className="divider" aria-hidden="true" />
          <span className="verified-count"><strong>{opportunities.length}</strong> 条已核验</span>
          <span className="divider optional" aria-hidden="true" />
          <span className="updated-at">更新于 2026-08-24</span>
        </div>

        <form className="global-search" role="search" onSubmit={submitSearch}>
          <MagnifyingGlass size={20} aria-hidden="true" />
          <label className="sr-only" htmlFor="opportunity-search">搜索机会</label>
          <input id="opportunity-search" value={queryDraft} onChange={(event) => setQueryDraft(event.target.value)} placeholder="搜索机会关键词（如：黑客松、补贴、API、鸿蒙）" />
          <button type="submit">搜索</button>
        </form>

        <div className="topbar-actions">
          <button className={favoritesOnly ? 'active' : ''} type="button" onClick={() => setFavoritesOnly((value) => !value)} aria-pressed={favoritesOnly} aria-label={favoritesOnly ? '显示全部机会' : '只显示收藏的机会'}>
            <BookmarkSimple size={20} weight={favoritesOnly ? 'fill' : 'regular'} aria-hidden="true" />
            <span>收藏夹</span>
            {favorites.size > 0 && <em>{favorites.size}</em>}
          </button>
          <button type="button" onClick={() => setGuideOpen(true)} aria-label="打开使用指南"><Question size={20} aria-hidden="true" /><span>使用指南</span></button>
        </div>
      </header>

      <div className="workspace" id="workspace">
        <aside className="sidebar" aria-label="机会筛选">
          <section className="sidebar-section quadrant-section">
            <div className="section-heading"><div><h2>四象限导航</h2><p>选择方向，聚焦探索</p></div></div>
            <div className="quadrant-grid">
              {categories.map((item) => (
                <button className={category === item ? 'active' : ''} type="button" key={item} onClick={() => { setCategory(item); setSelectedId(''); }} aria-pressed={category === item}>
                  <span>{item}</span><strong>{categoryCounts[item]}</strong><small>条</small>
                </button>
              ))}
              <span className="quadrant-center" aria-hidden="true"><Crosshair size={25} weight="bold" /></span>
            </div>
          </section>

          <section className="sidebar-section quick-filter-section">
            <div className="section-heading inline">
              <div><h2>快速筛选</h2></div>
              <button className="clear-button" type="button" onClick={clearFilters} disabled={activeFilterCount === 0 && !query && !favoritesOnly}>清空 <ArrowCounterClockwise size={15} aria-hidden="true" /></button>
            </div>
            <div className="quick-filters">
              <FilterToggle icon={<CheckCircle size={23} weight="duotone" />} title="当前开放" description="机构或活动仍在接受申请" active={openOnly} onClick={() => setOpenOnly((value) => !value)} tone="green" />
              <FilterToggle icon={<GlobeHemisphereEast size={23} weight="duotone" />} title="中国可参与" description="中国个人或团队可申请" active={chinaOnly} onClick={() => setChinaOnly((value) => !value)} />
              <FilterToggle icon={<Tag size={23} weight="duotone" />} title="免费 / 无前置费用" description="公开说明无需报名费或押金" active={freeOnly} onClick={() => setFreeOnly((value) => !value)} tone="yellow" />
              <FilterToggle icon={<ShieldCheck size={23} weight="duotone" />} title="A级证据" description="官方原始页面或权威公告" active={aOnly} onClick={() => setAOnly((value) => !value)} tone="green" />
            </div>
          </section>

          <section className="current-view" aria-label="当前视图">
            <h3>当前视图</h3><span className="view-category">{category}</span>
            <p>{activeFilterCount > 0 ? `已应用 ${activeFilterCount} 个快速筛选` : '未应用快速筛选'}{query ? ` · 关键词“${query}”` : ''}</p>
            <button type="button" onClick={() => setGuideOpen(true)}>查看筛选说明</button>
          </section>
        </aside>

        <section className="content-area" aria-labelledby="list-title">
          <div className="list-toolbar">
            <div className="list-title"><h1 id="list-title">机会列表（{category}）</h1><span>{filtered.length} 条结果</span></div>
            <div className="list-controls">
              <label className="sort-control"><SortAscending size={18} aria-hidden="true" /><span className="sr-only">排序方式</span>
                <select value={sortMode} onChange={(event) => setSortMode(event.target.value as SortMode)}><option value="default">默认排序</option><option value="latest">最近更新</option><option value="confidence">证据等级</option><option value="name">名称排序</option></select><CaretDown size={14} aria-hidden="true" />
              </label>
              <button className="view-icon active" type="button" title="列表视图" aria-label="列表视图"><Rows size={22} weight="bold" /></button>
              <button className="view-icon" type="button" title="网格视图（即将支持）" aria-label="网格视图（即将支持）" disabled><SquaresFour size={22} /></button>
            </div>
          </div>

          <div className="opportunity-table" aria-label={`${category}机会列表`}>
            <div className="table-head" aria-hidden="true"><span>#</span><span>机会名称</span><span>状态</span><span>中国可参与</span><span>证据等级</span><span>更新时间</span><span /></div>
            <div className="table-body">
              {filtered.map((item, index) => {
                const eligibility = eligibilityLabel(item);
                return (
                  <button className={`table-row ${selected?.id === item.id ? 'selected' : ''}`} type="button" key={item.id} onClick={() => setSelectedId(item.id)} aria-label={`查看 ${item.name} 详情`} aria-current={selected?.id === item.id ? 'true' : undefined}>
                    <span className="row-index">{index + 1}</span>
                    <span className="row-name"><strong>{item.name}</strong><small>{displayText(item.opportunity_type)}</small></span>
                    <span className={`row-status status-${item.status}`}><i aria-hidden="true" />{statusLabels[item.status]}</span>
                    <span className={`row-eligibility eligibility-${eligibility === '可参与' ? 'yes' : eligibility === '不可参与' ? 'no' : 'check'}`}>{eligibility === '可参与' && <CheckCircle size={18} weight="bold" aria-hidden="true" />}{eligibility}</span>
                    <span><b className={`grade grade-${item.confidence}`}>{item.confidence} 级</b></span>
                    <span className="row-date">{item.last_checked}</span><span className="row-caret"><CaretRight size={19} aria-hidden="true" /></span>
                  </button>
                );
              })}
            </div>
            {filtered.length === 0 && <div className="empty-state"><MagnifyingGlass size={28} aria-hidden="true" /><strong>没有匹配结果</strong><p>换一个关键词，或清空筛选条件。</p><button type="button" onClick={clearFilters}>恢复当前象限</button></div>}
            {filtered.length > 0 && <div className="table-summary">展示 1–{filtered.length} 条，共 {filtered.length} 条</div>}
          </div>

          {selected && (
            <article className="detail-panel" aria-labelledby="detail-title">
              <div className="detail-header">
                <div className="detail-title-group">
                  <div className="title-with-save"><h2 id="detail-title">{selected.name}</h2><button className={favorites.has(selected.id) ? 'saved' : ''} type="button" title={favorites.has(selected.id) ? '取消收藏' : '加入收藏'} aria-label={favorites.has(selected.id) ? '取消收藏' : '加入收藏'} onClick={() => toggleFavorite(selected.id)}><BookmarkSimple size={24} weight={favorites.has(selected.id) ? 'fill' : 'regular'} /></button></div>
                  <div className="detail-meta"><span>{displayText(selected.opportunity_type)}</span><span className={`row-status status-${selected.status}`}><i aria-hidden="true" />{statusLabels[selected.status]}</span><b className={`grade grade-${selected.confidence}`}>{selected.confidence} 级证据</b></div>
                </div>
                <div className="detail-actions"><a href={selected.url} target="_blank" rel="noreferrer">查看原始页面 <ArrowSquareOut size={17} /></a><button type="button" className={favorites.has(selected.id) ? 'saved' : ''} onClick={() => toggleFavorite(selected.id)}><BookmarkSimple size={18} weight={favorites.has(selected.id) ? 'fill' : 'regular'} />{favorites.has(selected.id) ? '已收藏' : '加入收藏'}</button></div>
              </div>

              <div className="detail-grid">
                <DetailBlock icon={<Flag size={23} weight="fill" />} title="结论"><p>{displayText(selected.current_supply)}</p></DetailBlock>
                <DetailBlock icon={<User size={23} weight="fill" />} title="中国资格"><p>{displayText(selected.china_eligibility)}</p></DetailBlock>
                <DetailBlock icon={<Coins size={23} weight="fill" />} title="费用与收益"><p>{displayText(selected.fees_payout)}</p></DetailBlock>
                <DetailBlock icon={<Warning size={23} weight="fill" />} title="风险"><p>{displayText(selected.notes)}</p></DetailBlock>
                <DetailBlock icon={<ClipboardText size={23} weight="fill" />} title="下一步"><ol><li>打开原始页面，确认入口仍有效</li><li>对照身份要求、费用与结算条件</li><li>行动前按本页核验日期再次检查</li></ol></DetailBlock>
                <DetailBlock icon={<ClipboardText size={23} weight="fill" />} title="官方证据"><p className="source-note">证据等级：{confidenceLabels[selected.confidence]}</p><div className="evidence-list">{selected.evidence_urls.map((url, index) => <a href={url} target="_blank" rel="noreferrer" key={url}>{index === 0 ? '官方页面' : domainOf(url)} <ArrowSquareOut size={15} /></a>)}</div></DetailBlock>
              </div>
            </article>
          )}
          <p className="legal-note">提示：机会信息来自公开渠道与官方公告，均已人工核验，仅供信息参考，不构成任何投资或收益承诺。</p>
        </section>
      </div>

      {guideOpen && (
        <div className="guide-backdrop" role="presentation" onMouseDown={() => setGuideOpen(false)}>
          <section className="guide-dialog" role="dialog" aria-modal="true" aria-labelledby="guide-title" onMouseDown={(event) => event.stopPropagation()} onKeyDown={(event) => { if (event.key === 'Escape') setGuideOpen(false); }}>
            <button ref={guideCloseRef} className="guide-close" type="button" aria-label="关闭使用指南" onClick={() => setGuideOpen(false)}><X size={22} /></button>
            <span className="guide-kicker">EVIDENCE FIRST</span><h2 id="guide-title">怎样使用机会坐标</h2>
            <div className="guide-steps"><div><strong>1</strong><p><b>先选象限</b><br />区分真人或 Agent、国内或国外机会。</p></div><div><strong>2</strong><p><b>再看证据</b><br />A 级正文证据最完整，B/C 级需要额外核验。</p></div><div><strong>3</strong><p><b>行动前回源</b><br />开放状态、资格、费用和结算规则都可能变化。</p></div></div>
            <button className="guide-confirm" type="button" onClick={() => setGuideOpen(false)}>开始探索</button>
          </section>
        </div>
      )}
    </main>
  );
}

function FilterToggle({ icon, title, description, active, onClick, tone = 'blue' }: { icon: React.ReactNode; title: string; description: string; active: boolean; onClick: () => void; tone?: 'blue' | 'green' | 'yellow' }) {
  return <button className={`filter-toggle tone-${tone}`} type="button" onClick={onClick} aria-pressed={active}><span className="filter-icon" aria-hidden="true">{icon}</span><span className="filter-copy"><strong>{title}</strong><small>{description}</small></span><span className={`switch ${active ? 'on' : ''}`} aria-hidden="true"><i /></span></button>;
}

function DetailBlock({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return <section className="detail-block"><div className="detail-block-icon" aria-hidden="true">{icon}</div><div><h3>{title}</h3>{children}</div></section>;
}

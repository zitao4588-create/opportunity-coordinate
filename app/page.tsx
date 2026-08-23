'use client';

import { useEffect, useMemo, useState } from 'react';
import humanCn from './data/human-cn.json';
import humanGlobal from './data/human-global.json';
import agentCn from './data/agent-cn.json';
import agentGlobal from './data/agent-global.json';

type Category = '真人国内' | '真人国外' | 'Agent 国内' | 'Agent 国外';
type Status = 'open' | 'rolling' | 'closed' | 'waitlist' | 'login_required' | 'unclear';
type Recommendation = 'priority' | 'watch' | 'avoid';
type Confidence = 'A' | 'B' | 'C';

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

const opportunities = [
  ...humanCn,
  ...humanGlobal,
  ...agentCn,
  ...agentGlobal,
] as Opportunity[];

const categories = ['全部', '真人国内', '真人国外', 'Agent 国内', 'Agent 国外'] as const;
const statusOrder: Status[] = ['open', 'rolling', 'waitlist', 'login_required', 'unclear', 'closed'];
const statusLabels: Record<Status, string> = {
  open: '当前开放',
  rolling: '常驻开放',
  closed: '已结束',
  waitlist: '候补中',
  login_required: '需登录核验',
  unclear: '状态不明',
};
const recommendationLabels: Record<Recommendation, string> = {
  priority: '优先看',
  watch: '继续观察',
  avoid: '暂不投入',
};
const confidenceLabels: Record<Confidence, string> = {
  A: '官网正文已读',
  B: '官网入口已核',
  C: '证据仍偏弱',
};

function displayText(value: string) {
  return value === 'not_found' ? '官网未找到' : value;
}

function domainOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '原始证据';
  }
}

export default function Home() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<(typeof categories)[number]>('全部');
  const [status, setStatus] = useState<'全部' | Status>('全部');
  const [recommendation, setRecommendation] = useState<'全部' | Recommendation>('全部');
  const [visibleCount, setVisibleCount] = useState(24);

  const counts = useMemo(() => ({
    live: opportunities.filter((item) => item.status === 'open' || item.status === 'rolling').length,
    priority: opportunities.filter((item) => item.recommendation === 'priority').length,
    aGrade: opportunities.filter((item) => item.confidence === 'A').length,
  }), []);

  const categoryCounts = useMemo(() => Object.fromEntries(
    categories.slice(1).map((item) => [item, opportunities.filter((record) => record.category === item).length]),
  ) as Record<Category, number>, []);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase('zh-CN');
    const recommendationRank: Record<Recommendation, number> = { priority: 0, watch: 1, avoid: 2 };
    return opportunities
      .filter((item) => {
        const matchesCategory = category === '全部' || item.category === category;
        const matchesStatus = status === '全部' || item.status === status;
        const matchesRecommendation = recommendation === '全部' || item.recommendation === recommendation;
        const haystack = Object.values(item).flat().join(' ').toLocaleLowerCase('zh-CN');
        return matchesCategory && matchesStatus && matchesRecommendation && (!normalized || haystack.includes(normalized));
      })
      .sort((a, b) => (
        recommendationRank[a.recommendation] - recommendationRank[b.recommendation]
        || statusOrder.indexOf(a.status) - statusOrder.indexOf(b.status)
        || a.confidence.localeCompare(b.confidence)
        || a.name.localeCompare(b.name, 'zh-CN')
      ));
  }, [category, query, recommendation, status]);

  useEffect(() => setVisibleCount(24), [category, query, recommendation, status]);

  const visible = filtered.slice(0, visibleCount);

  function resetFilters() {
    setQuery('');
    setCategory('全部');
    setStatus('全部');
    setRecommendation('全部');
  }

  return (
    <main>
      <header className="site-header">
        <a className="brand" href="#top" aria-label="机会坐标首页">
          <span className="brand-mark" aria-hidden="true"><span /></span>
          <span>机会坐标</span>
        </a>
        <nav aria-label="页面导航"><a href="#catalog">机会库</a><a href="#method">核验方法</a></nav>
        <span className="checked-at">检查日期 2026.08.24</span>
      </header>

      <section className="hero" id="top">
        <div className="hero-copy">
          <p className="eyebrow">EVIDENCE-FIRST OPPORTUNITY MAP</p>
          <h1>别只收藏机会，<br />先确认它真的存在。</h1>
          <p className="hero-note">全网收集的 136 个工作、接单、比赛与 Agent 市场，逐条回到官网核验。不把宣传收入当收益，也不把历史活动写成正在开放。</p>
          <a className="hero-link" href="#catalog">开始筛选 <span aria-hidden="true">↓</span></a>
        </div>
        <div className="hero-stats" aria-label="核验概况">
          <div><strong>136</strong><span>全部已检查</span></div>
          <div><strong>{counts.live}</strong><span>开放或常驻</span></div>
          <div><strong>{counts.aGrade}</strong><span>A 级证据</span></div>
          <div><strong>{counts.priority}</strong><span>建议优先看</span></div>
        </div>
      </section>

      <section className="quadrants" aria-label="四象限数量">
        {(categories.slice(1) as readonly Category[]).map((item, index) => (
          <button key={item} type="button" onClick={() => { setCategory(item); document.querySelector('#catalog')?.scrollIntoView(); }}>
            <span>0{index + 1}</span><strong>{item}</strong><em>{categoryCounts[item]} 条</em>
          </button>
        ))}
      </section>

      <section className="catalog" id="catalog" aria-labelledby="catalog-title">
        <div className="catalog-heading">
          <div><p className="section-kicker">ALL 136 · VERIFIED</p><h2 id="catalog-title">完整机会库</h2></div>
          <p>默认把当前开放、证据强、行动价值高的条目排在前面。每条都保留资格、费用、自动化接口与风险说明。</p>
        </div>

        <div className="filters" aria-label="机会筛选器">
          <label className="search-box"><span>搜索</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="平台、资格、费用或风险" /></label>
          <label className="select-box"><span>状态</span><select value={status} onChange={(event) => setStatus(event.target.value as '全部' | Status)}><option value="全部">全部状态</option>{statusOrder.map((item) => <option value={item} key={item}>{statusLabels[item]}</option>)}</select></label>
          <label className="select-box"><span>建议</span><select value={recommendation} onChange={(event) => setRecommendation(event.target.value as '全部' | Recommendation)}><option value="全部">全部建议</option><option value="priority">优先看</option><option value="watch">继续观察</option><option value="avoid">暂不投入</option></select></label>
        </div>

        <div className="category-tabs" aria-label="按类别筛选">
          {categories.map((item) => <button className={category === item ? 'active' : ''} key={item} onClick={() => setCategory(item)} type="button">{item}{item !== '全部' && <small>{categoryCounts[item]}</small>}</button>)}
        </div>

        <div className="results-meta">
          <span>找到 <strong>{filtered.length}</strong> 条 · 当前显示 {Math.min(visibleCount, filtered.length)} 条</span>
          <button type="button" onClick={resetFilters}>清空筛选</button>
        </div>

        <div className="opportunity-grid">
          {visible.map((item) => (
            <article className={`opportunity-card rec-${item.recommendation}`} key={item.id}>
              <div className="card-topline">
                <span className="category-label">{item.category}</span>
                <span className={`status status-${item.status}`}>{statusLabels[item.status]}</span>
              </div>
              <div className="card-title-row">
                <div><span className={`recommendation recommendation-${item.recommendation}`}>{recommendationLabels[item.recommendation]}</span><h3>{item.name}</h3></div>
                <span className={`confidence confidence-${item.confidence}`} title={confidenceLabels[item.confidence]}>{item.confidence}</span>
              </div>
              <p className="opportunity-type">{displayText(item.opportunity_type)}</p>
              <p className="supply">{displayText(item.current_supply)}</p>
              <dl className="quick-facts">
                <div><dt>中国资格</dt><dd>{displayText(item.china_eligibility)}</dd></div>
                <div><dt>费用与收益</dt><dd>{displayText(item.fees_payout)}</dd></div>
              </dl>
              <details>
                <summary>展开完整核验</summary>
                <dl className="detail-list">
                  <div><dt>身份要求</dt><dd>{displayText(item.identity_requirements)}</dd></div>
                  <div><dt>AI 规则</dt><dd>{displayText(item.ai_policy)}</dd></div>
                  <div><dt>自动化/API</dt><dd>{displayText(item.automation_api)}</dd></div>
                  <div><dt>核验备注</dt><dd>{displayText(item.notes)}</dd></div>
                </dl>
              </details>
              <div className="card-footer">
                <span title={confidenceLabels[item.confidence]}>{item.id} · {confidenceLabels[item.confidence]}</span>
                <div className="evidence-links">
                  {item.evidence_urls.slice(0, 2).map((url, index) => <a key={url} href={url} target="_blank" rel="noreferrer">{index === 0 ? '官网' : domainOf(url)} ↗</a>)}
                </div>
              </div>
            </article>
          ))}
        </div>

        {filtered.length === 0 && <div className="empty-state"><strong>没有匹配结果</strong><span>换一个关键词，或清空筛选条件。</span><button type="button" onClick={resetFilters}>恢复全部 136 条</button></div>}
        {visibleCount < filtered.length && <button className="load-more" type="button" onClick={() => setVisibleCount((count) => count + 24)}>再显示 {Math.min(24, filtered.length - visibleCount)} 条</button>}
      </section>

      <section className="method" id="method" aria-labelledby="method-title">
        <div><p className="section-kicker">READ BEFORE ACTION</p><h2 id="method-title">这不是“赚钱榜单”</h2></div>
        <div className="method-grid">
          <article><span>A / B / C</span><h3>证据等级</h3><p>A 为官网正文已读；B 为官网入口与方向确认、细节仍需补核；C 表示当前证据偏弱。</p></article>
          <article><span>OPEN ≠ ELIGIBLE</span><h3>开放不等于可参加</h3><p>中国资格、KYC、税务、提现、时区和企业主体要求，必须在行动前再次检查。</p></article>
          <article><span>READ-ONLY</span><h3>本轮没有代你操作</h3><p>没有注册、报名、投标、连接钱包或发布作品。外部写操作仍需针对具体机会单独确认。</p></article>
        </div>
      </section>

      <footer><span>机会坐标 · 136 条公开信息核验</span><span>信息会变化，行动前请再次打开原始证据</span></footer>
    </main>
  );
}

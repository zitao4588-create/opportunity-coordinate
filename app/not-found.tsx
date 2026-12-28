import { Search } from 'lucide-react';
import ArchiveNav from './components/ArchiveNav';

export const metadata = { title: '没有找到这个页面｜机会坐标', robots: { index: false, follow: true } };

export default function NotFoundPage() {
  return (
    <main className="archive-page missing-root">
      <div className="archive-container">
        <ArchiveNav />
        <section className="missing-page">
          <span className="missing-code" aria-hidden="true">404</span>
          <h1>没有找到这个页面</h1>
          <p>链接可能已失效。试试搜索机会库。</p>
          <form action="/radar" method="get" role="search" className="missing-search">
            <input type="search" name="q" aria-label="搜索机会库" placeholder="平台名称或关键词" autoComplete="off" />
            <button type="submit" className="cta-primary btn-press">
              <Search size={17} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
              搜索
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}

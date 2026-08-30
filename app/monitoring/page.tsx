import type { CSSProperties, Metadata } from 'react';
import Link from 'next/link';
import monitoringSources from '../../config/monitoring-sources.json';
import snapshot from '../../public/data/monitoring/latest.json';

export const metadata: Metadata = {
  title: '数据健康｜机会坐标',
  description: '机会坐标公开数据快照的新鲜度、四象限覆盖与最近只读复核状态。',
  alternates: { canonical: '/monitoring' },
};

const freshnessLabels: Record<string, string> = {
  新鲜: '30 天内',
  待复核: '31–60 天',
  已陈旧: '超过 60 天',
};

const statusLabels: Record<string, string> = {
  reachable: '可达',
  access_restricted: '访问受限',
  missing: '页面缺失',
  rate_limited: '限流',
  http_error: 'HTTP 异常',
  read_error: '读取失败',
  queued: '待复核',
};

function formatSnapshotDate(value: string) {
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(value));
}

function share(value: number, total: number) {
  return total ? value / total : 0;
}

function BarRow({ label, value, total, note, tone = 'blue' }: { label: string; value: number; total: number; note?: string; tone?: string }) {
  const rate = share(value, total);
  const style = { '--monitor-width': `${Math.max(value ? 2 : 0, rate * 100)}%` } as CSSProperties;
  return (
    <div className="monitor-bar-row">
      <div><strong>{label}</strong><span>{note}</span></div>
      <div className="monitor-bar-track" aria-hidden="true"><i className={`tone-${tone}`} style={style} /></div>
      <b>{value}<small>{Math.round(rate * 100)}%</small></b>
    </div>
  );
}

export default function MonitoringPage() {
  const total = snapshot.population.unique_total;
  const reviewed = snapshot.review.reviewed_count;
  const queue = snapshot.review.full_queue_size;
  const reachable = snapshot.review.statuses.reachable ?? 0;
  const unverified = Math.max(0, reviewed - reachable);

  return (
    <main className="monitor-page">
      <header className="monitor-header">
        <Link href="/" aria-label="返回机会坐标">机会坐标</Link>
        <div><span>DATA HEALTH</span><strong>数据健康</strong></div>
        <Link className="monitor-back" href="/">返回机会库</Link>
      </header>

      <section className="monitor-hero">
        <div>
          <span className="monitor-kicker">PUBLISHED SNAPSHOT · {snapshot.data_version}</span>
          <h1>这份机会地图，<br />现在有多可信？</h1>
          <p>集中查看覆盖量、新鲜度、证据结构与最近一轮只读可达性复核。读取失败只进入复核队列，不会自动把机会标成关闭。</p>
        </div>
        <dl className="monitor-snapshot-meta">
          <div><dt>快照时间</dt><dd>{formatSnapshotDate(snapshot.snapshot_at)}</dd></div>
          <div><dt>复核节奏</dt><dd>{snapshot.review.schedule}</dd></div>
          <div><dt>数据形态</dt><dd>公开发布快照，非实时连接</dd></div>
        </dl>
      </section>

      <section className="monitor-metrics" aria-label="关键数据指标">
        <article><span>公开记录</span><strong>{total}</strong><p>{snapshot.population.formal} 正式核验 + {snapshot.population.watchlist} 观察项</p></article>
        <article><span>当前新鲜</span><strong>{snapshot.freshness.新鲜 ?? 0}</strong><p>按 30 天阈值计算，占 {Math.round(share(snapshot.freshness.新鲜 ?? 0, total) * 100)}%</p></article>
        <article><span>本轮复核队列</span><strong>{queue}</strong><p>精选固定覆盖 + 四周稳定轮换</p></article>
        <article><span>最近抽检</span><strong>{reviewed}</strong><p>{reachable} 可达 · {unverified} 未完成正文核验</p></article>
        <article><span>内容变化</span><strong>{snapshot.review.changed}</strong><p>仅比较已获得正文哈希的复核项</p></article>
      </section>

      <section className="monitor-source-panel" aria-label="监控来源接入状态">
        <header><div><span>MONITORING STACK</span><h2>监控来源接入状态</h2></div><small>数据健康、搜索表现、访客行为分开核验</small></header>
        <div className="monitor-source-grid">
          {monitoringSources.sources.map((source) => (
            <article key={source.id}>
              <div><strong>{source.label}</strong><span className={`source-state state-${source.status}`}>{source.status_label}</span></div>
              <p>{source.note}</p>
              <small>{source.next_action}</small>
            </article>
          ))}
        </div>
      </section>

      <section className="monitor-grid">
        <article className="monitor-panel">
          <header><div><span>FRESHNESS</span><h2>新鲜度分布</h2></div><small>{total} 条记录</small></header>
          <div className="monitor-bars">
            {Object.entries(snapshot.freshness).map(([label, value]) => (
              <BarRow key={label} label={label} note={freshnessLabels[label]} value={value} total={total} tone={label === '新鲜' ? 'green' : label === '待复核' ? 'yellow' : 'red'} />
            ))}
          </div>
        </article>

        <article className="monitor-panel">
          <header><div><span>COVERAGE</span><h2>四象限覆盖</h2></div><small>正式库 + 观察区</small></header>
          <div className="monitor-bars">
            {Object.entries(snapshot.quadrants).map(([label, value]) => (
              <BarRow key={label} label={label} value={value} total={total} tone={label.includes('Agent') ? 'purple' : 'blue'} />
            ))}
          </div>
        </article>

        <article className="monitor-panel monitor-review-panel">
          <header><div><span>REVIEW PULSE</span><h2>最近只读复核</h2></div><small>{reviewed}/{queue} 条 · {snapshot.review.rotation_bucket ?? '轮换未记录'}</small></header>
          <div className="monitor-bars">
            {Object.entries(snapshot.review.statuses).map(([label, value]) => (
              <BarRow key={label} label={statusLabels[label] ?? label} value={value} total={Math.max(1, reviewed)} tone={label === 'reachable' ? 'green' : label === 'access_restricted' ? 'yellow' : 'red'} />
            ))}
          </div>
          {snapshot.review.limited && <p className="monitor-caveat">最近一次是 {reviewed} 条联网烟雾抽检，并非 {queue} 条队列全量结果；比例不可外推为全库可达率。</p>}
          {!snapshot.review.limited && unverified > 0 && <p className="monitor-caveat">本轮已执行完整队列，但有 {unverified} 条因访问限制、限流、页面缺失或读取失败未完成正文核验；这些状态不等于机会关闭。</p>}
        </article>
      </section>

      <section className="monitor-table-panel">
        <header><div><span>LAST CHECK</span><h2>最近抽检明细</h2></div><small>不公开正文哈希、Cookie 或身份信息</small></header>
        <div className="monitor-table-wrap">
          <table>
            <thead><tr><th>机会</th><th>象限</th><th>证据层</th><th>读取结果</th><th>HTTP</th></tr></thead>
            <tbody>
              {snapshot.review.items.map((item) => (
                <tr key={item.id}>
                  <td><strong>{item.name}</strong><small>{item.id}</small></td>
                  <td>{item.category}</td>
                  <td>{item.collection}</td>
                  <td><span className={`monitor-status status-${item.review_status}`}>{statusLabels[item.review_status] ?? item.review_status}</span></td>
                  <td>{item.http_status ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="monitor-method">
        <div><span>01</span><p><strong>公开快照，不伪装实时</strong>页面显示的是最近一次已验证并部署的数据版本。</p></div>
        <div><span>02</span><p><strong>读取失败不改业务结论</strong>403、限流或网络错误只影响复核状态，不自动关闭机会。</p></div>
        <div><span>03</span><p><strong>匿名事件使用白名单</strong>如启用访问分析，只发送操作类型、固定枚举和结果数；不发送搜索词、邮箱、账号或完整来源 URL。</p></div>
      </section>

      <footer className="monitor-footer">
        <p>{snapshot.source.note}</p>
        <span>来源：{snapshot.source.manifest} · {snapshot.source.monitoring_snapshot}</span>
      </footer>
    </main>
  );
}

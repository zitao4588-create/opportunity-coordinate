import { profiles } from '../lib/participation-data.mjs';

// Only reorder already eligible records. Never promote a reserve to fill a quota.
export function readingOrder(rows) {
  const remaining = rows.map(row => ({...row, ...profiles.get(row.id)}));
  const ordered = [];
  while (remaining.length) {
    const recent = ordered.slice(-5);
    const fits = (r) => recent.filter(x => x.role === r.role).length < 2
      && !recent.some(x => x.brand === r.brand)
      && recent.filter(x => x.mode === r.mode).length < 2;
    const pool = remaining.filter(fits);
    const options = pool.length ? pool : remaining;
    const compare = (a,b) => b.tier - a.tier || b.score - a.score ||
      b.checked.localeCompare(a.checked) || a.id.localeCompare(b.id);
    const best = [...remaining].sort(compare)[0];
    const starter = ordered.length === 0
      ? options.filter(x => x.tags?.includes('小白友好') && x.tier >= 3)
      : ordered.length === 5 && !ordered.some(x => x.tags?.includes('小白友好'))
        ? options.filter(x => x.tags?.includes('小白友好')) : [];
    const next = (starter.length ? starter : options).sort(compare)[0];
    next.reason = next === best ? '受众范围、参与条件与核对日期' : starter.length ? '优先展示低门槛入门路径' : '分散同一人群、收入方式或品牌';
    next.compared = best.id;
    ordered.push(next);
    remaining.splice(remaining.indexOf(next), 1);
  }
  return ordered;
}

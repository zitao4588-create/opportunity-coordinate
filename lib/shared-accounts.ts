import type { FieldSource, Opportunity } from './opportunity-schema.ts';
import { matchesSearch, opportunitySearchParts } from './radar-state.ts';

export type SharedAccount = { author: string; href: string; count: number };

// Link to an existing search only when it returns exactly the projects in
// one dated account. A shared help centre or a repeated author isn't enough.
export function sharedAccounts(catalog: Opportunity[]) {
  const groups = new Map<string, { source: FieldSource; ids: Set<string>; personal: boolean }>();
  const available = catalog.filter(item => item.recommendation !== 'avoid');
  for (const row of available) {
    for (const source of row.field_review?.sources ?? []) {
      if (!source.date || !source.disclosure || source.kind === '规则' || source.kind === '公告') continue;
      const group = groups.get(source.url) ?? { source, ids: new Set<string>(), personal: false };
      group.ids.add(row.id);
      if (source.kind === '亲历' || source.kind === '受阻') group.personal = true;
      groups.set(source.url, group);
    }
  }
  const result = new Map<string, SharedAccount>();
  for (const { source, ids, personal } of groups.values()) {
    if (ids.size < 2 || !personal) continue;
    const author = source.by.split(' · ')[0].trim();
    if (author.length < 2 || author.length > 40) continue;
    const found = available.filter(item => matchesSearch(opportunitySearchParts(item), author));
    if (found.length !== ids.size || found.some(row => !ids.has(row.id))) continue;
    const href = '/radar?view=all&q=' + encodeURIComponent(author);
    for (const id of ids) {
      if ((result.get(id)?.count ?? 0) < ids.size) result.set(id, { author, href, count: ids.size });
    }
  }
  return result;
}

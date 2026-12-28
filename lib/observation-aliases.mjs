// Keep the original audit rows. Selected old links must still open the surviving
// entry when an observation duplicates a reviewed channel or an earlier lead.
export const observationAliases = new Map([
  ['OBS-168', { id: 'AUD-HG-016', view: 'human' }],
  ['OBS-176', { id: 'AUD-HG-017', view: 'human' }],
  ['OBS-172', { id: 'OBS-010', view: 'watchlist' }],
]);

const nameKey = record => record.name.replace(/\s/g, '').toLowerCase();

export function distinctObservations(watchlist, library) {
  const leads = new Map(watchlist.map(row => [row.id, row]));
  if (leads.size !== watchlist.length) throw new Error('Duplicate observation ID before merging sources');
  const catalog = new Map(library.map(row => [row.id, row]));
  for (const [old, target] of observationAliases) {
    const row = leads.get(old);
    if (!row) continue;
    const source = target.view === 'human' ? catalog : leads;
    const primary = source.get(target.id);
    if (!primary || observationAliases.has(target.id) ||
        row.category !== '真人国外' || row.category !== primary.category ||
        nameKey(row) !== nameKey(primary) || new URL(row.url).href !== new URL(primary.url).href) {
      throw new Error('Review changed observation alias ' + old);
    }
    const ids = [...new Set([...(primary.source_record_ids ?? []), ...row.source_record_ids])];
    if (target.view === 'watchlist') {
      leads.set(target.id, {
        ...primary,
        source_record_ids: ids,
        evidence_urls: [...new Set([...primary.evidence_urls, ...row.evidence_urls])],
      });
    } else {
      // The in-memory record is shared by the library and its featured/index slice.
      primary.source_record_ids = ids;
    }
    leads.delete(old);
  }
  return [...leads.values()];
}

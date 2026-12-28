import { shanghaiDate, withinWindow, type Manifest, type Opportunity } from './opportunity-schema.ts';

// The source snapshot is shared across server requests. Derive a new public
// view without mutating it, including when a deadline passes between builds.
export function currentRows(rows: Opportunity[], day = shanghaiDate()) {
  return rows.filter(row => withinWindow(row, day)).map(row => {
    const age = Math.floor((Date.parse(day) - Date.parse(row.last_checked)) / 86400000);
    if (age <= 30 || !Number.isFinite(age)) return row;
    const fresh = { ...row };
    delete fresh.spotlight_order;
    delete fresh.alert_order;
    if (fresh.recommendation === 'priority') fresh.recommendation = 'watch';
    fresh.freshness = age <= 60 ? 'due' : 'stale';
    fresh.freshness_label = age <= 60 ? '待复核' : '已陈旧';
    if (fresh.lifecycle_stage === 'S1') {
      fresh.lifecycle_stage = 'pending_review';
      fresh.lifecycle_reason = 'pending_live_verification';
      fresh.top10_rank = null;
    }
    return fresh;
  });
}

export function visibleCatalog(source: Manifest, library: Opportunity[], radar: Opportunity[], day = shanghaiDate()) {
  const opportunities = currentRows(library, day);
  const agentRadar = currentRows(radar, day);
  const spotlight = opportunities.filter(row => row.spotlight_order && row.field_review && row.recommendation !== 'avoid')
    .sort((a, b) => a.spotlight_order! - b.spotlight_order!);
  const riskSpotlight = opportunities.filter(row => row.alert_order && row.field_review && row.recommendation === 'avoid')
    .sort((a, b) => a.alert_order! - b.alert_order!);
  const top10 = agentRadar.filter(row => row.top10_rank)
    .sort((a,b) => a.top10_rank! - b.top10_rank!);
  const manifest = structuredClone(source);
  const { counts, totals } = manifest;
  for (const row of library) {
    if (withinWindow(row, day)) continue;
    counts.library[row.category]--;
    if (row.recommendation === 'avoid') {
      counts.risks[row.category]--;
      totals.risks--;
    } else {
      counts.opportunities[row.category]--;
      totals.opportunities--;
    }
  }
  totals.featured = spotlight.length;
  totals.library = opportunities.length;
  totals.agent_radar = agentRadar.length;
  totals.human = opportunities.length - agentRadar.length;
  totals.top10 = top10.length;
  const stages = totals.lifecycle;
  for (const key of ['S1','S2','S3','pending_review'] as const) {
    stages[key] = agentRadar.filter(row => row.lifecycle_stage === key && row.money_direction === 'income').length;
  }
  stages.S5 = agentRadar.filter(row => row.lifecycle_stage === 'S5').length;
  stages.spend = agentRadar.filter(row => row.money_direction === 'spend').length;
  stages.ended = agentRadar.filter(row => row.lifecycle_stage === 'S5' && row.lifecycle_reason === 'campaign_ended').length;
  stages.pitfall = agentRadar.filter(row => row.money_direction === 'spend' ||
    (row.lifecycle_stage === 'S5' && row.lifecycle_reason !== 'campaign_ended')).length;
  stages.watch_all = stages.S2 + stages.S3 + stages.pending_review;
  counts.agent_radar.lifecycle = { ...stages };
  counts.agent_radar.paradigm = {};
  for (const category of ['Agent 国内','Agent 国外'] as const) {
    counts.agent_radar.region[category] = agentRadar.filter(row => row.category === category).length;
  }
  for (const row of agentRadar) {
    const key = row.monetization_paradigm;
    if (key) counts.agent_radar.paradigm[key] = (counts.agent_radar.paradigm[key] ?? 0) + 1;
  }
  return { opportunities, agentRadar, spotlight, riskSpotlight, top10, manifest };
}

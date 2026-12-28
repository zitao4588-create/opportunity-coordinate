import { checkSelection, publicGuides, screenedInput, selectionTotals } from './screening.mjs';
import { reviewCases } from './verified-cases.mjs';
import { isDeepStrictEqual } from 'node:util';
import { ALLOWED_LIVE_UPDATE_KEYS, ALLOWED_PUBLIC_RECORD_KEYS, publicFields } from './public-record.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveReviews } from './field-reviews.mjs';
import { buildTop10, computeContentHash, isTop10Eligible, isValidIsoDate, supportsPriority } from './build-site-data.mjs';

const siteRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const defaultPublicRoot = path.join(siteRoot, 'public/data');
const defaultConfigPath = path.join(siteRoot, 'config/monitoring-review-decisions.json');

const categories = {
  '真人国内': 'human-cn',
  '真人国外': 'human-global',
  'Agent 国内': 'agent-cn',
  'Agent 国外': 'agent-global',
};

const VALID_LIFECYCLE = new Set(['S1', 'S2', 'S3', 'S5', 'pending_review']);
const VALID_MONEY_DIRECTION = new Set(['income', 'spend']);

function readJson(targetPath) {
  return JSON.parse(fs.readFileSync(targetPath, 'utf8'));
}

export function validateSiteData({
  publicRoot = defaultPublicRoot,
  decisionsPath = defaultConfigPath,
} = {}) {
  const errors = [];
  const manifest = readJson(path.join(publicRoot, 'manifest.json'));
  let screening;
  let publishedGuides;
  const referenceDate = manifest.reference_date || String(manifest.generated_at ?? '').slice(0, 10);

  if (!isValidIsoDate(referenceDate)) {
    errors.push(`manifest: invalid reference_date ${referenceDate}`);
  }
  if (!manifest.content_hash || typeof manifest.content_hash !== 'string') {
    errors.push('manifest: missing content_hash');
  }

  const viewRecords = {};
  for (const view of ['library', 'featured', 'index', 'watchlist']) {
    const records = [];
    for (const [expectedCategory, slug] of Object.entries(categories)) {
      const slice = readJson(path.join(publicRoot, view, `${slug}.json`));
      if (!Array.isArray(slice)) {
        errors.push(`${view}/${slug}.json: must be array`);
        continue;
      }
      for (const item of slice) {
        if (item.category !== expectedCategory) {
          errors.push(`${view}/${slug}.json: item ${item.id} has wrong category ${item.category}`);
        }
        records.push(item);
      }
    }
    viewRecords[view] = records;
  }

  const agentRadar = readJson(path.join(publicRoot, 'agent-radar.json'));
  const top10 = readJson(path.join(publicRoot, 'top10.json'));

  if (!Array.isArray(agentRadar)) errors.push('agent-radar.json: must be array');
  if (!Array.isArray(top10)) errors.push('top10.json: must be array');

  // Global case-insensitive ID uniqueness across library and watchlist
  const seenLibraryIds = new Set();
  for (const item of viewRecords.library) {
    if (!item.id || !item.name || !item.url || !item.category) {
      errors.push(`library: missing required identity field on ${item.id}`);
    }
    const lowerId = String(item.id ?? '').toLowerCase();
    if (seenLibraryIds.has(lowerId)) {
      errors.push(`library: duplicate case-insensitive id ${item.id}`);
    }
    seenLibraryIds.add(lowerId);

    if (!isValidIsoDate(item.last_checked)) {
      errors.push(`${item.id}: invalid last_checked ${item.last_checked}`);
    } else if (isValidIsoDate(referenceDate) && item.last_checked > referenceDate) {
      errors.push(`${item.id}: future last_checked ${item.last_checked} > ${referenceDate}`);
    }
    if (!Array.isArray(item.evidence_urls) || item.evidence_urls.length === 0) {
      errors.push(`${item.id}: missing evidence_urls`);
    }
    if (!item.facet_type || !item.income_model || !item.china_access || !item.fee_model || !item.automation_level) {
      errors.push(`${item.id}: missing decision facet`);
    }
    if (item.recommendation === 'priority' && !supportsPriority(item)) {
      errors.push(`${item.id}: insufficient eligibility, access or rules evidence for priority`);
    }
    if (['dead_or_closed', 'link_missing'].includes(item.access_result) && item.reachable !== 'no') {
      errors.push(`${item.id}: an unavailable entry cannot be marked reachable`);
    }
  }

  const seenWatchIds = new Set();
  for (const item of viewRecords.watchlist) {
    if (!item.id || !item.name || !item.url || !item.category) {
      errors.push(`watchlist: missing required identity field on ${item.id}`);
    }
    const lowerId = String(item.id ?? '').toLowerCase();
    if (seenWatchIds.has(lowerId) || seenLibraryIds.has(lowerId)) {
      errors.push(`watchlist: duplicate id ${item.id}`);
    }
    seenWatchIds.add(lowerId);
    if (!isValidIsoDate(item.last_checked)) {
      errors.push(`${item.id}: invalid last_checked ${item.last_checked}`);
    }
  }

  for (const item of [...viewRecords.library, ...viewRecords.watchlist]) {
    for (const key of Object.keys(item)) {
      if (!ALLOWED_PUBLIC_RECORD_KEYS.has(key)) errors.push(item.id + ': unapproved public field ' + key);
    }
    if (item.source_record_ids !== undefined) {
      if (!Array.isArray(item.source_record_ids) || item.source_record_ids.some((entry) => typeof entry !== 'string')) {
        errors.push(item.id + ': invalid source_record_ids');
      }
    }
    for (const key of publicFields) {
      if (/^\s*(?:\{|\[|[a-z]+_\w+(?:；|$))/.test(item[key] ?? '')) errors.push(item.id + ': raw ' + key);
    }
    for (const url of [item.url,...(item.evidence_urls ?? [])]) {
      if (!URL.canParse(url) || !['http:', 'https:'].includes(new URL(url).protocol)) errors.push(item.id + ': invalid URL');
    }
    for (const key of ['access_checked_at','last_checked','policy_checked_at']) {
      if (item[key] != null && (!isValidIsoDate(item[key]) || item[key] > referenceDate)) errors.push(item.id + ': invalid date ' + key);
    }
    if (item.related_library_id && !seenLibraryIds.has(item.related_library_id.toLowerCase())) errors.push(item.id + ': broken relation');
  }

  try {
    const cases = readJson(path.join(publicRoot, 'verified-cases.json'));
    const source = readJson(path.join(siteRoot, 'app/data/verified-cases.json'));
    if (!isDeepStrictEqual(cases, source) || cases.length !== manifest.counts.verified_cases) errors.push('Case data mismatch');
    const levels = reviewCases(cases, viewRecords.library, referenceDate);
    for (const item of [...Object.values(viewRecords).flat(), ...agentRadar, ...top10]) {
      const level = levels.get(item.id);
      if (!Number.isInteger(item.evidence_level) || item.evidence_level < 0 ||
          (level ? item.evidence_level !== level : item.evidence_level > 2)) errors.push(item.id + ': case evidence mismatch');
      if (item.evidence_level >= 2 && !(item.policy_checked_at && item.policy_url && item.evidence_urls?.includes(item.policy_url))) {
        errors.push(item.id + ': missing policy source');
      }
    }
  } catch (err) {
    errors.push('Case verification failed ' + err.message);
  }

  try {
    const readSource = file => readJson(path.join(siteRoot, 'app/data', file));
    const intake = screenedInput(readSource);
    const edition = readSource('screening.json');
    const guides = readSource('quickstart-guides.json');
    const notes = readSource('field-reviews.json');
    const active = checkSelection(intake, edition, notes, guides, referenceDate);
    const library = viewRecords.library;
    publishedGuides = readJson(path.join(publicRoot,'quickstart-guides.json'));
    if (!isDeepStrictEqual(publishedGuides,publicGuides(library,guides,readSource('outbound-tools.json')))) {
      errors.push('Guides must match the current public opportunities');
    }
    if (viewRecords.watchlist.length || library.length !== active.size || library.some(item => !active.has(item.id))) {
      errors.push('Unscreened, missing or retired record in public data');
    }
    screening = selectionTotals(library, intake.length);
    for (const [field, expected] of Object.entries(screening)) {
      if (manifest.totals?.[field] !== expected) errors.push('screening count mismatch: ' + field);
    }
    for (const field of ['opportunities', 'risks']) {
      for (const cat of Object.keys(categories)) {
        const count = library.filter(item => item.category === cat && (item.recommendation === 'avoid') === (field === 'risks')).length;
        if (manifest.counts?.[field]?.[cat] !== count) errors.push('category count mismatch: ' + field + '/' + cat);
      }
    }
    for (const item of library) {
      const row = edition.selected[item.id];
      if (!row || row.expires !== item.expires || (row.placement === 'risk') !== (item.recommendation === 'avoid') ||
          ['url','name','policy_url','evidence_urls','current_supply','identity_requirements','fees_payout','notes'].some(
            key => !isDeepStrictEqual(row.facts[key], item[key]))) errors.push(item.id + ': editorial decision mismatch');
    }
    for (const [key, expected] of [['featured', library.filter(i => i.spotlight_order)],
      ['index', library.filter(i => !i.spotlight_order && i.recommendation !== 'avoid')]]) {
      if (!isDeepStrictEqual(viewRecords[key].map(i => i.id).sort(), expected.map(i => i.id).sort())) {
        errors.push('invalid ' + key + ' selection');
      }
    }
    const reviews = resolveReviews(library, Object.fromEntries(Object.entries(notes).filter(([id]) => active.has(id))), guides, referenceDate, isTop10Eligible);
    for (const item of [...Object.values(viewRecords).flat(), ...agentRadar, ...top10]) {
      const expected = reviews.get(item.id);
      for (const key of ['field_review', 'spotlight_order', 'alert_order']) {
        if (!isDeepStrictEqual(item[key], expected?.[key])) errors.push(item.id + ': unexpected editorial field ' + key);
      }
    }
  } catch (err) {
    errors.push('Field review validation failed: ' + err.message);
  }

  // Validate agent-radar contract
  const agentRadarById = new Map();
  for (const item of agentRadar) {
    if (!seenLibraryIds.has(String(item.id ?? '').toLowerCase())) {
      errors.push(`agent-radar: id ${item.id} missing from library slices`);
    }
    if (!item.category?.startsWith('Agent')) {
      errors.push(`agent-radar: non-Agent category on ${item.id}`);
    }
    if (!VALID_LIFECYCLE.has(item.lifecycle_stage)) {
      errors.push(`agent-radar: invalid lifecycle_stage ${item.lifecycle_stage} on ${item.id}`);
    }
    if (!VALID_MONEY_DIRECTION.has(item.money_direction)) {
      errors.push(`agent-radar: invalid money_direction ${item.money_direction} on ${item.id}`);
    }
    if (!item.monetization_paradigm || !item.payout_rail_cn || !item.liquidity_signal || !item.agent_automation_role) {
      errors.push(`agent-radar: missing explicit radar fields on ${item.id}`);
    }
    if (item.lifecycle_stage === 'S1') {
      if (item.money_direction !== 'income') {
        errors.push(`agent-radar: S1 item ${item.id} must have money_direction=income`);
      }
      if (!Array.isArray(item.evidence_urls) || item.evidence_urls.length === 0) {
        errors.push(`agent-radar: S1 item ${item.id} missing evidence_urls`);
      }
      if (item.payout_rail_cn === '不可提现' || item.payout_rail_cn === '待核验') {
        errors.push(`agent-radar: S1 item ${item.id} has invalid payout_rail_cn=${item.payout_rail_cn}`);
      }
    }
    agentRadarById.set(item.id, item);
  }

  // Validate Top 10 (0..10 S1-only strict invariants)
  if (top10.length > 10) {
    errors.push(`top10: expected at most 10 items, got ${top10.length}`);
  }
  const seenRoutes = new Set();
  for (let i = 0; i < top10.length; i += 1) {
    const item = top10[i];
    if (item.top10_rank !== i + 1) {
      errors.push(`top10: expected rank ${i + 1} for ${item.id}, got ${item.top10_rank}`);
    }
    if (!agentRadarById.has(item.id)) {
      errors.push(`top10: id ${item.id} not found in agent-radar.json`);
    }
    const routeKey = item.route_id ?? item.id;
    if (seenRoutes.has(routeKey)) {
      errors.push(`top10: duplicate route_id ${routeKey}`);
    }
    seenRoutes.add(routeKey);
    if (!isTop10Eligible(item)) {
      errors.push(`top10: item ${item.id} fails S1 qualification gate`);
    }
    if (!item.score_breakdown || typeof item.decision_score !== 'number') {
      errors.push(`top10: item ${item.id} missing score evidence`);
    } else {
      const summed = Object.values(item.score_breakdown).reduce((s, v) => s + Number(v || 0), 0);
      if (summed !== item.decision_score) {
        errors.push(`top10: item ${item.id} score mismatch (${item.decision_score} != sum ${summed})`);
      }
    }
  }

  if (JSON.stringify(buildTop10(agentRadar)) !== JSON.stringify(top10)) errors.push('ranking or score does not match source records');
  const libraryById = new Map(viewRecords.library.map((x) => [x.id, x]));
  for (const item of agentRadar) {
    const row = libraryById.get(item.id);
    if (!isDeepStrictEqual(row, item)) errors.push('agent and library disagree on ' + item.id);
  }
  for (const viewName of ['featured', 'index']) {
    for (const item of viewRecords[viewName]) {
      const row = libraryById.get(item.id);
      if (!row || !isDeepStrictEqual(row, item)) {
        errors.push(`${viewName} disagrees with library on ${item.id}`);
      }
    }
  }

  // Recompute manifest lifecycle totals from agentRadar
  const expectedLifecycle = {
    S1: agentRadar.filter((item) => item.lifecycle_stage === 'S1' && item.money_direction === 'income').length,
    S2: agentRadar.filter((item) => item.lifecycle_stage === 'S2' && item.money_direction === 'income').length,
    S3: agentRadar.filter((item) => item.lifecycle_stage === 'S3' && item.money_direction === 'income').length,
    S5: agentRadar.filter((item) => item.lifecycle_stage === 'S5').length,
    ended: agentRadar.filter((item) => item.lifecycle_stage === 'S5' && item.lifecycle_reason === 'campaign_ended').length,
    pitfall: agentRadar.filter((item) => item.money_direction === 'spend' || (item.lifecycle_stage === 'S5' && item.lifecycle_reason !== 'campaign_ended')).length,
    watch_all: agentRadar.filter((item) => item.money_direction !== 'spend' && (item.lifecycle_stage === 'S2' || item.lifecycle_stage === 'S3' || item.lifecycle_stage === 'pending_review')).length,
    spend: agentRadar.filter((item) => item.money_direction === 'spend').length,
    pending_review: agentRadar.filter((item) => item.lifecycle_stage === 'pending_review' && item.money_direction === 'income').length,
  };
  for (const [key, expectedCount] of Object.entries(expectedLifecycle)) {
    if (manifest.totals?.lifecycle?.[key] !== expectedCount) {
      errors.push(`manifest totals.lifecycle.${key}: expected ${expectedCount}, got ${manifest.totals?.lifecycle?.[key]}`);
    }
    if (manifest.counts?.agent_radar?.lifecycle?.[key] !== expectedCount) {
      errors.push(`manifest counts.agent_radar.lifecycle.${key}: expected ${expectedCount}, got ${manifest.counts?.agent_radar?.lifecycle?.[key]}`);
    }
  }
  // Validate manifest counts match actual JSON slices
  const actualHumanCount = viewRecords.library.filter((x) => x.category.startsWith('真人')).length;
  if (manifest.totals?.agent_radar !== agentRadar.length) {
    errors.push(`manifest totals.agent_radar: expected ${agentRadar.length}, got ${manifest.totals?.agent_radar}`);
  }
  if (manifest.totals?.top10 !== top10.length) {
    errors.push(`manifest totals.top10: expected ${top10.length}, got ${manifest.totals?.top10}`);
  }
  if (manifest.totals?.human !== actualHumanCount) {
    errors.push(`manifest totals.human: expected ${actualHumanCount}, got ${manifest.totals?.human}`);
  }
  if (manifest.totals?.library !== viewRecords.library.length) {
    errors.push(`manifest totals.library: expected ${viewRecords.library.length}, got ${manifest.totals?.library}`);
  }
  if (manifest.totals?.watchlist !== viewRecords.watchlist.length) {
    errors.push(`manifest totals.watchlist: expected ${viewRecords.watchlist.length}, got ${manifest.totals?.watchlist}`);
  }
  for (const cat of Object.keys(categories)) {
    const actualLib = viewRecords.library.filter((x) => x.category === cat).length;
    if (manifest.counts?.library?.[cat] !== actualLib) {
      errors.push(`manifest counts.library.${cat}: expected ${actualLib}, got ${manifest.counts?.library?.[cat]}`);
    }
    const actualWatch = viewRecords.watchlist.filter((x) => x.category === cat).length;
    if (manifest.counts?.watchlist?.[cat] !== actualWatch) {
      errors.push(`manifest counts.watchlist.${cat}: expected ${actualWatch}, got ${manifest.counts?.watchlist?.[cat]}`);
    }
  }

  // Validate live-updates.json
  const VALID_UPDATE_KINDS = new Set(['pass', 'warning', 'closed', 'watch']);
  const liveUpdatesPath = path.join(publicRoot, 'live-updates.json');
  let liveUpdates = [];
  if (!fs.existsSync(liveUpdatesPath)) {
    errors.push('live-updates.json: missing file');
  } else {
    liveUpdates = readJson(liveUpdatesPath);
    if (!Array.isArray(liveUpdates) || liveUpdates.length === 0) {
      errors.push('live-updates.json: must be a non-empty array');
    } else {
      for (const entry of liveUpdates) {
        for (const [key, value] of Object.entries(entry ?? {})) {
          if (!ALLOWED_LIVE_UPDATE_KEYS.has(key)) {
            errors.push(`live-updates: unapproved field ${key} on ${entry?.id ?? 'unknown'}`);
          } else if (typeof value !== 'string') {
            errors.push(`live-updates: non-string field ${key} on ${entry?.id ?? 'unknown'}`);
          }
        }
        if (!entry?.id || !entry?.title || !entry?.summary) {
          errors.push(`live-updates: missing required fields on ${entry?.id ?? 'unknown'}`);
        }
        if (!isValidIsoDate(entry?.date) || (isValidIsoDate(referenceDate) && entry.date > referenceDate)) {
          errors.push(`live-updates: invalid or future date ${entry?.date} on ${entry?.id}`);
        }
        if (!VALID_UPDATE_KINDS.has(entry?.kind)) {
          errors.push(`live-updates: invalid kind ${entry?.kind} on ${entry?.id}`);
        }
        if (entry?.target_id && !seenLibraryIds.has(String(entry.target_id).toLowerCase())) {
          errors.push(`live-updates: target_id ${entry.target_id} not found in library`);
        }
      }
    }
  }

  // Recompute manifest content_hash across all canonical public slices
  try {
    const verifiedCases = readJson(path.join(publicRoot, 'verified-cases.json'));
    const expectedHash = computeContentHash({
      agentRadar,
      library: viewRecords.library,
      watchlist: viewRecords.watchlist,
      top10,
      liveUpdates,
      verifiedCases,
      publishedGuides,
      screening,
    });
    if (manifest.content_hash !== expectedHash) {
      errors.push(`manifest content_hash mismatch: expected ${expectedHash}, got ${manifest.content_hash}`);
    }
    if (manifest.data_version !== `${referenceDate}-${expectedHash.slice(0, 8)}`) {
      errors.push(`manifest data_version mismatch: expected ${referenceDate}-${expectedHash.slice(0, 8)}, got ${manifest.data_version}`);
    }
  } catch (err) {
    errors.push('manifest hash recomputation failed: ' + err.message);
  }

  // Validate review decisions file
  const reviewDecisions = readJson(decisionsPath);
  if (!reviewDecisions.review_snapshot_at || !reviewDecisions.reviewed_at) {
    errors.push('monitoring decisions: missing review timestamps');
  }
  if (!Array.isArray(reviewDecisions.decisions)) {
    errors.push('monitoring decisions: decisions must be an array');
  } else {
    const ids = reviewDecisions.decisions.map((d) => d.id);
    if (new Set(ids).size !== ids.length) errors.push('monitoring decisions: duplicate ids');
    if (reviewDecisions.decisions.some((d) => !['source_updated', 'source_rechecked'].includes(d.action) ||
        typeof d.note !== 'string' || !d.note.trim())) {
      errors.push('monitoring decisions: unsupported action');
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    summary: {
      totals: manifest.totals,
      unique_library_ids: seenLibraryIds.size,
      watchlist_ids: seenWatchIds.size,
      top10_ids: top10.map((item) => item.id),
      top10_scores: top10.map((item) => item.decision_score),
    },
  };
}

const isEntry = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntry) {
  const result = validateSiteData();
  if (!result.valid) {
    console.error(result.errors.join('\n'));
    process.exit(1);
  }
  console.log(JSON.stringify({ valid: true, ...result.summary }, null, 2));
}

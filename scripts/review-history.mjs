import fs from 'node:fs';
import path from 'node:path';

// A reference is a URL. A weekly check is keyed by opportunity, including
// records that share one URL. Neither can act as the other's baseline.
export function historyDirectory(scope) {
  if (scope === 'references') return 'reference-review';
  if (scope === 'full') return 'full-review';
  if (scope === 'weekly') return 'weekly-review';
  return scope === 'all' ? 'rotation-review' : 'agent-review';
}

export function isWeeklyCheck(report) {
  return report?.mode === 'check' && report.scope === 'weekly';
}

export function latestCheck(directory, scope = 'weekly', { baseline = false } = {}) {
  if (!fs.existsSync(directory)) return null;
  const files = fs.readdirSync(directory).filter(name => name.endsWith('-check.json')).sort().reverse();
  for (const name of files) {
    const report = JSON.parse(fs.readFileSync(path.join(directory, name), 'utf8'));
    if (report.mode !== 'check') continue;
    if (report.scope !== scope) continue;
    if (baseline && (report.limited_to || report.items?.length !== report.full_queue_size)) continue;
    return { name, report };
  }
  return null;
}

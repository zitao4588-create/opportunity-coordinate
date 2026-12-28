import quickstartGuidesJson from '../public/data/quickstart-guides.json' with { type: 'json' };

export const quickstartGuides = quickstartGuidesJson;

/** Return the verified 3-step quickstart guide for an opportunity id, or null. */
export function getQuickstartGuide(id, guidesMap = quickstartGuides) {
  if (typeof id !== 'string' || !guidesMap || typeof guidesMap !== 'object') return null;
  const trimmed = id.trim();
  if (!trimmed) return null;
  const entry = guidesMap[trimmed]
    ?? Object.entries(guidesMap).find(([key]) => key.toLowerCase() === trimmed.toLowerCase())?.[1]
    ?? null;
  if (!entry || typeof entry.prerequisite !== 'string' || !Array.isArray(entry.steps) || entry.steps.length === 0) {
    return null;
  }
  return {
    prerequisite: entry.prerequisite,
    steps: entry.steps,
  };
}

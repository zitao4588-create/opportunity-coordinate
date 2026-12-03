import outboundToolsJson from '../app/data/outbound-tools.json' with { type: 'json' };

export const DEFAULT_AFFILIATE_DISCLOSURE =
  '含推荐链接，不影响本站实测结论与评分。';

export const outboundTools = outboundToolsJson;

function validHttpsUrl(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return null;
    return parsed.href;
  } catch {
    return null;
  }
}

/** Find a curated outbound tool by its URL slug (case-insensitive). */
export function findOutboundTool(slug, tools = outboundTools) {
  if (typeof slug !== 'string' || !Array.isArray(tools)) return null;
  const normalized = slug.trim().toLowerCase();
  if (!normalized || !/^[a-z0-9-]+$/.test(normalized)) return null;
  return tools.find((tool) => typeof tool?.slug === 'string' && tool.slug.toLowerCase() === normalized) ?? null;
}

/** Resolve safe redirect destination, affiliate status, rel attribute, and disclosure text. */
export function resolveOutboundTarget(tool) {
  if (!tool || typeof tool !== 'object') return null;
  const officialUrl = validHttpsUrl(tool.official_url);
  const affiliateUrl = validHttpsUrl(tool.affiliate_url);
  const isAffiliate = tool.is_affiliate === true && Boolean(affiliateUrl);
  const targetUrl = isAffiliate ? affiliateUrl : officialUrl;
  if (!targetUrl) return null;

  return {
    url: targetUrl,
    isAffiliate,
    rel: isAffiliate ? 'noopener noreferrer nofollow sponsored' : 'noopener noreferrer',
    disclosure: isAffiliate
      ? (typeof tool.disclosure === 'string' && tool.disclosure.trim()
        ? tool.disclosure.trim()
        : DEFAULT_AFFILIATE_DISCLOSURE)
      : '官方网站直达，无推广关系。',
  };
}

/** Select up to 3 relevant curated tools for a non-pitfall opportunity detail page. */
export function getToolsForOpportunity(item, tools = outboundTools) {
  if (!item || typeof item !== 'object' || !Array.isArray(tools)) return [];
  const scope = item.category === 'Agent 国外'
    || item.category === '真人国外'
    || String(item.payout_rail_cn ?? '').includes('PayPal')
    ? 'overseas'
    : 'domestic';

  const matched = tools.filter(
    (tool) => Array.isArray(tool.match_scopes) && tool.match_scopes.includes(scope),
  );
  if (scope === 'overseas') {
    const payoutFirst = matched.filter((tool) => tool.category === 'payout');
    const infraRest = matched.filter((tool) => tool.category !== 'payout');
    return [...payoutFirst, ...infraRest].slice(0, 3);
  }
  return matched.slice(0, 3);
}

import outboundToolsJson from '../app/data/outbound-tools.json' with { type: 'json' };
import quickstartGuidesJson from '../app/data/quickstart-guides.json' with { type: 'json' };

export const DEFAULT_AFFILIATE_DISCLOSURE =
  '推广链接，不影响本站实测结论与评分。';

export const outboundTools = outboundToolsJson;

export function extractHostname(url) {
  if (typeof url !== 'string') return '';
  try {
    return new URL(url.trim()).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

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
    hostname: extractHostname(officialUrl) || extractHostname(targetUrl),
    isAffiliate,
    rel: isAffiliate ? 'noopener noreferrer nofollow sponsored' : 'noopener noreferrer',
    disclosure: isAffiliate
      ? (typeof tool.disclosure === 'string' && tool.disclosure.trim()
        ? tool.disclosure.trim()
        : DEFAULT_AFFILIATE_DISCLOSURE)
      : '官方网站直达，无推广关系。',
  };
}

/** Select targeted curated tools for an income-capable non-pitfall opportunity detail page. */
export function getToolsForOpportunity(item, tools = outboundTools, guides = quickstartGuidesJson) {
  if (!item || typeof item !== 'object' || !Array.isArray(tools)) return [];
  if (
    item.status === 'closed' || item.recommendation === 'avoid' || item.china_access === '需核验' || item.lifecycle_stage === 'S5'
    || item.access_result === 'dead_or_closed'
    || item.access_result === 'sunset_notice'
    || item.access_result === 'redirected'
    || item.money_direction === 'spend'
    || item.payout_rail_cn === '仅链上加密'
    || item.payout_rail_cn === '不可提现'
    || item.china_access === '不可参与'
  ) {
    return [];
  }

  const bySlug = new Map(
    tools
      .filter((tool) => tool && typeof tool.slug === 'string')
      .map((tool) => [tool.slug.toLowerCase(), tool]),
  );

  const explicitSlugs = guides?.[item.id]?.tool_slugs;
  if (Array.isArray(explicitSlugs)) {
    const matched = [];
    for (const slug of explicitSlugs) {
      const found = bySlug.get(String(slug).toLowerCase());
      if (found) matched.push(found);
      if (matched.length >= 3) break;
    }
    return matched;
  }

  if (item.category === '真人国内') {
    return [];
  }

  if (
    item.category === 'Agent 国外'
    || item.category === '真人国外'
    || String(item.payout_rail_cn ?? '').includes('PayPal')
  ) {
    return tools
      .filter((tool) => tool.category === 'payout')
      .slice(0, 3);
  }

  const defaultDomTools = [];
  for (const slug of ['cloudflare', 'aliyun', 'tencent-cloud']) {
    const found = bySlug.get(slug);
    if (found) defaultDomTools.push(found);
  }
  return defaultDomTools;
}

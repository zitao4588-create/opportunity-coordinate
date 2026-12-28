import outboundToolsJson from '../app/data/outbound-tools.json' with { type: 'json' };
import quickstartGuidesJson from '../public/data/quickstart-guides.json' with { type: 'json' };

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

// Do not activate a pasted share URL with a different merchant, missing
// attribution fields or a new destination. Keep approved links unmodified.
function merchantLink(slug, href) {
  if (!href) return null;
  const { origin, pathname, searchParams, hash } = new URL(href);
  const endpoint = origin + pathname;
  const has = (key, pattern) => searchParams.getAll(key).length === 1
    && pattern.test(searchParams.get(key));
  if (hash) return null;
  switch (slug) {
    case 'qoder': {
      const primary = validHttpsUrl(findOutboundTool('aliyun')?.affiliate_url);
      const code = primary && new URL(primary).searchParams.get('userCode');
      return endpoint === 'https://www.aliyun.com/product/qodercn'
        && searchParams.size === 2 && has('source', /^5176\.29345612$/)
        && has('userCode', /^[a-zA-Z0-9_-]+$/) && searchParams.get('userCode') === code ? href : null;
    }
    case 'aliyun':
      return endpoint === 'https://www.aliyun.com/minisite/goods'
        && searchParams.size === 1 && has('userCode', /^[a-zA-Z0-9_-]+$/) ? href : null;
    case 'tencent-cloud':
      return endpoint === 'https://cloud.tencent.com/act/cps/redirect' && searchParams.size === 3
        && has('cps_key', /^[a-zA-Z0-9_-]+$/) && has('redirect', /^\d+$/)
        && has('from', /^[a-zA-Z0-9_-]+$/) ? href : null;
    case 'fiverr':
      return endpoint === 'https://go.fiverr.com/visit/' && searchParams.size === 2
        && has('bta', /^\d+$/) && has('brand', /^fiverrmarketplace$/) ? href : null;
    default:
      return null;
  }
}

/** Resolve safe redirect destination, affiliate status and link relationship. */
export function resolveOutboundTarget(tool) {
  if (!tool || typeof tool !== 'object') return null;
  const officialUrl = validHttpsUrl(tool.official_url);
  const affiliateUrl = merchantLink(tool.slug, validHttpsUrl(tool.affiliate_url));
  const isAffiliate = tool.is_affiliate === true && Boolean(affiliateUrl);
  const targetUrl = isAffiliate ? affiliateUrl : officialUrl;
  if (!targetUrl) return null;

  return {
    url: targetUrl,
    hostname: extractHostname(officialUrl) || extractHostname(targetUrl),
    isAffiliate,
    rel: isAffiliate ? 'noopener nofollow sponsored' : 'noopener',
  };
}

// Spending is optional and only relevant to a few projects. Official sign-up
// links and evidence do not go through these placements.
const projectTools = new Map([
  ['AG-NEW-007', ['tencent-cloud', '给小程序选后端']],
  ['AG-NEW-009', ['qoder', '查看编程助手']],
  ['AG-NEW-017', ['tencent-cloud', '比较游戏后端配置']],
  ['AG-NEW-018', ['aliyun', '估算接口部署成本']],
  ['HC-041', ['fiverr', '找人做商店截图']],
  ['HG-055', ['fiverr', '找人翻译商店文案']],
]);

export function projectTool(item, tools = outboundTools) {
  const match = projectTools.get(item?.id);
  if (!match || !['rolling', 'open'].includes(item.status) || item.recommendation !== 'priority'
    || item.china_access !== '可参与' || item.access_result !== 'verified_online'
    || item.freshness !== 'fresh' || item.money_direction !== 'income'
    || item.lifecycle_stage === 'S5' || item.review_hold) return null;
  const [slug, action] = match;
  const tool = findOutboundTool(slug, tools);
  if (!tool || !resolveOutboundTarget(tool)?.isAffiliate) return null;
  return { ...tool, action };
}

// Optional non-commercial resources alongside matching projects only.
const projectResources = new Map([
  ['AG-NEW-004', ['t3-code', 'pi']],
  ['AG-NEW-005', ['orca', 't3-code']],
  ['AG-NEW-006', ['supabase', 'vercel']],
  ['AG-NEW-019', ['trae', 'cloudbase']],
  ['AG-NEW-020', ['workbuddy', 'cloudbase']],
  ['HG-050', ['vercel']],
  ['HG-051', ['vercel']],
  ['HG-052', ['vercel']],
]);

/** Select targeted curated tools for an income-capable non-pitfall opportunity detail page. */
export function getToolsForOpportunity(item, tools = outboundTools, guides = quickstartGuidesJson) {
  if (!item || typeof item !== 'object' || !Array.isArray(tools)) return [];
  if (
    item.review_hold || item.status === 'closed' || item.recommendation === 'avoid' || item.china_access === '需核验' || item.lifecycle_stage === 'S5'
    || (item.access_result && item.access_result !== 'verified_online')
    || (item.freshness && item.freshness !== 'fresh')
    || item.money_direction === 'spend'
    || item.payout_rail_cn === '仅链上加密'
    || item.payout_rail_cn === '不可提现'
    || item.china_access === '不可参与'
  ) {
    return [];
  }

  const requested = guides?.[item.id]?.tool_slugs;
  const suggestion = projectTool(item, tools);
  if (!Array.isArray(requested) && suggestion) return [suggestion];

  // Only suggest relevant services. A payment method or place of residence
  // on its own tells us nothing about the tools required for a project.
  const selected = requested ?? projectResources.get(item.id) ?? [];
  if (!Array.isArray(selected)) return [];
  return [...new Set(selected)].map(slug => findOutboundTool(slug, tools))
    .filter(tool => tool && (!tool.is_affiliate || suggestion?.slug === tool.slug))
    .slice(0, 3);
}

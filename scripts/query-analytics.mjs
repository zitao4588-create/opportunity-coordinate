import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { MONITORING_EVENTS, toolCounter } from '../lib/monitoring.mjs';

const GRAPHQL_ENDPOINT = 'https://api.cloudflare.com/client/v4/graphql';

const ANALYTICS_QUERY = `
query JihuiAnalyticsReport(
  $zoneTag: String!
  $metricsFilter: ZoneHttpRequestsAdaptiveGroupsFilter_InputObject
  $outboundFilter: ZoneHttpRequestsAdaptiveGroupsFilter_InputObject
  $opportunitiesFilter: ZoneHttpRequestsAdaptiveGroupsFilter_InputObject
) {
  viewer {
    zones(filter: { zoneTag: $zoneTag }) {
      metrics: httpRequestsAdaptiveGroups(
        limit: 160
        filter: $metricsFilter
        orderBy: [count_DESC]
      ) {
        count
        dimensions {
          clientRequestPath
        }
      }
      outbound: httpRequestsAdaptiveGroups(
        limit: 50
        filter: $outboundFilter
        orderBy: [count_DESC]
      ) {
        count
        dimensions {
          clientRequestPath
        }
      }
      opportunities: httpRequestsAdaptiveGroups(
        limit: 20
        filter: $opportunitiesFilter
        orderBy: [count_DESC]
      ) {
        count
        dimensions {
          clientRequestPath
        }
      }
    }
  }
}
`.trim();

export function resolveWindow(days = 7, now = new Date()) {
  const numericDays = Number(days);
  if (!Number.isInteger(numericDays) || numericDays < 1 || numericDays > 31) {
    throw new Error(`--days must be an integer between 1 and 31 (Cloudflare Free retention), got: ${days}`);
  }
  const until = new Date(now.getTime());
  const since = new Date(until.getTime() - numericDays * 24 * 60 * 60 * 1000);
  return {
    days: numericDays,
    since: since.toISOString(),
    until: until.toISOString(),
  };
}

export function buildAnalyticsQueries({ zoneId, since, until }) {
  return {
    query: ANALYTICS_QUERY,
    variables: {
      zoneTag: zoneId,
      metricsFilter: {
        datetime_geq: since,
        datetime_leq: until,
        clientRequestHTTPMethodName: 'POST',
        edgeResponseStatus: 204,
        clientRequestPath_like: '/metrics/%',
      },
      outboundFilter: {
        datetime_geq: since,
        datetime_leq: until,
        clientRequestHTTPMethodName: 'GET',
        edgeResponseStatus: 302,
        clientRequestPath_like: '/go/%',
      },
      opportunitiesFilter: {
        datetime_geq: since,
        datetime_leq: until,
        clientRequestHTTPMethodName: 'GET',
        edgeResponseStatus: 200,
        clientRequestPath_like: '/opportunities/%',
      },
    },
  };
}

export function summarizeAnalyticsReport(graphqlPayload) {
  const zone = graphqlPayload?.data?.viewer?.zones?.[0] ?? {};
  const metricGroups = Array.isArray(zone.metrics) ? zone.metrics : [];
  const outboundGroups = Array.isArray(zone.outbound) ? zone.outbound : [];
  const opportunityGroups = Array.isArray(zone.opportunities) ? zone.opportunities : [];

  const prodEvents = Object.fromEntries(MONITORING_EVENTS.map((name) => [name, 0]));
  const qaEvents = Object.fromEntries(MONITORING_EVENTS.map((name) => [name, 0]));
  const otherMetricPaths = {};
  const toolClicks = new Map();

  for (const row of metricGroups) {
    const reqPath = String(row?.dimensions?.clientRequestPath ?? '');
    const count = Number(row?.count ?? 0);
    if (!reqPath.startsWith('/metrics/')) continue;
    const rawName = reqPath.slice('/metrics/'.length);
    const qa = rawName.startsWith('qa-');
    const name = qa ? rawName.slice(3) : rawName;
    const target = qa ? qaEvents : prodEvents;
    const counter = toolCounter(name);
    if (counter) {
      target.tool_click += count;
      if (!qa) {
        const { tool, entry } = counter;
        if (!toolClicks.has(tool)) toolClicks.set(tool, { slug: tool, home: 0, pick: 0, detail: 0, total: 0 });
        const summary = toolClicks.get(tool);
        summary[entry] += count;
        summary.total += count;
      }
    } else if (Object.hasOwn(target, name)) {
      target[name] += count;
    } else {
      otherMetricPaths[reqPath] = (otherMetricPaths[reqPath] ?? 0) + count;
    }
  }

  const tools = outboundGroups
    .map((row) => {
      const reqPath = String(row?.dimensions?.clientRequestPath ?? '');
      const slug = decodeURIComponent(reqPath.replace(/^\/go\//, '').split('?')[0]);
      return { slug, path: reqPath, clicks: Number(row?.count ?? 0) };
    })
    .filter((entry) => entry.slug)
    .sort((a, b) => b.clicks - a.clicks || a.slug.localeCompare(b.slug, 'en'));

  const topOpportunities = opportunityGroups
    .map((row) => {
      const reqPath = String(row?.dimensions?.clientRequestPath ?? '');
      const id = decodeURIComponent(reqPath.replace(/^\/opportunities\//, '').split('?')[0]);
      return { id, path: reqPath, views: Number(row?.count ?? 0) };
    })
    .filter((entry) => entry.id)
    .sort((a, b) => b.views - a.views || a.id.localeCompare(b.id, 'en'));

  return {
    production_events: prodEvents,
    production_total: Object.values(prodEvents).reduce((sum, n) => sum + n, 0),
    qa_events: qaEvents,
    qa_total: Object.values(qaEvents).reduce((sum, n) => sum + n, 0),
    other_metric_paths: otherMetricPaths,
    direct_tool_clicks: [...toolClicks.values()].sort((a, b) => b.total - a.total || a.slug.localeCompare(b.slug)),
    outbound_tools: tools,
    outbound_total: tools.reduce((sum, item) => sum + item.clicks, 0),
    top_opportunities: topOpportunities,
  };
}

function parseCliArgs(argv) {
  let days = 7;
  let dryRun = false;
  let json = false;
  for (const arg of argv) {
    if (arg === '--dry-run') dryRun = true;
    else if (arg === '--json') json = true;
    else if (arg.startsWith('--days=')) days = Number.parseInt(arg.slice('--days='.length), 10);
    else if (arg === '--help' || arg === '-h') {
      return { help: true, days, dryRun, json };
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return { help: false, days, dryRun, json };
}

function formatHumanReport({ window, summary }) {
  const lines = [
    `机会坐标 Cloudflare Analytics 报告 (${window.days} 天: ${window.since} .. ${window.until})`,
    '',
    `[1] 站内无 Cookie 行为计数 (/metrics/* HTTP 204, 生产合计 ${summary.production_total}, QA 合计 ${summary.qa_total})`,
    ...Object.entries(summary.production_events).map(
      ([event, count]) => `  - ${event.padEnd(18)} prod=${String(count).padStart(6)}   qa=${summary.qa_events[event] ?? 0}`,
    ),
    '',
    '[2] 直达工具点击（已包含在上方 tool_click，佣金以各平台结算单为准）',
    ...summary.direct_tool_clicks.map(item =>
      `  - ${item.slug}   工具区 ${item.home}   精选展开 ${item.pick}   详情 ${item.detail}   总计 ${item.total}`),
    ...(summary.direct_tool_clicks.length ? [] : ['  - 暂无分项点击记录']),
    '',
    `[3] 历史及兼容链接 302 跳转 (/go/* HTTP 302, 合计 ${summary.outbound_total})`,
    ...(summary.outbound_tools.length > 0
      ? summary.outbound_tools.map((item) => `  - ${item.slug.padEnd(20)} ${item.clicks}`)
      : ['  - (暂无命中记录)']),
    '',
    `[4] 热门渠道详情页 Top ${Math.min(20, summary.top_opportunities.length)} (/opportunities/* HTTP 200)`,
    ...(summary.top_opportunities.length > 0
      ? summary.top_opportunities.map((item, idx) => `  ${String(idx + 1).padStart(2)}. ${item.id.padEnd(16)} ${item.views}`)
      : ['  - (暂无命中记录)']),
  ];
  return lines.join('\n');
}

async function runCli() {
  const opts = parseCliArgs(process.argv.slice(2));
  if (opts.help) {
    console.log('Usage: node scripts/query-analytics.mjs [--days=7] [--dry-run] [--json]');
    return;
  }

  const window = resolveWindow(opts.days);
  const zoneId = process.env.CLOUDFLARE_ZONE_ID || (opts.dryRun ? '<CLOUDFLARE_ZONE_ID>' : '');
  const apiToken = process.env.CLOUDFLARE_API_TOKEN || '';

  if (opts.dryRun) {
    const payload = buildAnalyticsQueries({ zoneId, since: window.since, until: window.until });
    console.log(JSON.stringify({ dryRun: true, endpoint: GRAPHQL_ENDPOINT, window, ...payload }, null, 2));
    return;
  }

  if (!apiToken || !zoneId) {
    console.error(
      'Missing credentials: set CLOUDFLARE_API_TOKEN (Zone Analytics: Read) and CLOUDFLARE_ZONE_ID, or pass --dry-run to inspect the GraphQL query.',
    );
    process.exit(1);
  }

  const requestBody = buildAnalyticsQueries({ zoneId, since: window.since, until: window.until });
  const response = await fetch(GRAPHQL_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(requestBody),
  });

  const payload = await response.json();
  if (!response.ok || (Array.isArray(payload.errors) && payload.errors.length > 0)) {
    console.error('Cloudflare GraphQL query failed:', JSON.stringify(payload.errors ?? { status: response.status }));
    process.exit(1);
  }

  const summary = summarizeAnalyticsReport(payload);
  if (opts.json) {
    console.log(JSON.stringify({ window, ...summary }, null, 2));
  } else {
    console.log(formatHumanReport({ window, summary }));
  }
}

const isEntry = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntry) {
  runCli().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}

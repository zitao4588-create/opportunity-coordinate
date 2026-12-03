import { findOutboundTool, resolveOutboundTarget } from '../../../lib/outbound-tools.mjs';

type RouteContext = {
  params: Promise<{ slug: string }>;
};

const NO_INDEX_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
};

export async function GET(_request: Request, { params }: RouteContext) {
  const { slug } = await params;
  const tool = findOutboundTool(slug);
  const resolved = resolveOutboundTarget(tool);

  if (!resolved) {
    return new Response('Not Found', {
      status: 404,
      headers: NO_INDEX_HEADERS,
    });
  }

  return new Response(null, {
    status: 302,
    headers: {
      ...NO_INDEX_HEADERS,
      Location: resolved.url,
      'Referrer-Policy': 'strict-origin-when-cross-origin',
    },
  });
}

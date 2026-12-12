import { MONITORING_EVENTS } from '../../../lib/monitoring.mjs';

type Context = { params: Promise<{ event: string }> };

// Count only successful, same-origin, empty POST requests in Cloudflare zone analytics.
// This handler has no database, identifiers, cookies or per-request logging.
export async function POST(request: Request, { params }: Context) {
  const { event } = await params;
  const url = new URL(request.url);
  const approved = MONITORING_EVENTS.includes(event.replace(/^qa-/, ''));
  const valid = approved && url.pathname === '/metrics/' + event && !url.search &&
    request.headers.get('origin') === url.origin &&
    request.headers.get('x-jihui-event') === '1' &&
    request.headers.get('dnt') !== '1' && request.headers.get('sec-gpc') !== '1' &&
    !request.headers.has('transfer-encoding') &&
    (request.headers.get('content-length') ?? '0') === '0';
  return new Response(null, {
    status: valid ? 204 : 400,
    headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
  });
}

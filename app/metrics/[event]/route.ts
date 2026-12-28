import { MONITORING_EVENTS, toolCounter } from '../../../lib/monitoring.mjs';

type Context = { params: Promise<{ event: string }> };

async function emptyPayload(request: Request) {
  if (request.body === null) return true;
  if (request.bodyUsed || request.body.locked) return false;
  // Adapters can expose a stream even for a zero-length POST. Require EOF
  // without buffering the body or accepting content with omitted length.
  const reader = request.body.getReader();
  try {
    return (await reader.read()).done;
  } catch {
    return false;
  } finally {
    reader.releaseLock();
  }
}

// Count only successful, same-origin, empty POST requests in Cloudflare zone analytics.
// This handler has no database, identifiers, cookies or per-request logging.
export async function POST(request: Request, { params }: Context) {
  const { event } = await params;
  const url = new URL(request.url);
  const name = event.replace(/^qa-/, '');
  const approved = MONITORING_EVENTS.includes(name) || Boolean(toolCounter(name));
  const valid = approved && url.pathname === '/metrics/' + event && !url.search &&
    request.headers.get('origin') === url.origin &&
    request.headers.get('x-jihui-event') === '1' &&
    request.headers.get('dnt') !== '1' && request.headers.get('sec-gpc') !== '1' &&
    !request.headers.has('transfer-encoding') &&
    (request.headers.get('content-length') ?? '0') === '0' && await emptyPayload(request);
  return new Response(null, {
    status: valid ? 204 : 400,
    headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
  });
}

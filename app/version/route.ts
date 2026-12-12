import manifest from '../../public/data/manifest.json' with { type: 'json' };

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
  'Content-Type': 'application/json; charset=utf-8',
  'X-Robots-Tag': 'noindex, nofollow',
};

export async function GET() {
  return new Response(
    JSON.stringify({
      release_sha: process.env.JIHUI_RELEASE_SHA ?? 'local-dev',
      data_version: manifest.data_version,
      content_hash: manifest.content_hash,
    }),
    { status: 200, headers: NO_STORE_HEADERS },
  );
}

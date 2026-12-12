import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export function verifyRelease(env, built, observed) {
  assert.match(env.RELEASE_SHA ?? '', /^[a-f0-9]{40}$/);
  assert.equal(env.CHECKOUT_SHA, env.RELEASE_SHA, 'Wrong checkout');
  assert.equal(env.MAIN_SHA, env.RELEASE_SHA, 'Superseded by a newer commit');
  assert.ok(built?.data_version && built.content_hash, 'Missing data version');
  if (env.EXPECTED_VERSION) assert.equal(built.data_version, env.EXPECTED_VERSION);
  assert.equal(observed.data_version, built.data_version, 'Version mismatch');
  assert.equal(observed.content_hash, built.content_hash, 'Content mismatch');
}

export function verifyOnlineVersion(env, built, versionPayload) {
  assert.match(env.RELEASE_SHA ?? '', /^[a-f0-9]{40}$/);
  assert.equal(versionPayload?.release_sha, env.RELEASE_SHA, 'Worker release_sha mismatch');
  assert.equal(versionPayload?.data_version, built.data_version, 'Worker data_version mismatch');
  assert.equal(versionPayload?.content_hash, built.content_hash, 'Worker content_hash mismatch');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const read = (root) => JSON.parse(readFileSync(root + '/data/manifest.json', 'utf8'));
  const built = read('dist/client');
  verifyRelease(process.env, built, read('public'));
  if (process.argv.includes('--online')) {
    const siteBase = (process.env.NEXT_PUBLIC_SITE_URL || 'https://jihui.fyi').replace(/\/+$/, '');
    const delaysMs = [5000, 10000, 15000, 20000];
    const maxAttempts = delaysMs.length + 1;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const qs = `release=${encodeURIComponent(process.env.RELEASE_SHA)}&attempt=${attempt}`;
        const [manifestRes, versionRes] = await Promise.all([
          fetch(`${siteBase}/data/manifest.json?${qs}`, {
            cache: 'no-store',
            signal: AbortSignal.timeout(10000),
          }),
          fetch(`${siteBase}/version?${qs}`, {
            cache: 'no-store',
            signal: AbortSignal.timeout(10000),
          }),
        ]);
        assert.ok(manifestRes.ok, `manifest HTTP ${manifestRes.status}`);
        assert.ok(versionRes.ok, `version HTTP ${versionRes.status}`);
        verifyRelease(process.env, built, await manifestRes.json());
        verifyOnlineVersion(process.env, built, await versionRes.json());
        break;
      } catch (error) {
        if (attempt === maxAttempts) throw error;
        await new Promise((resolve) => setTimeout(resolve, delaysMs[attempt - 1]));
      }
    }
  }
  console.log('Verified', process.env.RELEASE_SHA, built.data_version);
}

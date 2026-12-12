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
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const read = root => JSON.parse(readFileSync(root + '/data/manifest.json','utf8'));
  const built = read('dist/client');
  verifyRelease(process.env, built, read('public'));
  if (process.argv.includes('--online')) {
    for (let attempt=1; attempt<=4; attempt++) {
      try {
        const response = await fetch('https://jihui.fyi/data/manifest.json?release='+process.env.RELEASE_SHA+'&attempt='+attempt,
          {cache:'no-store',signal:AbortSignal.timeout(10000)});
        assert.ok(response.ok);
        verifyRelease(process.env,built,await response.json());
        break;
      } catch (error) {
        if (attempt===4) throw error;
        await new Promise(resolve=>setTimeout(resolve,5000));
      }
    }
  }
  console.log('Verified',process.env.RELEASE_SHA,built.data_version);
}

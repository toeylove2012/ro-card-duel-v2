// A picture or sound that changes needs a new name: the service worker keeps the old one for everybody who has played before (tools/media_lock.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { LOCK, changed, scan } from '../../../tools/media_lock.mjs';
test('no picture or sound was replaced under its old name', () => {
  const old = JSON.parse(fs.readFileSync(LOCK, 'utf8')), now = scan();
  assert.deepEqual(changed(old, now), [], 'give the file a new name, or bump MEDIA_CACHE in public/sw.js');
  assert.deepEqual(Object.keys(now.files).filter((f) => !old.files[f]), [], 'new files: run node tools/media_lock.mjs');
  assert.deepEqual(changed({ cache: 'a', files: { x: '1', y: '2' } }, { cache: 'a', files: { x: '1', y: '3', z: '4' } }), ['y']);
});

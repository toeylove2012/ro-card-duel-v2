import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = new URL('../../../', import.meta.url), read = (p) => JSON.parse(fs.readFileSync(new URL(p, root), 'utf8'));
const M = read('packages/shared-data/src/assets-manifest.json'), KIND = read('packages/shared-data/src/golden-kinds.json');
const files = [...new Set([...Object.values(M.CARD_ARTS), ...Object.values(M.PORTRAITS)].map((p) => path.posix.basename(p)))];

test('golden art: every picture has an effect and a motion map (new art: add it to golden-kinds.json, then run tools/make_motion_maps.py)', () => {
  const src = fs.readFileSync(new URL('apps/web-client/src/shaders/goldenCardShader.js', root), 'utf8'), known = [...src.match(/const KINDS = \{([\s\S]*?)\};/)[1].matchAll(/(\w+): \[/g)].map((m) => m[1]);
  assert.ok(known.length >= 10);
  assert.deepEqual(files.filter((f) => !known.includes(KIND[f])), []);
  assert.deepEqual(files.filter((f) => !fs.existsSync(new URL(`apps/web-client/public/assets/motion/${f}`, root))), []);
});

test('portraits: every job has its own picture, with a 1536 px version', () => {
  const jobs = Object.entries(M.PORTRAITS).filter(([k]) => !k.startsWith('boss_')), names = jobs.map(([, p]) => path.posix.basename(p));
  assert.equal(new Set(names).size, names.length);
  assert.deepEqual(names.filter((f) => !M.HD.includes(f) || !M.HD_NATIVE.includes(f)), []);
  assert.deepEqual(jobs.filter(([, p]) => ![p, p.replace(/([^/]+)$/, 'hd/$1')].every((f) => fs.existsSync(new URL(`apps/web-client/public${f}`, root)))), []);
});

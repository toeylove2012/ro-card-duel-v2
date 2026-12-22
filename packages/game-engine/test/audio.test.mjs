// The sound manifest: every listed file is there, every weapon entry names a real card and a real sound.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CARDS, HEROES } from '../../shared-data/src/index.js';

const DIR = new URL('../../../apps/web-client/public/assets/audio/', import.meta.url), M = JSON.parse(fs.readFileSync(new URL('audio-manifest.json', DIR)));
test('audio manifest: files exist, weapons and voices point at real cards and sounds', () => {
  const bad = [];
  for (const [k, f] of Object.entries(M.sfx)) if (!fs.existsSync(new URL(f, DIR))) bad.push(`${k}: ${f}`);
  for (const [id, k] of Object.entries(M.weapons)) if (!CARDS[id] || !M.sfx[k]) bad.push(`weapon ${id}: ${k}`);
  for (const [id, v] of Object.entries(M.voices)) { if (!CARDS[id] && !HEROES[id]) bad.push(`voice ${id}`); for (const f of Object.values(v)) if (!fs.existsSync(new URL(f, DIR))) bad.push(`voice ${id}: ${f}`); }
  assert.deepEqual(bad, []);
});
test('no monster Size anywhere: cards and Hero Powers have no Big bonus', () => {
  const all = [...Object.entries(CARDS), ...Object.entries(HEROES).map(([k, h]) => [k, h.power || {}])];
  assert.deepEqual(all.filter(([, d]) => /giantBonus/.test(JSON.stringify(d)) || /\b(Big|Small|Medium|Large) (targets?|minions?)\b|<b>Big<\/b>/.test(d.text || '')).map(([k]) => k), []);
});
test('high-resolution art: every file listed in HD exists', () => {
  const root = new URL('../../../', import.meta.url), man = JSON.parse(fs.readFileSync(new URL('packages/shared-data/src/assets-manifest.json', root)));
  assert.deepEqual(man.HD.filter((f) => !fs.existsSync(new URL('apps/web-client/public/assets/hd/' + f, root))), []);
});

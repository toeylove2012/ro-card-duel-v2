// The sound manifest: every listed file is there, every weapon entry names a real card and a real sound.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CARDS, HEROES } from '../../shared-data/src/index.js';

const DIR = new URL('../../../apps/web-client/public/assets/audio/', import.meta.url), M = JSON.parse(fs.readFileSync(new URL('audio-manifest.json', DIR)));
test('audio manifest: files exist, weapons and voices point at real cards and sounds', () => {
  const bad = [], powers = new Set(Object.values(HEROES).map((h) => h.power && h.power.artKey));
  for (const [k, f] of Object.entries(M.sfx)) if (!fs.existsSync(new URL(f, DIR))) bad.push(`${k}: ${f}`);
  for (const [id, k] of Object.entries(M.weapons)) if ((!CARDS[id] && !powers.has(id)) || !M.sfx[k]) bad.push(`weapon ${id}: ${k}`);
  for (const [id, v] of Object.entries(M.voices)) { if (!CARDS[id] && !HEROES[id]) bad.push(`voice ${id}`); for (const f of Object.values(v)) if (!fs.existsSync(new URL(f, DIR))) bad.push(`voice ${id}: ${f}`); }
  assert.deepEqual(bad, []);
});
test('no monster Size anywhere: cards and Hero Powers have no Big bonus', () => {
  const all = [...Object.entries(CARDS), ...Object.entries(HEROES).map(([k, h]) => [k, h.power || {}])];
  assert.deepEqual(all.filter(([, d]) => /giantBonus/.test(JSON.stringify(d)) || /\b(Big|Small|Medium|Large) (targets?|minions?)\b|<b>Big<\/b>/.test(d.text || '')).map(([k]) => k), []);
});
test('high-resolution art: every file listed in HD exists', () => {
  const root = new URL('../../../', import.meta.url), man = JSON.parse(fs.readFileSync(new URL('packages/shared-data/src/assets-manifest.json', root)));
  const at = (d) => new URL('apps/web-client/public/assets/' + d, root), dirs = ['', 'jjk/', 'sk/']; // the loader looks in hd/ next to the small picture
  assert.deepEqual(man.HD.filter((f) => { const d = dirs.find((x) => fs.existsSync(at(x + f))); return d === undefined || !fs.existsSync(at(d + 'hd/' + f)); }), []);
});
test('painted cards: every picture a skin names exists, and no two cards share a name with an MVP', () => {
  const root = new URL('../../../apps/web-client/', import.meta.url), src = fs.readFileSync(new URL('src/classic/cardSkin.js', root), 'utf8');
  const classes = [...src.match(/const CLASSES = \[(.*?)\]/)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]); assert.deepEqual([...new Set(Object.values(CARDS).map((d) => d.cardClass || 'neutral'))].filter((k) => k !== 'neutral' && !classes.includes(k)), []);
  const files = [...classes, 'neutral', 'mvp', 'golden'].map((k) => `assets/frames/frame_${k}.webp`).concat(['mana', 'atk', 'hp', 'dur'].map((k) => `assets/frames/badge_${k}.webp`), 'assets/fonts/bitter-card.woff',
    [...src.matchAll(/still: '\/([^']+)', film: '\/([^']+)'/g)].flatMap((m) => [m[1], m[2] + '.webm', m[2] + '.mp4']));
  assert.ok(files.length >= 20); assert.deepEqual(files.filter((f) => !fs.existsSync(new URL('public/' + f, root))), []);
  const mvp = Object.entries(CARDS).filter(([k]) => k.startsWith('mvp_card_')); assert.deepEqual(mvp.filter(([k, d]) => Object.entries(CARDS).some(([j, e]) => j !== k && e.name === d.name)).map(([k]) => k), []);
});

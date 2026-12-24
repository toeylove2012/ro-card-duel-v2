// Random legal play with every class / boss: no crash, no broken state, no endless match.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fuzz, aiMatches } from './fuzz-lib.mjs';
import { CARDS, HEROES } from '../../shared-data/src/index.js';

test('fuzz: 600 random matches keep every invariant', () => { assert.deepEqual(fuzz(600).bad, []); });
test('fuzz: 200 random matches with a human on both sides (PvP choices)', () => { assert.deepEqual(fuzz(200, { seed: 9, human1: true }).bad, []); });
test('AI plays 12 full matches without errors', () => { assert.deepEqual(aiMatches(12).bad, []); });

// A parameter in the card data that no code reads is a card that does not do what it says (Storm Gust did not Freeze).
test('every effect parameter in the card data is read by the engine', () => {
  const seen = new Map(), COSMETIC = new Set(['style']);
  const watch = (name, o) => { const rec = { name, o, read: new Set() }; seen.set(name, rec); return new Proxy(o, { get(t, k) { rec.read.add(k); return t[k]; } }); };
  const undo = [], swap = (obj, key, name) => { if (!obj || !obj[key] || typeof obj[key] !== 'object') return; const old = obj[key]; undo.push(() => { obj[key] = old; }); obj[key] = watch(name, old); };
  for (const [id, d] of Object.entries(CARDS)) { for (const k of ['effect', 'battlecry', 'locEffect', 'deathrattle', 'onEquip']) swap(d, k, `${id}.${k}`); swap(d.secret, 'effect', `${id}.secret`); }
  for (const [id, h] of Object.entries(HEROES)) { swap(h.power, 'effect', `${id}.power`);  swap(h.domainPower, 'effect', `${id}.domainPower`); swap(h.phase2Power, 'effect', `${id}.phase2Power`); }
  try { fuzz(1500, { seed: 5 }); } finally { undo.reverse().forEach((f) => f()); }
  const read = new Set(), used = new Map(); // per effect kind: a rare branch may not run for every single card
  for (const { name, o, read: r } of seen.values()) for (const k of r.size ? Object.keys(o) : []) { const id = `${o.kind}.${k}`; if (r.has(k)) read.add(id); if (!COSMETIC.has(k)) used.set(id, name); }
  assert.deepEqual([...used].filter(([id]) => !read.has(id)), []);
});

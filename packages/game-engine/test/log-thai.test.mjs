// Every combat log line of real matches must read as Thai when Thai is on: the only English left is names (cards, heroes, Hero Powers).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fuzz } from './fuzz-lib.mjs';
import { setLangRaw } from '../../../apps/web-client/src/classic/i18n_data.js';
import { trMsg } from '../../../apps/web-client/src/classic/i18n.js';

test('combat log: no English sentence is left in Thai', () => {
  const names = new Set(), lines = new Set(); let heroes = null;
  fuzz(150, { seed: 21, onGame: (g) => {
    heroes = g.heroes;
    for (const c of Object.values(g.cards)) { names.add(c.name); for (const k of c.titan || []) names.add(k.name); }
    for (const h of Object.values(g.heroes)) [h.name, h.power && h.power.name, h.p2Name, h.phase2Power && h.phase2Power.name].forEach((n) => names.add(n));
    const push = g.log.push.bind(g.log); g.log.forEach((l) => lines.add(l)); g.log.push = (l) => { lines.add(l); return push(l); };
  } });
  assert.ok(lines.size > 500, `only ${lines.size} lines`);
  const sorted = [...names].filter(Boolean).sort((a, b) => b.length - a.length), bad = new Map();
  setLangRaw('th');
  for (const l of lines) {
    if (/POWER UP!/.test(l)) { const t = trMsg(l, heroes); if (!/เข้าสู่เฟส 2! .*[ก-๙]/.test(t)) bad.set(t, l); continue; } // boss text keeps RO skill names and terms (AoE, ATK)
    let t = trMsg(l, heroes); for (const n of sorted) t = t.split(n).join('');
    const left = t.replace(/HP|MVP/g, '').match(/[A-Za-z]{3,}/g); if (left) bad.set(left.join(' '), l);
  }
  setLangRaw('en');
  assert.deepEqual([...bad.entries()].slice(0, 12), []);
});

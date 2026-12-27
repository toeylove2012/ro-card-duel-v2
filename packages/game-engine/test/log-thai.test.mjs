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
    for (const h of Object.values(g.heroes)) [h.name, h.power && h.power.name, h.p2Name, h.phase2Power && h.phase2Power.name, h.domainPower && h.domainPower.name].forEach((n) => names.add(n));
    g.log.forEach((l) => lines.add(l)); g.log = new Proxy(g.log, { set(t, k, v) { if (typeof v === 'string') lines.add(v); t[k] = v; return true; } }); // an attack's line is written again when its damage is known
  } });
  assert.ok(lines.size > 500, `only ${lines.size} lines`);
  const sorted = [...names].filter(Boolean).sort((a, b) => b.length - a.length), bad = new Map();
  setLangRaw('th');
  for (const l of lines) {
    if (/POWER UP!/.test(l)) { const t = trMsg(l, heroes); if (!/เข้าสู่เฟส 2! .*[ก-๙]/.test(t)) bad.set(t, l); continue; } // boss text keeps RO skill names and terms (AoE, ATK)
    let t = trMsg(l, heroes); for (const n of sorted) t = t.split(n).join('');
    const left = t.replace(/HP|Overlord/g, '').match(/[A-Za-z]{3,}/g); if (left) bad.set(left.join(' '), l);
  }
  setLangRaw('en');
  assert.deepEqual([...bad.entries()].slice(0, 12), []);
});

test('combat log: every point of damage and healing is in it, once', () => {
  const games = [], num = (l) => [...l.matchAll(/(?:^|[ (])([-+]\d+)(?=[,).!]| \[Armor|$)/g)].reduce((a, m) => a + Math.abs(+m[1]), 0);
  const count = (l) => (/^↳ | attacks | strikes /.test(l) ? num(l) : /Fatigue deals \d+/.test(l) ? +l.match(/Fatigue deals (\d+)/)[1] : /and takes 1 damage/.test(l) ? 1 : 0);
  fuzz(120, { seed: 33, onGame: (g) => {
    const t = { who: `${g.players[0].name} vs ${g.players[1].name}`, dealt: 0, logged: 0 }; games.push(t); let shifting = false;
    g.log = new Proxy(g.log, { // counts lines as they are written; an attack's line is written again with its damage; dropping the oldest line is not writing
      set(a, k, v) { if (typeof v === 'string' && !shifting) t.logged += count(v) - (typeof a[k] === 'string' ? count(a[k]) : 0); a[k] = v; return true; },
      get(a, k) { return k === 'shift' ? () => { shifting = true; try { return Array.prototype.shift.call(a); } finally { shifting = false; } } : a[k]; } });
    const push = g.events.push; g.events.push = function (...a) { for (const e of a) if (e.type === 'dmg' || e.type === 'heal') t.dealt += e.amt; return push.apply(this, a); };
  } });
  assert.ok(games.length === 120 && games.reduce((a, t) => a + t.dealt, 0) > 5000);
  assert.deepEqual(games.filter((t) => t.dealt !== t.logged).slice(0, 5), []);
});

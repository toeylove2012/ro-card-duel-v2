// The parts of the web client that decide what a player keeps (save file, daily quests, Weekly Run, running match, offline version), run in
// plain Node: the bundler's aliases are resolved here and localStorage is a Map.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import nodeModule from 'node:module';
import { fileURLToPath } from 'node:url';
import * as hooks from './clientHooks.mjs';

const root = new URL('../../../', import.meta.url), client = new URL('apps/web-client/', root);
if (nodeModule.registerHooks) nodeModule.registerHooks(hooks); else nodeModule.register('./clientHooks.mjs', import.meta.url); // before Node 22.15: the same two functions, in a loader thread
const box = new Map(), listeners = [];
globalThis.localStorage = { getItem: (k) => (box.has(k) ? box.get(k) : null), setItem: (k, v) => { box.set(k, String(v)); }, removeItem: (k) => { box.delete(k); } };
globalThis.window = globalThis; globalThis.addEventListener = (t, fn) => { if (t === 'storage') listeners.push(fn); }; globalThis.removeEventListener = () => {};
const el = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : el()), set: () => true, apply: () => el(), construct: () => el() });
globalThis.document = el(); globalThis.matchMedia = () => ({ matches: false, addEventListener() {} }); globalThis.Image = class {};
const meta = await import(new URL('src/ui/meta.js', client)), SM = await import(new URL('src/match/savedMatch.js', client)), store = await import(new URL('src/store/useGameStore.js', client));
const KEY = 'ro_duel_store_v2', put = (o) => box.set(KEY, JSON.stringify({ schemaVersion: 2, ...o })), quest = (id) => meta.loadEcon().quests.find((q) => q.id === id);
beforeEach(() => { box.clear(); listeners.length = 0; });

test('a damaged save never locks the game: bad parts go, good parts stay', () => {
  const good = { id: 'd1', name: 'Mine', classId: 'thief', cards: { th_v_dust: 2 } };
  for (const bad of [{ deckList: [null, good, { id: 'x', classId: 'nope', cards: {} }, { id: 'y', classId: 'thief' }], selectedDeckId: 'x' }, { deckList: 'x' }, { collection: { sw_peco: null, th_v_dust: { normal: 2, golden: 0 } } }, { collection: 'x', gold: 'abc', packs: -3 }, { quests: [null] }, { etRun: { active: true, boss: 'gone' } }, { mvpKills: [], stats: 5 }]) {
    put(bad); const s = meta.loadEcon(); assert.ok(meta.loadDecks().deckList.length >= 1, JSON.stringify(bad));
    for (const k of ['gold', 'packs', 'dust']) assert.ok(Number.isInteger(s[k]) && s[k] >= 0, k);
    assert.ok(s.quests.every((q) => q && q.goal > 0));
  }
  put({ gold: 777, deckList: [null, good], selectedDeckId: 'd1' }); assert.equal(meta.loadEcon().gold, 777); assert.equal(meta.loadDecks().deckList[0].id, 'd1'); assert.equal(meta.loadDecks().selectedDeckId, 'd1');
  put({ collection: { sw_peco: null, th_v_dust: { normal: 2, golden: 0 } } }); assert.equal(meta.loadEcon().collection.th_v_dust.normal, 2);
});
test('every save is numbered and dated', () => { put({}); const save = () => { store.saveUnifiedStore(store.loadUnifiedStore()); return JSON.parse(box.get(KEY)); }, a = save(), b = save(); assert.equal(b.rev, a.rev + 1); assert.ok(b.savedAt > 0); });
test('a save that cannot be read is never written over: yesterday comes back, the broken text is kept, and the player is told once', () => {
  const day = 86400000, good = JSON.stringify({ schemaVersion: 2, gold: 4321, savedAt: Date.now() - day }); box.set(KEY, good); const s = store.loadUnifiedStore(); s.gold = 5000; assert.equal(store.saveUnifiedStore(s), true);
  const cut = box.get(KEY).slice(0, -4); box.set(KEY, cut); assert.equal(store.loadUnifiedStore().gold, 4321); assert.equal(JSON.parse(box.get(KEY)).gold, 4321); assert.equal(box.get('ro_duel_store_bad'), cut);
  const n = store.takeSaveNote(); assert.equal(n.how, 'restored'); assert.equal(n.code, cut); assert.equal(store.takeSaveNote(), null);
  for (const bad of ['{"schemaVersion":3,"gold":9000}', 'x', '[]', 'null']) { box.clear(); box.set(KEY, bad); assert.equal(store.loadUnifiedStore().gold, 300); assert.equal(box.get('ro_duel_store_bad'), bad); assert.equal(store.takeSaveNote().how, 'new'); }
  box.clear(); store.loadUnifiedStore(); assert.equal(store.takeSaveNote(), null, 'a new player is told nothing');
});
test('a full device: the save goes before its copy, and a save that fails says so', () => {
  const set = localStorage.setItem; let room = 700, told = 0; store.onSaveFailed(() => { told++; }); localStorage.setItem = (k, v) => { let n = v.length; for (const [q, x] of box) if (q !== k) n += x.length; if (n > room) throw new Error('QuotaExceededError'); set(k, v); };
  try {
    const save = { schemaVersion: 2, gold: 1, pad: 'x'.repeat(250) }; assert.equal(store.saveUnifiedStore(save), true); assert.equal(store.saveUnifiedStore(save), true); assert.ok(box.has('ro_duel_store_prev')); save.pad = 'x'.repeat(500); assert.equal(store.saveUnifiedStore(save), true); assert.ok(!box.has('ro_duel_store_prev')); assert.equal(told, 0);
    save.pad = 'x'.repeat(900); assert.equal(store.saveUnifiedStore(save), false); assert.equal(told, 1); assert.equal(JSON.parse(box.get(KEY)).pad.length, 500, 'the last good save stays');
    const cut = box.get(KEY).slice(0, -3); box.set(KEY, cut); store.loadUnifiedStore(); assert.ok([...box.values()].includes(cut), 'no room for two: the unreadable text is still there');
  } finally { localStorage.setItem = set; store.onSaveFailed(null); }
});
test('errors are kept on the device: the last 20, repeats counted, no noise, also those the game caught itself', async () => {
  const X = await import(new URL('src/errorLog.js', client)), on = {}, con = { error() {} }; X.watchErrors({ addEventListener: (k, f) => { on[k] = f; } }, con);
  on.error({ error: new Error('boom') }); on.error({ error: new Error('boom') }); on.unhandledrejection({ reason: new TypeError('late') }); con.error('turn', new Error('bot')); con.error('only words'); on.error({ message: 'ResizeObserver loop completed with undelivered notifications.' }); assert.equal(X.errorCount(), 3);
  const r = X.errorReport(); for (const w of ['boom', ' x2 page', 'late', 'promise', 'bot', 'x1 turn']) assert.ok(r.includes(w), w); for (let i = 0; i < 30; i++) X.logError(new Error('e' + i)); assert.equal(X.errorCount(), 20); assert.ok(X.errorReport().includes('e29'));
  localStorage.setItem('ro_errors_v1', '{broken'); assert.equal(X.errorCount(), 0);
});
test('a practice boss counts for the daily boss quest, once a day, and gives nothing else', () => {
  const g0 = meta.loadEcon().gold, r = meta.recordMatchEconomy(true, 'boss_eddga', true, { practice: true });
  assert.equal(r.gold, 100); assert.equal(meta.loadEcon().gold, g0 + 100); assert.ok(quest('dq_et1').done); assert.equal(quest('dq_win2').prog, 0); assert.equal(r.mvpCard, null); assert.deepEqual(meta.loadEcon().etCleared || {}, {});
  assert.equal(meta.recordMatchEconomy(true, 'boss_eddga', true, { practice: true }).gold, 0); assert.equal(meta.recordMatchEconomy(false, 'boss_eddga', true, { practice: true }).gold, 0);
});
test('Weekly Run: a closed fight waits; without a saved match the floor is fought again; only giving up or losing ends it', () => {
  const run = meta.startTowerRun('thief', null); meta.setTowerRunInMatch(true); const m = { mine: 'thief', opp: run.boss, opts: { towerRun: true } };
  assert.equal(meta.recoverTowerRun(m), false); assert.equal(meta.towerRunInfo().state, 'active'); assert.ok(meta.savedRunFits(m)); assert.ok(!meta.savedRunFits({ ...m, opp: 'boss_x' })); assert.ok(!meta.savedRunFits({ ...m, opts: {} })); assert.ok(!meta.savedRunFits(null));
  assert.equal(meta.recoverTowerRun(null), true); assert.equal(meta.towerRunInfo().state, 'active'); assert.equal(meta.towerRunInfo().run.inMatch, false);
  meta.endTowerRun(); assert.equal(meta.towerRunInfo().state, 'cooldown'); assert.ok(!meta.savedRunFits(m));
});
test('the running match: written, read, taken away; another tab can take it over', () => {
  assert.equal(SM.readMatch(), null); SM.claimMatch(); SM.writeMatch({ mine: 'thief', opp: 'archer', g: { players: [{}, {}] } }); assert.equal(SM.readMatch().mine, 'thief'); assert.ok(SM.ownsMatch());
  let gone = 0; SM.onTakenOver(() => gone++); box.set('ro_match_owner', 'other'); listeners[0]({ key: 'ro_match_owner' }); assert.equal(gone, 1); assert.ok(!SM.ownsMatch());
  SM.clearMatch(); assert.equal(SM.readMatch(), null); assert.ok(SM.ownsMatch());
  for (const bad of ['{', 'null', '{"v":1}', '{"v":9,"mine":"a","opp":"b","g":{"players":[]}}']) { box.set('ro_match_v1', bad); assert.equal(SM.readMatch(), null); }
});
// the service worker with a fake cache and network
function worker(build, fetchOk, shared) {
  const on = {}, reply = (u) => (fetchOk(u) ? Promise.resolve({ ok: true, status: 200, redirected: false, url: u, clone() { return this; } }) : Promise.reject(new Error('offline'))), key = (r) => new URL(typeof r === 'string' ? r : r.url, 'https://x.test/').pathname;
  const cache = (m) => ({ match: async (r) => m.get(key(r)), put: async (r, v) => { m.set(key(r), v); }, addAll: async (l) => { const got = await Promise.all(l.map((r) => reply(r.url))); l.forEach((r, i) => m.set(key(r), { ...got[i], from: build })); } });
  const self = { skipped: false, skipWaiting() { self.skipped = true; }, clients: { claim() {} }, addEventListener: (t, f) => { on[t] = f; } };
  const src = fs.readFileSync(new URL('public/sw.js', client), 'utf8').replace("'__BUILD__'", `'${build}'`).replace('[/*__SHELL__*/]', "['./', './app.js']").replace('[/*__MEDIA__*/]', '[]');
  vm.runInNewContext(src, { self, URL, Promise, Response: { error: () => null }, location: { origin: 'https://x.test' }, Request: class { constructor(u, o) { this.url = new URL(u, 'https://x.test/').href; this.cache = o && o.cache; } }, fetch: (r) => reply(typeof r === 'string' ? r : r.url),
    caches: { open: async (n) => { if (!shared.has(n)) shared.set(n, new Map()); return cache(shared.get(n)); }, keys: async () => [...shared.keys()], delete: async (n) => shared.delete(n) } });
  const fire = (t, e = {}) => { let p; on[t]({ ...e, waitUntil: (x) => { p = x; }, respondWith: (x) => { p = x; } }); return p; };
  return { self, fire, open: () => fire('fetch', { request: { method: 'GET', mode: 'navigate', url: 'https://x.test/' } }) };
}
test('offline version: an update that loses one file fails as a whole and the old version still starts', async () => {
  const disk = new Map(); let net = () => true; const old = worker('A', (u) => net(u), disk); await old.fire('install'); await old.fire('activate'); assert.ok(old.self.skipped);
  net = (u) => !u.endsWith('app.js'); const half = worker('B', (u) => net(u), disk); await assert.rejects(half.fire('install')); assert.equal(half.self.skipped, false);
  await old.open(); net = () => false; assert.equal((await old.open()).from, 'A'); // even after an online visit the offline page is the one that fits the cached JS
  net = () => true; const next = worker('C', (u) => net(u), disk); await next.fire('install'); await next.fire('activate'); net = () => false; assert.equal((await next.open()).from, 'C'); assert.ok(!disk.has('ro-shell-A'));
});
test('the 50 MB art set is only ever downloaded after a yes', () => {
  const src = fs.readFileSync(new URL('src/pwa.js', client), 'utf8'); assert.equal(src.split("type: 'warm-media'").length - 1, 1); assert.match(src, /if \(want\) return warm\(\); if \(want === false\) return;/);
});

// ---------- how every card strikes (classic/fx/moves.js, classic/melee.js) ----------
const H = await import(new URL('src/classic/helpers.js', client)), ME = await import(new URL('src/classic/melee.js', client)), MO = await import(new URL('src/classic/fx/moves.js', client)), GL = await import(new URL('src/classic/fx/gl.js', client)), SH = await import(new URL('src/classic/fx/sl.js', client));
const E = await import(new URL('packages/game-engine/src/index.js', root)), D = await import(new URL('packages/shared-data/src/index.js', root));
const arena = (cls, seed, id) => {
  const g = E.createGame({ cards: D.CARDS, heroes: D.HEROES, quests: D.QUESTS, kafra: D.KAFRA_POOLS, hero0: cls, hero1: 'archer', seed }), p = g.players[0], m = (side) => g.players[side].board.push({ uid: g.uid++, id: 'rz_tok_wisp', side, name: 'w', atk: 1, hp: 40, maxHp: 40, attacks: 1, sick: false, spellDmg: 0, thorns: 0 });
  g.ai0 = true; p.hand = [{ uid: g.uid++, id }]; Object.assign(p, { mana: 10, maxMana: 10, memory: 5, played: 2, zeny: 20, coins: 10, armor: 5 }); for (const k of ['sixEyes', 'fingers']) if (k in p) p[k] = 9; [0, 1, 1, 1].forEach(m); g.events.length = 0; return g;
};
test('every card that deals damage when it is played has a motion of its own, never the plain bolt of its element', () => {
  const bare = [];
  for (const [id, d] of Object.entries(D.CARDS)) {
    if (['quest', 'hero', 'weapon', 'location'].includes(d.type) || d.isSecret || H.strikeOf({ ...d, id }) || (d.battlecry && d.battlecry.kind === 'deathDuel')) continue; // a Death Duel is a scene of its own (stage/duel.js)
    const cls = D.HEROES[d.cardClass] ? d.cardClass : 'swordsman'; let hurts = false;
    for (let seed = 1; seed < 4 && !hurts; seed++) { const g0 = arena(cls, seed, id), spec = E.needsTarget(g0, 0, 0); for (const t of spec ? E.validTargets(g0, 0, spec, true) : [null]) { const g = arena(cls, seed, id); if (E.playCard(g, 0, 0, t) === false) continue; if (!g.events.some((e) => e.type === 'cast') && g.events.some((e) => e.type === 'dmg' && e.ref.side === 1)) { hurts = true; break; } } }
    if (hurts) bare.push(id);
  }
  assert.deepEqual(bare, []);
});
test('a card that casts a random spell says which one, so it is shown and strikes like itself', () => {
  for (const id of ['nv_copycat', 'nv_bowl_nov', 'nv_soul_nov', 'nv_snov_ex', 'nv_ang_fury']) { const n = { nv_bowl_nov: 2, nv_snov_ex: 2, nv_ang_fury: 3 }[id] || 1; let most = 0;
    for (let seed = 1; seed < 9; seed++) { const g = arena('novice', seed, id); E.playCard(g, 0, 0, null); const c = g.events.filter((e) => e.type === 'cast'); most = Math.max(most, c.length); for (const e of c) assert.ok(D.CARDS[e.id].type === 'spell' && !D.CARDS[e.id].isSecret && e.side === 0 && e.from.kind === (D.CARDS[id].type === 'minion' ? 'minion' : 'hero'), JSON.stringify(e)); }
    assert.equal(most, n, id); }
});
test('every minion and weapon either shoots or has a way to strike with its body', () => {
  const all = Object.entries(D.CARDS).filter(([, d]) => ['minion', 'weapon'].includes(d.type)).map(([id]) => id);
  assert.deepEqual(all.filter((id) => !H.aimOf(id) && !ME.meleeOf(id)), []); assert.deepEqual(Object.keys(ME.MELEE).filter((id) => !all.includes(id) || H.aimOf(id)), []);
  for (const kind of new Set(Object.values(ME.MELEE))) { assert.ok(kind in ME.MELEE_SOUND, kind);
    for (const [x, y] of [[300, -160], [-420, 180], [0, -200]]) { const f = ME.meleeFlight(kind, x, y, 4, 1.16), t = f.frames.map((k) => k.offset); assert.deepEqual([t[0], t.at(-1)], [0, 1], kind); assert.ok(t.every((v, i) => !i || v > t[i - 1]) && f.ms <= 480, kind); assert.equal(f.frames.at(-1).transform, `translate3d(${(x * f.reach).toFixed(1)}px,${(y * f.reach).toFixed(1)}px,0) scale(1.160,1.160) rotate(0.0deg)`); } } // lungeBack() starts there
});
test('every motion plays to its end, with and without its picture sheet, on one target and on a row', async () => {
  for (const sheet of [true, false]) {
    const parts = [], part = (o) => { parts.push(o); return { x: 0, y: 0, w: 1, h: 1, rot: 0, ...o }; }, noop = () => {}, run = (dur, fn) => { for (const u of [0.02, 0.4, 0.8, 1]) fn(u, 0.016); return Promise.resolve(); }, after = (s, fn) => Promise.resolve().then(fn), times = (n, fn) => { for (let i = 0; i < Math.max(1, Math.round(n)); i++) fn(i, n); };
    const env = { kit: { rays: noop, boltRing: noop }, add: (k, x, y, o) => { assert.ok(Number.isInteger(k) && [x, y, ...Object.values(o || {}).filter((v) => typeof v === 'number')].every(Number.isFinite), JSON.stringify([k, x, y, o])); return part({ k, x, y, ...o }); }, sprite: (c, x, y, w, o) => { assert.ok(c >= 0 && Number.isFinite(x + y + w), String(c)); return sheet ? part({ x, y, w, h: w, ...o }) : null; }, run, after, times, safe: (p) => p, fly: (a, b, dur, bend, fn) => run(dur, (u, dt) => fn(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, 0, u, dt, a.x, a.y)), between: (a, b, x, y, s, fn) => fn(x, y), base: { stageDim: noop, addDecal: noop } };
    for (const k of ['sfx', 'shake', 'camera', 'glow', 'light', 'smoke', 'sparks', 'stars', 'dust', 'chunks', 'crystals', 'fissure', 'blade', 'flame', 'arc', 'impact', 'iceBurst', 'blunt']) env[k] = noop;
    const m = MO.createMoves(env), sl = SH.createShadow({ ...env, iceBurst: noop }), used = new Set(); for (const [id, d] of Object.entries(D.CARDS)) for (const s of [H.strikeOf({ ...d, id }), H.aimOf(id)]) if (s && /^(mv|sl)[A-Z]/.test(s[1] || '')) used.add(s[1]);
    assert.deepEqual([...used].filter((k) => !m.kinds.includes(k) && !sl.kinds.includes(k)), []); assert.deepEqual([...m.kinds, ...sl.kinds].filter((k) => !used.has(k)), []); assert.deepEqual([...new Set(Object.values(ME.MELEE))].filter((k) => !m.meleeKinds.includes(k)), []);
    const row = [{ x: 500, y: 270 }, { x: 640, y: 270 }, { x: 780, y: 270 }]; for (const k of m.kinds) for (const pts of [row.slice(0, 1), row]) for (const size of [0.62, 1]) { parts.length = 0; await m.play(k, { x: 800, y: 700 }, pts, { k: size, power: 0.5, pal: 'fire' }); assert.ok(parts.length > 0, k); }
    for (const k of sl.kinds) for (const pts of [row.slice(0, 1), row]) { parts.length = 0; await sl.play(k, { x: 800, y: 700 }, pts, { k: 1, power: 0.5 }); assert.ok(parts.length > 0 || !sheet, k); } for (const id of sl.blows) { assert.ok(D.CARDS[id], id); assert.equal(sl.blow(id, row[0], { x: 800, y: 700 }, 1), true); } for (const id of sl.auras) { assert.ok(D.CARDS[id], id); assert.equal(sl.aura(id, row), true); } sl.rise(row[0], true); sl.burst(row);
    for (const k of m.meleeKinds) if (k !== 'cut') for (const st of ['arcane', 'ice', 'fire']) assert.equal(m.melee(k, row[0], { x: 800, y: 700 }, 1, st), true, k);
  }
  assert.ok(fs.existsSync(new URL('public/assets/vfx/vfx_moves_atlas.webp', client))); assert.deepEqual(Object.values(GL.MV), Array.from({ length: 16 }, (_, i) => 64 + i)); assert.ok(fs.existsSync(new URL('public/assets/vfx/vfx_sl_atlas.webp', client)) && Math.max(...Object.values(GL.SL)) < 116);
});
test('every sign a minion wears has a drawing and a definition in both languages, and nothing standing goes unmarked', async () => {
  const S = await import(new URL('src/classic/symbols.js', client)), KW = await import(new URL('src/classic/keywords.js', client)), worn = new Set();
  for (const [id, d] of Object.entries(D.CARDS)) if (d.type === 'minion') { const m = { silenced: false, dr: d.deathrattle, ...d }, c = S.charmsOf(m, d); c.forEach((k) => worn.add(k)); assert.deepEqual(S.charmsOf({ ...m, silenced: true }, d), [], id);
    for (const [f, k] of Object.entries({ deathrattle: 'deathrattle', lifesteal: 'lifesteal', poison: 'poison', cleave: 'cleave', thorns: 'thorns', block: 'block', dodge: 'dodge', parry: 'parry', deflect: 'deflect', spellDmg: 'spellDmg', spellGrow: 'spellGrow', overheal: 'overheal', freezeAttacker: 'frostTouch', pierceAttack: 'piercing', endTurn: 'passive', afterAttack: 'passive', adapt: 'passive' })) if (d[f]) assert.ok(c.includes(k), `${id}: ${f}`); }
  for (const k of [...worn, 'taunt', 'shield', 'reborn', 'stealth', 'elusive', 'windfury', 'freeze', 'frozen']) { const key = k === 'piercing' ? 'pierce' : k; if (S.CHARMS.includes(k)) assert.ok(fs.existsSync(new URL('public/' + S.SIGNS[k].replace(/^\.\//, ''), client)), k); else assert.ok(S.SIGNS[k].startsWith('data:image/svg+xml,'), k); for (const th of [false, true]) assert.equal((KW.kwOf(key, th) || []).length, 2, `${k} ${th}`); assert.ok(KW.kwTip(key).includes('kw-sign'), k); }
  const full = { dr: {}, lifesteal: true, poison: true, cleave: true, thorns: 2, windfury: true, shield: true, reborn: true }, row = S.charmRow(full, {}); assert.deepEqual([row.show, row.more], [['poison', 'deathrattle'], 3]); assert.equal(S.mainAura(full), 'shield'); assert.equal(S.mainAura({ ...full, frozen: true }), 'frozen'); // never more than two charms and one full aura
});

// ---------- the last blow (classic/finishers.js, fx/finish.js) ----------
test('every card can end a match in its own manner: each way, motion and element leads to a fall that exists', async () => {
  const F = await import(new URL('src/classic/finishers.js', client)), FX = await import(new URL('src/classic/fx/finish.js', client)), known = Object.keys(F.FINISH), src = fs.readFileSync(new URL('src/classic/fx/finish.js', client), 'utf8');
  for (const way of new Set(Object.values(ME.MELEE))) assert.ok(way in F.BY_WAY, way);
  for (const [id, d] of Object.entries(D.CARDS)) for (const s of [H.strikeOf({ ...d, id }), H.aimOf(id)]) if (s && s[1]) assert.ok(s[1] in F.BY_STRIKE, `${id}: ${s[1]}`);
  for (const k of [...Object.values(F.BY_WAY), ...Object.values(F.BY_STRIKE), ...Object.values(F.BY_STYLE)]) if (k) assert.ok(known.includes(k), k); for (const [k, n] of Object.entries(F.FINISH)) assert.ok(n.length === 2 && new RegExp(`^ {4}${k}\\(\\{`, 'm').test(src), k);
  assert.equal(F.finishOf({ way: 'cut' }), 'split'); assert.equal(F.finishOf({ way: 'elem', style: 'ice' }), 'frozen'); assert.equal(F.finishOf({ strike: ['fire', 'fuga'], style: 'fire' }), 'burn'); assert.equal(F.finishOf(), 'shatter');
  const area = (p) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2, list = FX.sliced([[[50, 50], [1, 0.3]], [[40, 60], [-0.2, 1]], [[70, 20], [1, 1]]]); assert.ok(list.length > 4 && Math.abs(list.reduce((s, q) => s + area(q.pts), 0) - 10000) < 1e-6); // the pieces are the whole portrait, no more and no less
});
test('the last blow is the hit that takes the loser to 0, whatever comes after it', async () => {
  const { lastBlow } = await import(new URL('src/classic/finishers.js', client)), hit = (side, hp, kind = 'hero') => ({ type: 'dmg', ref: { kind, side }, amt: 3, hp });
  const evs = [hit(1, 4), hit(0, 0, 'minion'), hit(1, 0), hit(1, 0), { type: 'die' }, { type: 'over', winner: 0 }]; assert.equal(lastBlow(evs), evs[2]); assert.equal(lastBlow([hit(1, 0), { type: 'over', winner: -1 }]), null); assert.equal(lastBlow([hit(1, 0)]), null);
});

// ---------- only the pictures of this match (match/loadout.js) ----------
test('a match asks for its own cards and what they can make, each once, and nothing else', async () => {
  const L = await import(new URL('src/match/loadout.js', client)), starters = Object.keys(D.HEROES).filter((h) => D.HEROES[h].deck);
  let most = 0; for (const a of starters) for (const b of starters) {
    const g = E.createGame({ cards: D.CARDS, heroes: D.HEROES, quests: D.QUESTS, kafra: D.KAFRA_POOLS, hero0: a, hero1: b, seed: 5 }), ids = (l) => l.map((c) => c.id), hands = g.players.map((p) => ids(p.hand)), p = L.matchLoadout({ decks: g.players.map((q) => ids(q.deck)), hands, cards: g.cards, quests: g.quests, jobCardId: E.jobCardId }), all = [...p.first, ...p.deck, ...p.made];
    assert.equal(new Set(all).size, all.length); for (const q of g.players) for (const id of [...ids(q.hand), ...ids(q.deck)]) assert.ok(p.first.includes(id) || p.deck.includes(id), id); for (const id of hands.flat()) assert.ok(p.first.includes(id)); most = Math.max(most, all.length);
  }
  assert.ok(most < 110, `at most ${most} of ${Object.keys(D.CARDS).length} cards`);
});
test('the board opens when both decks are in; a slow or dead line cannot hold it for ever', async () => {
  const { runLoadout } = await import(new URL('src/match/loadout.js', client)), tick = () => new Promise((r) => setImmediate(r)), got = [], later = [], load = (u) => new Promise((r) => { got.push(u); later.push(r); }), timers = [], wait = (ms) => new Promise((r) => timers.push([ms, r]));
  let open = false; const run = runLoadout({ must: ['a', 'b'], deck: ['c'], rest: ['d'] }, load, { soft: 5, hard: 14, wait }); run.ready.then(() => { open = true; });
  assert.deepEqual(got, ['a', 'b']); later.splice(0).forEach((r) => r()); await tick(); await tick(); assert.deepEqual([got.join(''), open], ['abc', false]); assert.ok(Math.abs(run.progress() - 2 / 3) < 1e-9); later.splice(0).forEach((r) => r()); await tick(); await tick(); assert.deepEqual([open, run.progress(), got.at(-1)], [true, 1, 'd']);
  let late = false; const slow = runLoadout({ must: ['a'], deck: [], rest: [] }, () => new Promise(() => {}), { soft: 5, hard: 14, wait }); slow.ready.then(() => { late = true; }); timers.find(([ms], i) => ms === 14 && i > 0 && timers[i][1])[1](); await tick(); timers.filter(([ms]) => ms === 14).at(-1)[1](); await tick(); await tick(); assert.equal(late, true);
});
test('states over a portrait: every picture exists, is loaded with the match, and has a sign for its definition', async () => {
  const { BOARD_ART, STATE_ART, SIGNS } = await import(new URL('src/classic/symbols.js', client)), css = fs.readFileSync(new URL('src/classic/classic.css', client), 'utf8'), match = fs.readFileSync(new URL('src/match/match.js', client), 'utf8');
  for (const [k, f] of Object.entries(STATE_ART)) { assert.ok(fs.existsSync(new URL('public/assets/ui/state/' + f, client)), f); assert.ok(css.includes(`var(--art-${k})`), k); }
  assert.match(match, /Object\.values\(STATE_ART\)/); assert.match(match, /Object\.values\(BOARD_ART\)/); assert.match(match, /CHARMS\.map/);
  for (const [k, f] of Object.entries(BOARD_ART)) { assert.ok(fs.existsSync(new URL('public/assets/ui/board/' + f, client)), f); assert.ok(css.includes(`var(--bf-${k})`), k); }
  for (const k of ['freeze', 'stealth', 'elusive', 'silence']) assert.ok(SIGNS[k], k);
});
test('damage numbers: every style has a material, weight follows the amount, and a number always goes away', async () => {
  const N = await import(new URL('src/classic/stage/numbers.js', client));
  for (const s of ['fire', 'ice', 'lightning', 'shadow', 'holy', 'heal', 'poison', 'arrow', 'wind', 'bullet', 'arcane']) assert.ok(N.LOOKS.includes(N.lookOf(s, false)), s);
  assert.equal(N.lookOf('physical', true), 'steel'); assert.equal(N.lookOf('physical', false), 'stone'); assert.equal(N.lookOf('fire', true), 'fire');
  assert.deepEqual([1, 2, 3, 4, 5, 7, 8, 30].map(N.weightOf), [0, 0, 1, 1, 2, 2, 3, 3]);
  for (let a = 1; a < 40; a++) assert.ok(N.sizeOfNumber(a + 1) >= N.sizeOfNumber(a) && N.sizeOfNumber(a) <= 138, String(a));
  const src = fs.readFileSync(new URL('src/classic/stage/numbers.js', client), 'utf8'); for (const l of N.LOOKS) assert.match(src, new RegExp(`\\n  ${l}: \\{ edge`)); assert.match(src, /setTimeout\(gone/);
});
test('breakable scenery: what breaks, when the crew comes, and that a new blow drives it away', async () => {
  const W = await import(new URL('src/classic/stage/wreck.js', client));
  assert.deepEqual([[2, false], [3, false], [5, false], [2, true], [4, true], [8, false]].map(([a, s]) => W.blowOf(a, s)), [0, 1, 2, 2, 3, 3]);
  const s = W.wreckState(['lantern', 'fountain']); assert.deepEqual(s.hit(1), []); assert.equal(s.turn(), null); assert.deepEqual(s.hit(2), ['lantern']); assert.deepEqual(s.hit(2), ['fountain']); assert.deepEqual(s.hit(3), []);
  assert.equal(s.turn(), null); assert.equal(s.turn(), 'lantern'); assert.equal(s.turn(), null, 'one job at a time'); s.flee(); assert.ok(s.broken('lantern')); assert.ok(s.turn()); s.mended(); assert.ok(s.turn()); s.mended(); assert.ok(!s.broken('lantern') && !s.broken('fountain')); assert.equal(s.turn(), null);
  for (const f of ['wreck_ald_fountain', 'crew_mossling', 'crew_hammer']) assert.ok(fs.existsSync(new URL(`public/assets/toys/${f}.webp`, client)), f);
  // every board: each clickable place has one prop that can break, with its picture; and each place knows a tap, a run of taps and a tap in ruins
  const toys = fs.readFileSync(new URL('src/classic/stage/boardToys.js', client), 'utf8'), rec = fs.readFileSync(new URL('src/classic/fx/recipes.js', client), 'utf8'), snd = fs.readFileSync(new URL('src/match/sound.js', client), 'utf8');
  const SPOTS = { aldermere: ['water', 'rose', 'rune_lantern', 'brazier'], candlewick_court: ['book', 'gate', 'gems', 'rubble'], the_long_stair: ['bell', 'gems', 'brazier', 'gate'] };
  for (const [b, ks] of Object.entries(SPOTS)) { for (const k of ks) { const p = W.propAt(b, k); assert.ok(p, `${b} ${k}`); assert.ok(fs.existsSync(new URL(`public/assets/toys/wreck_${p}.webp`, client)), p); assert.match(toys, new RegExp(`k: '${k}', x:`)); assert.match(rec, new RegExp(`kind === '${k}_b'`)); } assert.equal(Object.values(W.PROPS[b]).filter((p) => p.spotKey).length, 4, b); }
  for (const [b, ps] of Object.entries(W.PROPS)) for (const [k, p] of Object.entries(ps)) { const [x, y, w] = p.box || [p.x, p.y, 0]; assert.ok(p.x >= x && p.x <= x + (w || 1) && p.y >= y && p.y <= y + (w || 1), `${b} ${k}: it breaks where its picture is`); if (p.mendSfx) assert.match(snd, new RegExp(`\\b${p.mendSfx}: \\(a, t`), p.mendSfx); }
  assert.doesNotMatch(toys + JSON.stringify(W.PROPS), /toy_lantern|toy_poring|"lantern":/, 'the lantern and the pink Mossling were taken off the boards');
  assert.equal(W.propAt('aldermere', 'book'), null); for (const f of ['src/match/match.js', 'src/classic/stage/wreck.js']) for (const m of fs.readFileSync(new URL(f, client), 'utf8').matchAll(/'(crew_\w+)'/g)) assert.ok(fs.existsSync(new URL(`public/assets/toys/${m[1]}.webp`, client)), `${f}: ${m[1]}`); assert.match(fs.readFileSync(new URL('src/classic/stage/wreck.js', client), 'utf8'), /X\.toys\.settle\(spec\[k\]\.spotKey\)/, 'a blown-out candle does not hang over the ruins');
});

test('a keyword sign carries its own size: pages without classic.css (My Collection) showed it as wide as its box', async () => {
  const { signImg } = await import(new URL('../../../apps/web-client/src/classic/symbols.js', import.meta.url)); for (const k of ['taunt', 'domain']) assert.match(signImg(k), /width="24" height="24"/, k);
});
test('every Secret Trap goes off in its own manner, and the event says who set it off and what it was going for', async () => {
  const { createTraps } = await import(new URL('src/classic/fx/traps.js', client)), { MARK } = await import(new URL('src/classic/stage/trap.js', client)), t = createTraps({});
  for (const [id, d] of Object.entries(D.CARDS)) if (d.isSecret) assert.ok(t.trapKnown(id) && MARK[id], id);
  const g = E.createGame({ cards: D.CARDS, heroes: D.HEROES, quests: D.QUESTS, kafra: D.KAFRA_POOLS, hero0: 'archer', hero1: 'archer', seed: 3 }), m = { uid: g.uid++, id: 'neu_ghoul', side: 0, name: 'Ghoul', atk: 2, hp: 9, maxHp: 9, attacks: 1, sick: false };
  g.active = 0; g.players[0].board = [m]; g.players[1].secrets = [{ uid: g.uid++, id: 'ar_landmine' }]; g.events.length = 0; E.attack(g, 0, { side: 0, kind: 'minion', uid: m.uid }, { side: 1, kind: 'hero' });
  const e = g.events.find((x) => x.type === 'secret'); assert.deepEqual([e.on, e.target.uid, e.to], ['hero_attacked', m.uid, { side: 1, kind: 'hero' }]);
});

test('a spell that takes shape first: every form belongs to a spell, can be let go or dropped, and every palette reaches the shader', async () => {
  const { createForms } = await import(new URL('src/classic/fx/forms.js', client)), none = () => null, now = (d, f) => { if (f) f(1, 0.016); return Promise.resolve(); };
  let runs = 0; const run = (d, f) => (runs++ < 400 ? now(d, f) : new Promise(() => {})), F = createForms({ add: (k, x, y, o) => ({ x, y, ...o }), run, after: (s, f) => Promise.resolve().then(f), safe: (p) => p, sfx: none, base: { stageDim: none }, shake: none, camera: none, glow: none, light: none, sparks: none, stars: none, crystals: none, smoke: none, arc: none, flame: none, sprite: none, impact: none, iceBurst: none, ok: (p) => !!p });
  assert.ok(F.formIds().length >= 3);
  for (const id of F.formIds()) {
    assert.equal(D.CARDS[id] && D.CARDS[id].type, 'spell', id); assert.ok(F.formNeed(id) > 0 && F.formNeed(id) <= 1.2, id);
    const p = { x: 800, y: 700 }, q = { x: 800, y: 260 }; runs = 0; const h = F.formHold(id, p); assert.ok(h && h.launch && h.drop && h.age() >= 0, id); await h.launch(q, 1, [q, q, q]); if (h.shot) for (let i = 0; i < 3; i++) await h.shot(i, q); assert.ok(h.gone && h.off, id);
    runs = 0; const d = F.formHold(id, p); d.drop(); assert.ok(d.off, id);
  }
  // every other spell with a strike of its own has something to hold, and it can be let go, thrown or dropped
  const H = await import(new URL('src/classic/helpers.js', client)), kinds = new Set(F.thingKinds()), p = { x: 800, y: 700 }, q = { x: 800, y: 260 };
  for (const [id, c] of Object.entries(D.CARDS)) { if (c.type !== 'spell' || c.isSecret) continue; const strike = H.strikeOf(c); if (F.formIds().includes(id)) continue; if (strike) assert.ok(kinds.has(strike[1]), `${id}: ${strike[1]} has no line in THING (fx/forms.js)`);
    for (const end of ['launch', 'toss', 'drop']) { runs = 0; const h = F.formHold(id, p, { strike, style: H.vfxStyleOf(c) }); await h[end](q); assert.ok(h.off && h.gone, `${id} ${end}`); } }
  const gl = fs.readFileSync(fileURLToPath(new URL('src/classic/fx/gl.js', client)), 'utf8'), block = gl.slice(gl.indexOf('const PALETTES = {'), gl.indexOf('const PI =')); assert.equal(+gl.match(/uniform vec3 u_pal\[(\d+)\]/)[1], 3 * block.match(/\w+: \['#/g).length);
});

test('the cast bar belongs to Ragnarok spells that are not instant', async () => {
  const { CAST } = await import(new URL('src/classic/stage/cast.js', client));
  for (const [id, s] of Object.entries(CAST)) assert.ok(D.CARDS[id] && D.CARDS[id].type === 'spell' && s > 0 && !/^(jjk|sk|sl|rz)_/.test(id), id);
  for (const id of ['th_sonic_b', 'ar_arr_show', 'sw_magnum', 'mc_mammon', 'sig_lex_aeterna']) assert.ok(!CAST[id], id);
});

test('Sound off silences the music too, at once, and it goes on from the same place; the built-in tune is written ahead into the audio clock', async () => {
  const notes = [], played = [], param = (v = 1) => ({ value: v, log: [], setValueAtTime(x) { this.value = x; }, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime(x) { this.log.push(x); this.value = x; } });
  const node = (x = {}) => Object.assign({ connect: (n) => n, disconnect() {}, gain: param(), frequency: param(), Q: param(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }, x);
  class AC { constructor() { this.currentTime = 10; this.state = 'running'; this.destination = node(); this.sampleRate = 44100; } createGain() { return node(); } createDynamicsCompressor() { return node(); } createWaveShaper() { return node(); } createBiquadFilter() { return node(); } createMediaElementSource() { return node(); }
    createOscillator() { return node({ start: (t) => notes.push(t), stop() {} }); } }
  const keep = { AudioContext: globalThis.AudioContext, Audio: globalThis.Audio, document: globalThis.document }; globalThis.AudioContext = AC; globalThis.document = { hidden: false, addEventListener() {}, removeEventListener() {} };
  globalThis.Audio = class { constructor() { this.paused = true; this.currentTime = 0; this.readyState = 4; played.push(this); } play() { this.paused = false; return Promise.resolve(); } pause() { this.paused = true; } removeAttribute() {} load() {} };
  try {
    const S = await import(new URL('src/match/sound.js', client)), ac = S.audioCtx(), music = S.out(ac).music.gain; if (S.isMuted()) S.toggleMuted();
    S.setTheme(['archer', 'thief'], (u) => u, [1, 1]); assert.equal(S.bgmPlay(true), true); const song = played[0]; assert.equal(song.paused, false); song.currentTime = 33;
    S.toggleMuted(); assert.equal(song.paused, true, 'the song stops'); assert.equal(music.value, 0); S.toggleMuted(); assert.equal(song.paused, false); assert.equal(song.currentTime, 33, 'it goes on where it was'); assert.equal(music.value, 1); S.bgmPlay(false);
    S.setTheme([]); assert.equal(S.bgmPlay(true), true); assert.ok(notes.length >= 2 && Math.min(...notes) >= 10.04 && Math.max(...notes) > 10.4, 'ahead of the clock'); S.toggleMuted(); const n = notes.length; ac.currentTime = 14; await new Promise((r) => setTimeout(r, 450)); assert.equal(notes.length, n, 'silent while muted');
    S.toggleMuted(); assert.ok(notes.length > n && notes.at(-1) >= 14); S.bgmPlay(false);
    S.toggleMuted(); assert.equal(S.bgmPlay(true), false, 'muted: nothing is streamed'); const m = notes.length; assert.equal(S.bgmNow(), null); S.toggleMuted(); assert.ok(notes.length > m, 'Sound on: the music the match asked for begins'); S.bgmPlay(false);
  } finally { Object.assign(globalThis, keep); }
});
test('no sound the game asks for is silent while the recordings load', () => {
  const s = fs.readFileSync(new URL('src/match/sound.js', client), 'utf8'); assert.doesNotMatch(s, /or\('[a-z_]+', null/); for (const k of ['error', 'pick', 'lock']) assert.match(s, new RegExp(`\\b${k}: \\(`)); assert.doesNotMatch(s, /setInterval/);
});

test('presence: a light blow does not move a healthy Hero, and what a won match is stamped with', async () => {
  const A = await import(new URL('src/classic/stage/aura.js', client)), D = await import(new URL('src/match/deeds.js', client));
  assert.deepEqual([[1, 29, 30], [2, 18, 30], [3, 27, 30], [2, 17, 30], [2, 48, 80], [0, 30, 30]].map((x) => A.shrugs(...x)), [true, true, false, false, true, false]);
  const cards = { blade: { type: 'weapon', forged: true }, sword: { type: 'weapon' }, imp: { type: 'minion', forged: true }, bolt: { type: 'spell' } }, H = (side) => ({ kind: 'hero', side });
  const dmg = (side, hp0, hp, x = {}) => ({ type: 'dmg', ref: H(side), amt: hp0 - hp, hp0, hp, ...x }), run = (evs, saved, resumed) => D.seeDeeds(D.newDeeds(saved, resumed), evs, { cards, snap: { 7: { id: 'imp' } } }), of = (d, o = {}) => D.stampsOf(d, { won: true, tier: 2, cards, ...o });
  assert.deepEqual(of(run([{ type: 'play', side: 0, id: 'blade' }, { type: 'turn' }, { type: 'attack', from: H(0), to: H(1) }, dmg(1, 3, -5)]), { tier: 3 }), ['overkill', 'untouched', 'forged', 'job3']);
  assert.deepEqual(of(run([dmg(0, 30, 29), { type: 'attack', from: { kind: 'minion', side: 0, uid: 7 }, to: H(1) }, dmg(1, 3, -4)])), ['forged'], '4 below zero is not enough, one lost Health is not untouched');
  assert.deepEqual(of(run([dmg(0, 30, 30), { type: 'play', side: 0, id: 'imp' }, { type: 'power', side: 0 }, dmg(1, 1, 0)])), ['untouched'], 'Armor took it; a Hero Power is no forged card');
  assert.deepEqual(of(run([{ type: 'play', side: 0, id: 'sword' }, { type: 'attack', from: H(0), to: H(1) }, dmg(1, 1, 0)], null, true)), [], 'an older saved match claims nothing');
  assert.deepEqual(of(run([dmg(1, 3, -9)]), { won: false }), []);
  const src = fs.readFileSync(new URL('src/classic/stage/aura.js', client), 'utf8'); assert.doesNotMatch(src, /\bawait\b|pendingFx/, 'show only: nothing waits for it'); assert.match(src, /prefers-reduced-motion/); assert.match(src, /V\.SPEED/);
});

test('the enemy answers low Health when it can be heard, and only Brutes and Insects growl', async () => {
  const A = await import(new URL('src/classic/stage/aura.js', client)), tribe = (re) => { const c = Object.values(D.CARDS).find((x) => x.type === 'minion' && re.test(x.name)); return c && (c.tribe || c.race); };
  const NAMES = { boss_pharaoh: 'Pharaoh', boss_baphomet: 'Baphomet', boss_doppel: 'Doppelganger' };
  const bosses = Object.entries(D.HEROES).filter(([id]) => /^boss_/.test(id)); assert.equal(bosses.length, 23);
  for (const [id, h] of bosses) { const n = NAMES[id] || h.name.replace(/^Overlord /, ''), r = tribe(new RegExp('^' + n)); assert.ok(r, `${id} ${n}`); assert.equal(A.BEASTS.has(id), ['Brute', 'Insect'].includes(r), `${id} is ${r}`); }
  const was = globalThis.document, V = { SPEED: 1, closeUp: false, lastG: { players: [{ heroId: 'magician', maxHp: 30 }, { heroId: 'boss_eddga', maxHp: 30 }] } }, made = [];
  const node = () => ({ style: {}, classList: { toggle() {} }, appendChild() {}, remove() {}, animate: () => ({ finished: new Promise(() => {}) }) }); globalThis.document = { querySelector: () => null, createElement: () => { const n = node(); made.push(n); return n; } };
  try {
    const a = A.mountAura({ $: () => node(), V, sfx: {}, VFX: {}, centerOf: () => ({ x: 0, y: 0 }), rootEl: node() }), hit = (hp0, amt) => a.hit({ ref: { kind: 'hero', side: 1 }, amt, hp0, hp: hp0 - amt }, false), said = () => a.state().said;
    hit(30, 7); assert.equal(said(), 1); hit(12, 6); assert.equal(said(), 1, 'one word a turn'); a.turn(); hit(6, 1); assert.equal(said(), 2, 'the word that was not heard comes next time'); a.turn(); hit(5, 1); assert.equal(said(), 2, 'once');
    a.turn(); hit(14, 7); assert.equal(said(), 3, 'healed and brought low again'); assert.equal(made.at(-1).textContent, '!!!'); V.lastG.players[1].heroId = 'boss_dark_lord'; a.turn(); hit(30, 7); assert.notEqual(made.at(-1).textContent, 'Grrr!');
  } finally { globalThis.document = was; }
});
test('the repair crew never waits for an aim that belongs to another board or to a crew that ran', () => {
  const src = fs.readFileSync(new URL('src/classic/stage/wreck.js', client), 'utf8'); for (const f of [/setBoard\(key\) \{[\s\S]*?crew = \[\]/, /function flee\(\) \{[^}]*?st\.flee\(\)/]) assert.match(src.match(f)[0], /stare\(false\)/);
});
test('a Hero Power is a card like the others: the painted frame of its class, the Overlord frame for a boss', async () => {
  const K = await import(new URL('src/classic/cardSkin.js', client)), g = { heroes: D.HEROES, quests: D.QUESTS }, skin = (id) => K.skinOf(K.powerCard(D.HEROES[id].power, id, g));
  for (const [id, want] of [['shadowmonarch', 'shadowmonarch'], ['novice', 'novice'], ['knight', 'swordsman'], ['rune_knight', 'swordsman'], ['royal_guard', 'swordsman'], ['shadow_chaser', 'thief'], ['genetic', 'merchant'], ['boss_eddga', 'mvp']]) assert.equal(skin(id), want, id);
  for (const id of Object.keys(D.HEROES)) assert.notEqual(skin(id), 'neutral', id);
});
test('FORGED FINISHER goes by the weapon in the hand and by the minion whose Deathrattle struck', async () => {
  const S = await import(new URL('src/match/deeds.js', client)), cards = { f: { type: 'weapon', forged: true }, p: { type: 'weapon' }, m: { type: 'minion', forged: true } }, H = (side) => ({ kind: 'hero', side }), dead = { type: 'dmg', ref: H(1), hp0: 2, hp: 0, amt: 2 }, swing = { type: 'attack', from: H(0), to: H(1) };
  const snap = (w, row = {}) => Object.defineProperty({ ...row }, 'weapons', { value: [w, null], enumerable: false }), forged = (evs, sn, d = S.newDeeds()) => S.stampsOf(S.seeDeeds(d, evs, { cards, snap: sn }), { won: true, cards }).includes('forged');
  assert.ok(forged([swing, dead], snap('f')), 'an effect put it in the hand'); const d = S.newDeeds(); d.weapon = 'f'; assert.ok(!forged([swing, dead], snap('p'), d), 'the forged one was replaced by an effect');
  assert.ok(forged([{ ...dead, dr: 7 }], snap(null, { 7: { id: 'm', side: 0 } }))); assert.ok(!forged([{ ...dead, dr: 7 }], snap(null, { 7: { id: 'm', side: 1 } })), 'their own minion');
});
test('phones: nothing on the table pulses for ever by a filter or a shadow; the layers of the stage have names in one order', () => {
  const css = fs.readFileSync(new URL('src/classic/classic.css', client), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''), block = (from) => { let d = 1, j = css.indexOf('{', from) + 1; const i = j; for (; d; j++) d += css[j] === '{' ? 1 : css[j] === '}' ? -1 : 0; return css.slice(i, j - 1); };
  const coarse = [...css.matchAll(/@media \(pointer:coarse\)/g)].map((m) => block(m.index)).join('\n'), heavy = [...css.matchAll(/@keyframes ([\w-]+)/g)].filter((m) => /filter:|box-shadow:/.test(block(m.index))).map((m) => m[1]), bad = [];
  for (const n of heavy) { const users = [...css.matchAll(new RegExp(`([^{}]+)\\{[^{}]*animation(?:-name)?:[^;{}]*\\b${n}\\b([^;{}]*)`, 'g'))]; assert.ok(users.length, `${n} is used by nothing`); for (const [, sel, rest] of users) if (/infinite/.test(rest) && !/^\s*\.(pk|go)-/.test(sel)) for (const one of sel.trim().split(',')) if (!coarse.includes(one.trim())) bad.push(`${n}: ${one.trim()}`); }
  assert.deepEqual(bad, []); assert.match(css, /\.deck\.empty \.deck-pile \.stack::after\{display:none\}/, 'an empty deck shows no card back over its warning'); { const man = JSON.parse(fs.readFileSync(new URL('../../../packages/shared-data/src/assets-manifest.json', import.meta.url), 'utf8')); for (const b of Object.keys(man.BOARDS)) assert.ok(fs.existsSync(new URL(`public/assets/ui/board/deck_rest_${b}.webp`, client)), `the decks have no landing on ${b}`); }
  const z = [...css.matchAll(/--z-([\w-]+):(\d+);/g)], v = z.map((m) => +m[2]); assert.ok(z.length >= 20); assert.deepEqual(v, [...v].sort((a, b) => a - b)); for (const [, n] of z) assert.ok(css.includes(`var(--z-${n})`), n);
  for (const s of ['#boardToys', '#wreck', '#fx', '#toast', '#hand', '.overlay']) assert.match(css, new RegExp(`[}\\s,]${s}\\{[^}]*z-index:var\\(--z-`), s);
});

test('a phone keeps its frames and its sharpness: sheets go up in strips, a film does not turn to mosaic after two long frames', async () => {
  const G = await import(new URL('src/classic/fx/governor.js', client)), read = (f) => fs.readFileSync(new URL(f, client), 'utf8'), run = (g, l) => l.reduce((_, ms) => g.frame(ms), 0), many = (n, ms) => Array(n).fill(ms);
  assert.equal(run(G.createFilmGovernor(1.6, 2), [66, 66, 66, ...many(8, 16), 66, 66]), 1.6, 'a picture being unpacked is not a slow phone');
  const slow = G.createFilmGovernor(1.6, 2); assert.equal(run(slow, many(200, 40)), G.FILM_LOWEST); assert.ok(slow.fell()); assert.equal(run(G.createFilmGovernor(1.15, 2), many(80, 16)), 2);
  const gl = read('src/classic/fx/gl.js'); assert.doesNotMatch(gl, /texImage2D\([^;]*UNSIGNED_BYTE, (atlas|s\.im)\)/, 'never a whole sheet in one frame'); assert.match(gl, /texSubImage2D\(gl\.TEXTURE_2D, 0, 0, y, w, n,/); assert.match(gl, /BITMAP = [^;]*!IS_WEBKIT/);
  // every picture a film blows up to the whole screen has a large version
  const film = read('src/classic/stage/film.js'), ids = [...film.match(/FILM_OF = \{([^}]*)\}/)[1].matchAll(/(\w+): '/g)].map((m) => m[1]), man = JSON.parse(fs.readFileSync(new URL('../../../packages/shared-data/src/assets-manifest.json', import.meta.url), 'utf8')), HD = new Set(man.HD), miss = [];
  for (const id of ids) { const c = D.CARDS[id]; if (!c) continue; const u = man.CARD_ARTS[c.artKey]; if (u && !HD.has(u.split('/').pop())) miss.push(`${id} ${u}`); } for (const c of Object.values(D.CARDS)) { const u = man.CARD_ARTS[c.artKey]; if (c.rarity === 'legend' && ['minion', 'spell'].includes(c.type) && u && !HD.has(u.split('/').pop())) miss.push(`cut-in ${c.id} ${u}`); } assert.deepEqual(miss, []); for (const f of ['card_fire.webp', 'card_sig_asura_strike.webp']) assert.ok(fs.existsSync(new URL(`public/assets/hd/${f}`, client)), f);
});

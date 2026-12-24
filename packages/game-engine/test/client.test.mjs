// The parts of the web client that decide what a player keeps (save file, daily quests, Weekly Run, running match, offline version), run in
// plain Node: the bundler's aliases are resolved here and localStorage is a Map.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = new URL('../../../', import.meta.url), client = new URL('apps/web-client/', root);
const ALIAS = { '@engine/': new URL('packages/game-engine/src/', root), '@shared/': new URL('packages/shared-data/src/', root) };
registerHooks({
  resolve(spec, ctx, next) { for (const [k, base] of Object.entries(ALIAS)) if (spec.startsWith(k)) return { url: new URL(spec.slice(k.length), base).href, shortCircuit: true }; return next(spec, ctx); },
  load(url, ctx, next) {
    if (!url.startsWith(root.href) || url.includes('/node_modules/')) return next(url, ctx);
    const u = new URL(url), text = fs.readFileSync(fileURLToPath(u), 'utf8');
    if (u.search === '?raw') return { format: 'module', source: `export default ${JSON.stringify(text)}`, shortCircuit: true };
    if (u.pathname.endsWith('.json')) return { format: 'module', source: `export default ${text}`, shortCircuit: true };
    return { format: 'module', source: text.replaceAll('import.meta.env.BASE_URL', '"/"').replaceAll('import.meta.env', '({})'), shortCircuit: true };
  }
});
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

// AUTO is the player's to switch off at any moment: not one move and not the end of the turn may follow
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const FILE = new URL('../../../apps/web-client/src/match/turns.js', import.meta.url), at = (p) => JSON.stringify(new URL(p, import.meta.url).href);
// turns.js without the build's aliases: `sleep` is ours, so a test can act in the middle of any wait
const src = fs.readFileSync(FILE, 'utf8').replace(/import \{ sleep \} from '.\/shared.js';/, 'const sleep = (ms) => globalThis.__turnSleep(ms);').replace("'@engine/rules.js'", at('../src/rules.js')).replace("'./clock.js'", at('../../../apps/web-client/src/match/clock.js')).replace("'./deeds.js'", at('../../../apps/web-client/src/match/deeds.js'));
const { mountTurns } = await import(`data:text/javascript;base64,${Buffer.from(src).toString('base64')}`);

async function auto(offAt) { // plays AUTO with a bot of three moves; AUTO is switched off during the wait of `offAt` ms
  const log = [], g = { over: false, active: 0, pending: null, events: [], players: [{}, {}] }, st = { auto: true, gone: false, busy: false, fx: Promise.resolve(), pendingFx: 0 };
  let left = 3; const E = { aiPlan: (_, side) => (side === 0 && left > 0 ? () => { left--; log.push('move'); return true; } : null), endTurn: () => { log.push(`end ${g.active}`); if (g.active === 1) { g.over = true; } g.active = 1; }, resolvePending() {}, aiPendingChoice() {}, startTurn() {} };
  const any = () => new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 1 : k === 'then' ? undefined : any()), apply: () => undefined }), S = new Proxy({ getSpeed: () => 1, $: () => null }, { get: (o, k) => (k in o ? o[k] : any()), set: (o, k, v) => ((o[k] = v), true) });
  const M = { g, st, S, E, cards: {}, render() {}, save() {}, hints: null, input: { flush() {}, cancel() {} } }; let used = false;
  globalThis.__turnSleep = async (ms) => { if (ms === offAt && !used) { used = true; st.auto = false; } };
  const T = mountTurns(M) || M; await (T.autoLoop || M.turns?.autoLoop || M.autoLoop)(); for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); return { log, st, g };
}
test('AUTO left on plays its moves and ends the turn', async () => { const { log } = await auto(-1); assert.deepEqual(log.slice(0, 4), ['move', 'move', 'move', 'end 0']); });
test('AUTO switched off while the bot thinks: the move is not made', async () => { const { log, st, g } = await auto(16); assert.deepEqual(log, []); assert.equal(g.active, 0); assert.equal(st.busy, false); });
test('AUTO switched off just before the turn would end: the turn stays with the player', async () => { const { log, g } = await auto(200); assert.deepEqual(log, ['move', 'move', 'move']); assert.equal(g.active, 0); });
test('the question about offline pictures stands at the top: the menu buttons along the bottom stay free', () => {
  const pwa = fs.readFileSync(new URL('../../../apps/web-client/src/pwa.js', import.meta.url), 'utf8'), ask = pwa.slice(pwa.indexOf('Download all art for offline play?'));
  assert.match(ask.slice(0, ask.indexOf('\n')), /\], true\);$/); assert.match(pwa, /#roPwaToast\.top\{top:[^}]*bottom:auto/);
});

// Duel flow QA with REAL plays (Playwright): cards are played through the engine, never by injecting fake UI events.
// Needs a test bundle whose src/match/match.js render() also sets window.__T = { g, st, render, E, S, afterAction: M.afterAction }.
//   QA_URL=http://localhost:8811/index.html PLAYWRIGHT=/path/to/playwright/index.mjs node apps/web-client/qa/duel-flow-qa.mjs
const pw = await import(process.env.PLAYWRIGHT || 'playwright');
const chromium = pw.chromium || pw.default.chromium, URL = process.env.QA_URL || 'http://localhost:8811/index.html';
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); await page.addInitScript(() => localStorage.setItem('ro_qa_no_tutorial', '1'));
const failures = [], notes = [], errors = [];
const check = (name, ok, info = '') => { (ok ? notes : failures).push(`${name}${info === '' ? '' : ` — ${typeof info === 'string' ? info : JSON.stringify(info)}`}`); };
page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|fonts\.g/.test(m.text())) errors.push(m.text()); });
await page.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
process.on('uncaughtException', (e) => { console.log('CRASH', e.message.split('\n')[0]); notes.forEach((n) => console.log('  ok  ' + n)); failures.forEach((f) => console.log('FAIL  ' + f)); console.log(errors.slice(0, 5)); process.exit(1); });
const idle = (ms = 20000) => page.waitForFunction(() => window.__T.st.pendingFx === 0, null, { timeout: ms });
const start = async () => {
  await page.goto(URL); await page.waitForSelector('#bDuel'); await page.click('#bDuel'); await page.waitForTimeout(400);
  await page.evaluate(() => [...document.querySelectorAll('.hp-deck[data-deck]')].find((d) => /30\/30/.test(d.textContent))?.click()); await page.waitForTimeout(150);
  await page.evaluate(() => document.getElementById('hpPlay').click()); await page.waitForSelector('#mullOk', { timeout: 8000 });
  await page.click('#mullOk'); await page.waitForTimeout(300); await idle();
  await page.evaluate(() => { // helpers + a clean board, your turn, 10 mana
    const T = window.__T, g = T.g; window.Q = {
      clear() { for (const p of g.players) { p.hand = []; p.board = []; p.secrets = []; p.quest = null; p.weapon = null; p.armor = 0; p.hp = p.maxHp = 30; p.mana = p.maxMana = 10; } T.st.left = 60; T.render(); },
      put(side, id, over = {}) { const d = g.cards[id], m = { uid: g.uid++, id, side, name: d.name, isLocation: false, atk: d.atk, hp: d.hp, maxHp: d.hp, attacks: 1, sick: false, frozen: false, counter: 0, spellDmg: 0, dr: d.deathrattle || null, ...over }; m.maxHp = Math.max(m.maxHp, m.hp); g.players[side].board.push(m); return m; },
      play(id, target = null, side = 0) { g.players[side].hand.push({ uid: g.uid++, id }); const ok = T.E.playCard(g, side, g.players[side].hand.length - 1, target); T.afterAction(); return ok; },
      ref: (m) => ({ side: m.side, kind: 'minion', uid: m.uid }), hero: (side) => ({ side, kind: 'hero' }), hpText: (side) => +document.querySelector(`#hero-${side} .badge.hp b`).textContent
    }; window.Q.clear();
  });
};
const branchQuest = () => page.evaluate(() => { const q = window.__T.g.quests; return Object.keys(q).find((k) => (q[k].branches || []).length >= 2); });

// 1. a trap kills the attacker while the quest completes: the choice opens on your own turn and the match goes on
await start();
{ const quest = await branchQuest();
  const r = await page.evaluate((qid) => { const { g, E, afterAction } = __T; const a = Q.put(0, 'rz_tok_wisp', { hp: 1 }); g.players[1].secrets = [{ uid: g.uid++, id: 'ar_landmine' }]; g.players[0].quest = { id: qid, progress: g.quests[qid].goal - 1 };
    E.attack(g, 0, Q.ref(a), Q.hero(1)); afterAction(); return { pending: g.pending && g.pending.type, active: g.active }; }, quest);
  check('trap + quest: job choice opens on your turn', r.pending === 'branch' && r.active === 0, r);
  await idle(); await page.waitForSelector('[data-branch="0"]'); await page.click('[data-branch="0"]'); await idle();
  await page.click('#endTurn'); const back = await page.waitForFunction(() => __T.g.active === 0 && !__T.st.busy && !__T.st.pendingFx, null, { timeout: 60000 }).then(() => true, () => false);
  check('trap + quest: the match continues after the enemy turn', back); }

// 2. a minion played from hand: appears once, Battlecry flies from the minion, Legendary landing plays
await page.evaluate(() => { __T.S.fxStats = { aoe: 0, proj: 0 }; Q.clear(); });
{ const r = await page.evaluate(async () => { const { g, S } = __T, foe = Q.put(1, 'rz_tok_wisp', { hp: 20 }); __T.render();
    const id = Object.keys(g.cards).find((k) => g.cards[k].type === 'minion' && !g.cards[k].token && (g.cards[k].battlecry || {}).kind === 'damage' && g.cards[k].battlecry.target);
    const from = []; const cast = S.VFX.castProjectile; Q.play(id, Q.ref(foe)); const uid = g.players[0].board[0].uid; const early = !!document.querySelector(`.minion[data-uid="${uid}"]`);
    await new Promise((res) => { const t = setInterval(() => { if (!__T.st.pendingFx) { clearInterval(t); res(); } }, 30); });
    return { id, early, shown: !!document.querySelector(`.minion[data-uid="${uid}"]`), proj: S.fxStats.proj, hp: foe.hp }; });
  check('Battlecry minion (real play): projectile shown', r.shown && !r.early && r.proj >= 1 && r.hp < 20, r);
  const leg = await page.evaluate(async () => { const { g, S } = __T; Q.clear(); S.fxStats = { aoe: 0, proj: 0, legend: 0 }; const id = Object.keys(g.cards).find((k) => g.cards[k].type === 'minion' && !g.cards[k].token && g.cards[k].rarity === 'legend' && !g.cards[k].battlecry && g.cards[k].cost <= 10); if (!id) return { id }; Q.play(id); return { id }; });
  await idle(); if (leg.id) check('Legendary (real play): landing effect', (await page.evaluate(() => __T.S.fxStats.legend)) === 1, leg); }

// 3. Health counts down hit by hit instead of jumping to the final value
{ const r = await page.evaluate(async () => { const { g } = __T; Q.clear(); const seen = []; Q.play('ar_arr_show'); const end = g.players[1].hp; const first = Q.hpText(1); const t0 = performance.now();
    while (__T.st.pendingFx && performance.now() - t0 < 15000) { const v = Q.hpText(1); if (seen.at(-1) !== v) seen.push(v); await new Promise((f) => setTimeout(f, 15)); }
    if (seen.at(-1) !== Q.hpText(1)) seen.push(Q.hpText(1)); return { first, end, seen }; });
  check('Health badge follows each hit', r.first === 30 && r.seen.length >= 4 && r.seen.at(-1) === Math.max(0, r.end), r); }

// 4. Mine Trap: the minion is seen landing before the trap kills it
{ const r = await page.evaluate(async () => { const { g } = __T; Q.clear(); g.players[1].secrets = [{ uid: g.uid++, id: 'ar_blast_m' }]; Q.play('tk_sprint'); let seen = false; const t0 = performance.now();
    while (__T.st.pendingFx && performance.now() - t0 < 15000) { if (document.querySelector('#corpseLayer .corpse')) seen = true; await new Promise((f) => setTimeout(f, 15)); } return { seen, board: g.players[0].board.length, left: document.querySelectorAll('#corpseLayer .corpse').length }; });
  check('minion killed by a trap on arrival is still shown', r.seen && r.board === 0 && r.left === 0, r); }

// 4b. rows move the Hearthstone way: the dead dissolve in their own slot, the others hold, then glide once; nobody jumps
{ await page.evaluate(() => { window.Q.track = async (fn) => { const at = () => { const o = {}; for (const e of document.querySelectorAll('.minion[data-uid]')) { const s = document.getElementById('shaker').getBoundingClientRect(), r = e.getBoundingClientRect(), z = s.width / document.getElementById('shaker').offsetWidth / (window.Q.z0 ||= s.width / document.getElementById('shaker').offsetWidth); o[e.dataset.uid] = { x: (r.left + r.width / 2 - s.left) / z, y: (r.top + r.height / 2 - s.top) / z, // (the camera's zoom is not movement)
        dead: e.classList.contains('corpse') }; } return o; };
      const rows = [at()]; fn(); while (__T.st.pendingFx) { rows.push(at()); await new Promise(requestAnimationFrame); } rows.push(at()); return rows; }; });
  // how one minion travelled: total way vs direct way (> 1 = back and forth), moves while a body is still there
  const way = (rows, uid) => { const xs = rows.filter((r) => r[uid]).map((r) => r[uid].x), total = xs.slice(1).reduce((s, x, i) => s + Math.abs(x - xs[i]), 0), direct = Math.abs(xs.at(-1) - xs[0]), early = Math.max(0, ...rows.filter((r) => Object.values(r).some((m) => m.dead)).filter((r) => r[uid]).map((r) => Math.abs(r[uid].x - xs[0]))); return { total, direct, early }; };
  const trade = await page.evaluate(async () => { const { g, E, render, afterAction } = __T; Q.clear(); const me = [6, 1, 6].map((hp) => Q.put(0, 'rz_tok_wisp', { atk: 3, hp })), foe = [6, 1, 6, 6].map((hp) => Q.put(1, 'rz_tok_wisp', { atk: 2, hp, taunt: false })); render(); await new Promise((f) => setTimeout(f, 500));
    const rows = await Q.track(() => { E.attack(g, 0, Q.ref(me[1]), Q.ref(foe[1])); afterAction(); }); return { rows, dead: [me[1].uid, foe[1].uid], live: [me[0], me[2], foe[0], foe[2], foe[3]].map((m) => m.uid) }; });
  for (const u of trade.dead) { const w = trade.rows.filter((r) => r[u]), a = w[0][u], z = w.at(-1)[u]; check('trade: the dead minion dissolves in its own slot', Math.hypot(a.x - z.x, a.y - z.y) < 2.5, { dx: Math.round(z.x - a.x), dy: Math.round(z.y - a.y) }); }
  const t = trade.live.map((u) => way(trade.rows, u)); check('trade: the others hold still, then glide once', t.every((w) => w.early < 2.5 && w.total < w.direct + 4 && w.direct > 10), t.map((w) => `${w.early.toFixed(1)}/${w.total.toFixed(0)}/${w.direct.toFixed(0)}`).join(' '));
  const dr = await page.evaluate(async () => { const { g, render } = __T; Q.clear(); const m = [['rz_tok_wisp', 6], ['nv_por_egg', 1], ['rz_tok_wisp', 6], ['th_v_dust', 1], ['rz_tok_wisp', 6]].map(([id, hp]) => Q.put(1, id, { hp })); render(); await new Promise((f) => setTimeout(f, 500));
    const rows = await Q.track(() => Q.play('mg_fire_ball')); return { rows, live: [m[0], m[2], m[4]].map((x) => x.uid), row: g.players[1].board.map((x) => x.id), shown: [...document.querySelectorAll('#board-1 .minion')].map((e) => +e.dataset.uid).join() === g.players[1].board.map((x) => x.uid).join() }; });
  const d = dr.live.map((u) => way(dr.rows, u)); check('Last Breath tokens fill the gap; the row opens once, no back and forth', dr.shown && dr.row.join() === 'rz_tok_wisp,tok_poring,tok_poring,rz_tok_wisp,tok_poison_cloud,rz_tok_wisp' && d.every((w) => w.total < w.direct + 6), d.map((w) => `${w.total.toFixed(0)}/${w.direct.toFixed(0)}`).join(' '));
  const sum = await page.evaluate(async () => { const { render } = __T; Q.clear(); const m = [1, 2, 3].map(() => Q.put(0, 'rz_tok_wisp', { hp: 5 })); render(); await new Promise((f) => setTimeout(f, 500)); return { rows: await Q.track(() => Q.play('tk_sprint')), live: m.map((x) => x.uid) }; });
  const jump = Math.max(...sum.live.map((u) => { const n = sum.rows.filter((r) => r[u]).map((r) => r[u].x); return new Set(n.map((x) => Math.round(x))).size; })); check('playing a minion: the row makes room smoothly (no teleport)', jump >= 5, `${jump} positions`); }

// 5. Freeze (Storm Gust) is visible, and the combat log keeps moving past 120 lines
{ const r = await page.evaluate(async () => { const { g, render } = __T; Q.clear(); const m = Q.put(1, 'rz_tok_wisp', { hp: 9 }); render(); Q.play('mg_storm_g'); while (__T.st.pendingFx) await new Promise((f) => setTimeout(f, 30));
    const ice = !!document.querySelector(`.minion[data-uid="${m.uid}"] .m-frozen`); g.players[0].mana = 10; for (let i = 0; i < 160; i++) { g.players[0].hand.push({ uid: g.uid++, id: 'ember_coin' }); __T.E.playCard(g, 0, g.players[0].hand.length - 1, null); g.events.length = 0; } render();
    const a = document.querySelector('#log li:last-child').textContent; g.players[0].mana = 10; const before = g.logSeq; Q.play('nv_por_bud'); while (__T.st.pendingFx) await new Promise((f) => setTimeout(f, 30)); return { ice, len: g.log.length, moved: g.logSeq > before && document.querySelector('#log li:last-child').textContent !== a }; });
  check('Storm Gust freezes and shows the ice', r.ice); check('combat log keeps updating when full', r.len === 120 && r.moved, r); }

// 6. the turn timer keeps running during Discover, is shown in the window, and picks for you when it runs out
{ await page.evaluate(() => { Q.clear(); __T.st.timer = true; __T.st.left = 4; Q.play('ro_old_card_album'); }); await page.waitForSelector('[data-disc]', { timeout: 8000 }); await page.waitForTimeout(1300);
  const shown = await page.evaluate(() => document.querySelector('#pendTimer')?.textContent || ''); check('timer shown inside Discover', /[0-4]/.test(shown), shown);
  const done = await page.waitForFunction(() => !__T.g.pending && __T.g.active === 1, null, { timeout: 12000 }).then(() => true, () => false); check('timer runs out during Discover: choice made, turn ends', done);
  await page.waitForFunction(() => __T.g.active === 0 && !__T.st.busy && !__T.st.pendingFx, null, { timeout: 60000 }); }

// 7. an exception in the enemy's turn never locks the board
{ await page.evaluate(() => { Q.clear(); const p = __T.g.players[1]; let n = 0; Object.defineProperty(p, 'hand', { configurable: true, get() { if (__T.g.active === 1 && ++n > 3) throw new Error('QA: broken AI turn'); return this._h || (this._h = []); }, set(v) { this._h = v; } }); });
  await page.click('#endTurn'); const ok = await page.waitForFunction(() => __T.g.active === 0 && !__T.st.busy && !document.getElementById('endTurn').disabled, null, { timeout: 30000 }).then(() => true, () => false);
  check('error in the enemy turn: control returns to you', ok); errors.splice(0, errors.length, ...errors.filter((e) => !/QA: broken AI turn/.test(e))); }

// 8. the result is saved at once but shown only after the last hit has landed
await start();
{ const r = await page.evaluate(async () => { const { g, E, st, afterAction, render } = __T, games = () => JSON.parse(localStorage.getItem('ro_duel_store_v2')).stats?.games || 0; const n0 = games(); g.players[1].hp = 2; const a = Q.put(0, 'rz_tok_wisp', { atk: 5, hp: 5 }); render();
    E.attack(g, 0, Q.ref(a), Q.hero(1)); afterAction(); const t0 = performance.now(); let modalEarly = false, saved = 0; while (st.pendingFx && performance.now() - t0 < 15000) { if (/Victory|ชนะ/.test(document.querySelector('#clsModal').textContent) || st.presented) modalEarly = true; if (!saved && games() > n0) saved = performance.now() - t0; await new Promise((f) => setTimeout(f, 15)); }
    if (!saved && games() > n0) saved = performance.now() - t0; await new Promise((f) => setTimeout(f, 60)); return { modalEarly, saved: games() - n0, presented: !!st.presented, modal: /Victory/.test(document.querySelector('#clsModal').textContent) }; });
  check('victory screen waits for the final hit', !r.modalEarly && r.presented && r.modal && r.saved === 1, r); }

// 9. AUTO plays a whole match to its end
await start();
{ await page.evaluate(() => { localStorage.setItem('ro_duel_speed_v2', '2'); }); await page.evaluate(() => { const b = document.getElementById('speedBtn'); if (!/2/.test(b.textContent)) b.click(); }); await page.click('#autoBtn');
  const done = await page.waitForFunction(() => __T.g.over && __T.st.presented, null, { timeout: 420000 }).then(() => true, () => false);
  check('AUTO finishes a full match', done, await page.evaluate(() => ({ turn: __T.g.turn, winner: __T.g.winner, active: __T.g.active, pending: __T.g.pending?.type || null, corpses: document.querySelectorAll('#corpseLayer > *').length, hidden: [...document.querySelectorAll('#hand .card')].filter((c) => c.style.visibility === 'hidden').length }))); }
check('no page errors', errors.length === 0, errors.slice(0, 5));
await browser.close();
notes.forEach((n) => console.log('  ok  ' + n)); failures.forEach((f) => console.log('FAIL  ' + f));
console.log(failures.length ? `\n${failures.length} FAILED` : '\nall duel flow checks passed'); process.exit(failures.length ? 1 : 0);

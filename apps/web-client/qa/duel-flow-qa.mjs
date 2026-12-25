// Duel flow QA with REAL plays (Playwright): cards are played through the engine, never by injecting fake UI events.
// Needs a test bundle whose src/match/match.js render() also sets window.__T = { g, st, render, E, S, afterAction: M.afterAction }.
//   QA_URL=http://localhost:8811/index.html PLAYWRIGHT=/path/to/playwright/index.mjs node apps/web-client/qa/duel-flow-qa.mjs
const pw = await import(process.env.PLAYWRIGHT || 'playwright');
const chromium = pw.chromium || pw.default.chromium, URL = process.env.QA_URL || 'http://localhost:8811/index.html';
const browser = await chromium.launch(), page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); await page.addInitScript(() => localStorage.setItem('ro_qa_no_tutorial', '1'));
const failures = [], notes = [], errors = [];
const check = (name, ok, info = '') => { (ok ? notes : failures).push(`${name}${info === '' ? '' : ` — ${typeof info === 'string' ? info : JSON.stringify(info)}`}`); };
page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|fonts\.g/.test(m.text())) errors.push(m.text()); });
await page.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
process.on('uncaughtException', (e) => { console.log('CRASH', e.message.split('\n')[0]); notes.forEach((n) => console.log('  ok  ' + n)); failures.forEach((f) => console.log('FAIL  ' + f)); console.log(errors.slice(0, 5)); process.exit(1); });
const idle = (ms = 20000) => page.waitForFunction(() => window.__T.st.pendingFx === 0, null, { timeout: ms });
const start = async () => {
  if (page.url() !== 'about:blank') await page.evaluate(() => localStorage.removeItem('ro_match_v1')); // no "Continue your match?"
  await page.goto(URL); await page.waitForSelector('#bDuel'); await page.click('#bDuel'); await page.waitForTimeout(400);
  await page.evaluate(() => [...document.querySelectorAll('.hp-deck[data-deck]')].find((d) => /30\/30/.test(d.textContent))?.click()); await page.waitForTimeout(150);
  await page.evaluate(() => document.getElementById('hpPlay').click()); await page.waitForSelector('#mullOk', { timeout: 8000 });
  await page.click('#mullOk'); await page.waitForTimeout(300); await idle();
  await page.evaluate(() => { // helpers + a clean board, your turn, 10 mana
    const T = window.__T, g = T.g; window.Q = {
      clear() { for (const p of g.players) { p.hand = []; p.board = []; p.secrets = []; p.quest = null; p.weapon = null; p.armor = 0; p.hp = p.maxHp = 30; p.mana = p.maxMana = 10; } T.st.left = 60; T.render(); },
      put(side, id, over = {}) { const d = g.cards[id], m = { uid: g.uid++, id, side, name: d.name, isLocation: false, atk: d.atk, hp: d.hp, maxHp: d.hp, attacks: 1, sick: false, frozen: false, thorns: 0, spellDmg: 0, dr: d.deathrattle || null, ...over }; m.maxHp = Math.max(m.maxHp, m.hp); g.players[side].board.push(m); return m; },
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
{ const r = await page.evaluate(async () => { const T = __T, g = T.g, P = g.players[0], keep = { weapon: P.weapon, active: g.active, attacked: P.heroAttacks, busy: T.st.busy }; const id = Object.keys(g.cards).find((i) => g.cards[i].type === 'weapon'), c = g.cards[id];
    g.active = 0; T.st.busy = false; const edge = (s) => getComputedStyle(document.querySelector(s)); const green = (c) => { const [r, gg, b] = c.match(/[\d.]+/g).map(Number); return gg > 200 && r < 140 && b < 170; };
    P.weapon = { id, name: c.name, atk: 3, durability: 2, refine: 0 }; const seen = []; for (const can of [true, false]) { P.heroAttacks = can ? 1 : 0; T.render(); await new Promise((ok) => setTimeout(ok, 350)); const w = edge('#weapon-0'); seen.push({ can: T.E.canHeroAttack(g, 0), hero: green(edge('#hero-0 .hero-frame').borderTopColor), weapon: green(w.borderTopColor) || /rgba?\((?:[0-9]|[0-9][0-9]), 2[0-9][0-9]/.test(w.boxShadow) }); }
    P.weapon = keep.weapon; P.heroAttacks = keep.attacked; g.active = keep.active; T.st.busy = keep.busy; T.render(); return seen; });
  check('a Hero that can attack is green, its weapon never is', r[0].can && r[0].hero && !r[0].weapon && !r[1].can && !r[1].hero && !r[1].weapon); if (process.env.QA_V) console.log(JSON.stringify(r)); }
{ const box = () => page.evaluate(() => { const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map(Math.round).join(); }; return { btn: r('#logToggle'), log: r('#log'), open: !document.getElementById('logPanel').classList.contains('collapsed') }; });
  const a = await box(); await page.click('#logToggle'); await page.waitForTimeout(400); const b = await box(); await page.click('#logToggle'); await page.waitForTimeout(100); const c = await box();
  check('the Combat Log unrolls under its button, which never moves or grows', !a.open && b.open && !c.open && a.btn === b.btn && b.btn === c.btn && +b.log.split(',')[3] > 200 && +b.log.split(',')[1] > +b.btn.split(',')[1]); }
{ const r = await page.evaluate(async () => { const { g, E, st, afterAction, render } = __T, games = () => JSON.parse(localStorage.getItem('ro_duel_store_v2')).stats?.games || 0; const n0 = games(); g.players[1].hp = 2; const a = Q.put(0, 'rz_tok_wisp', { atk: 5, hp: 5 }); render();
    E.attack(g, 0, Q.ref(a), Q.hero(1)); afterAction(); const t0 = performance.now(); let modalEarly = false, saved = 0; while (st.pendingFx && performance.now() - t0 < 15000) { if (/Victory|ชนะ/.test(document.querySelector('#clsModal').textContent) || st.presented) modalEarly = true; if (!saved && games() > n0) saved = performance.now() - t0; await new Promise((f) => setTimeout(f, 15)); }
    if (!saved && games() > n0) saved = performance.now() - t0; await new Promise((f) => setTimeout(f, 60)); return { modalEarly, saved: games() - n0, presented: !!st.presented, modal: /Victory/.test(document.querySelector('#clsModal').textContent) }; });
  check('victory screen waits for the final hit', !r.modalEarly && r.presented && r.modal && r.saved === 1, r); }

// 9. AUTO plays a whole match to its end
await start();
{ await page.evaluate(() => { localStorage.setItem('ro_duel_speed_v2', '2'); }); await page.evaluate(() => { const b = document.getElementById('speedBtn'); if (!/2/.test(b.textContent)) b.click(); }); await page.click('#autoBtn');
  const done = await page.waitForFunction(() => __T.g.over && __T.st.presented, null, { timeout: 420000 }).then(() => true, () => false);
  check('AUTO finishes a full match', done, await page.evaluate(() => ({ turn: __T.g.turn, winner: __T.g.winner, active: __T.g.active, pending: __T.g.pending?.type || null, corpses: document.querySelectorAll('#corpseLayer > *').length, hidden: [...document.querySelectorAll('#hand .card')].filter((c) => c.style.visibility === 'hidden').length }))); }
// 10. one finger at a time: a second finger neither drops the dragged card nor takes it over
await start();
{ const r = await page.evaluate(async () => { const { g, S, render } = __T, w = (ms) => new Promise((f) => setTimeout(f, ms)); Q.clear(); g.players[0].hand = [{ uid: g.uid++, id: 'rz_tok_wisp' }]; render(); S.setHandOpen(true); await w(400);
    const ev = (t, x, y, id, el = window) => el.dispatchEvent(new PointerEvent(t, { bubbles: true, clientX: x, clientY: y, pointerId: id, pointerType: 'touch', isPrimary: id === 1, button: 0 })), el = document.querySelector('#hand .card[data-hand]'), b = el.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2;
    ev('pointerdown', x, y, 1, el); for (let i = 1; i <= 8; i++) ev('pointermove', x, y - i * 30, 1); ev('pointerdown', 640, 330, 2, document.elementFromPoint(640, 330)); ev('pointerup', 640, 330, 2); const mid = g.players[0].board.length; ev('pointermove', 640, 330, 1); ev('pointerup', 640, 330, 1); await w(100); return { mid, end: g.players[0].board.length }; });
  check('second finger does not drop the dragged card, the first one does', r.mid === 0 && r.end === 1, r); await idle(); }

// 11. a match survives a reload: in your turn, in the enemy's turn; leaving asks first
{ const sum = () => page.evaluate(() => { const g = __T.g; return JSON.stringify([g.turn, g.players.map((p) => [p.hp, p.mana, p.hand.map((c) => c.uid), p.board.map((m) => [m.uid, m.hp, m.attacks]), p.deck.length])]); });
  const back = async () => { await page.goto(URL); await page.click('[data-cont]'); await page.waitForFunction(() => window.__T && __T.g && document.querySelector('#clsRoot')); };
  await page.evaluate(() => { __T.g.players[0].hand.push({ uid: __T.g.uid++, id: 'mg_fire_ball' }); __T.g.players[0].mana = 10; Q.play('tk_sprint'); }); await idle(); const a = await sum(); await back(); const b = await sum(); check('reload in your turn: the same board, hand and deck', a === b, a === b ? '' : { a, b });
  await page.waitForFunction(() => !document.getElementById('endTurn').disabled); await page.click('#endTurn'); await page.waitForFunction(() => __T.g.active === 1); const t = await page.evaluate(() => __T.g.turn); await back();
  check('reload in the enemy turn: it plays on and your turn comes', await page.waitForFunction((n) => __T.g.active === 0 && __T.g.turn > n && !__T.st.busy, t, { timeout: 60000 }).then(() => true, () => false));
  const p2 = await page.context().newPage(); await p2.addInitScript(() => localStorage.setItem('ro_qa_no_tutorial', '1')); await p2.route(/fonts\.(googleapis|gstatic)/, (q) => q.abort()); await p2.goto(URL); await p2.click('[data-cont]'); await p2.waitForSelector('#clsRoot');
  check('continued in a second tab: the first one steps back to the Hub', await page.waitForFunction(() => !document.querySelector('#clsRoot') && document.querySelector('#bDuel'), null, { timeout: 5000 }).then(() => true, () => false)); await p2.close();
  await back(); await page.evaluate(() => homeBtn.click()); await page.click('[data-stay]'); const stays = await page.evaluate(() => !!document.querySelector('#clsRoot') && !document.querySelector('#metaModal')); await page.evaluate(() => homeBtn.click()); await page.click('[data-out]'); await page.waitForSelector('#bDuel');
  check('leaving asks first and gives the match up', stays && await page.evaluate(() => !document.querySelector('#clsRoot') && !localStorage.getItem('ro_match_v1'))); }

// 12. Weekly Run: a reload keeps the fight; the leave window left open while AUTO wins still works
{ await page.evaluate(() => { const k = 'ro_duel_store_v2', s = JSON.parse(localStorage[k]); s.etRun = { active: true, startedAt: Date.now(), classId: 'swordsman', deckId: null, boss: 'boss_eddga', wins: 4, inMatch: false }; localStorage[k] = JSON.stringify(s); });
  const run = () => page.evaluate(() => { const r = JSON.parse(localStorage.ro_duel_store_v2).etRun; return { active: r.active, wins: r.wins, boss: r.boss }; });
  await page.goto(URL); await page.click('#bTower'); await page.waitForTimeout(700); if (!/Continue/.test(await page.evaluate(() => etGo.textContent))) { await page.evaluate(() => document.querySelector('[data-wing=auto]').click()); await page.waitForTimeout(300); } await page.evaluate(() => etGo.click());
  await page.waitForSelector('#mullOk', { timeout: 15000 }); const hand = await page.evaluate(() => __T.g.players[0].hand.map((c) => c.id).join()); await page.goto(URL); await page.click('[data-cont]'); await page.waitForSelector('#mullOk', { timeout: 15000 });
  check('Weekly Run: a reload during the Mulligan keeps the run and the same cards', (await run()).active && hand === await page.evaluate(() => __T.g.players[0].hand.map((c) => c.id).join()));
  await page.click('#mullOk'); await idle(); await page.evaluate(() => { window.__old = __T.g; __T.st.auto = true; homeBtn.click(); __T.g.players[1].hp = 0; __T.g.over = true; __T.g.winner = 0; __T.g.events.push({ type: 'over', winner: 0 }); __T.afterAction(); });
  await page.waitForTimeout(9000); const held = await page.evaluate(() => __T.g === __old && !!document.querySelector('#metaModal')); await page.click('[data-out]'); await page.waitForSelector('#bDuel'); const r = await run();
  check('Weekly Run: AUTO waits for the open leave window; leaving after the win keeps the run', held && r.active && r.wins === 5 && r.boss !== 'boss_eddga', { held, ...r }); }

// 13. the last blow: slow motion and close-up, the loser's portrait falls the way it was struck, and everything goes back to normal
for (const [how, kind] of [['cut', 'split'], ['spell', 'zap']]) { await start(); const r = await page.evaluate(async (how) => { const T = __T, g = T.g; g.players[1].hp = 1; if (how === 'cut') { const m = Q.put(0, 'rz_reinhard'); T.render(); T.st.snap = T.S.snapshot(g); g.events.length = 0; T.E.attack(g, 0, Q.ref(m), Q.hero(1)); T.afterAction(); } else { T.render(); T.st.snap = T.S.snapshot(g); g.events.length = 0; Q.play('mg_light_b', Q.hero(1)); }
    let bars = false; const t0 = performance.now(); while (!T.st.presented && performance.now() - t0 < 12000) { bars = bars || document.querySelector('#stage').classList.contains('finishing'); await new Promise((r) => setTimeout(r, 40)); } await new Promise((r) => setTimeout(r, 700));
    return { bars, ms: Math.round(performance.now() - t0), fallen: !!document.querySelector('#hero-1.fallen'), film: !!document.querySelector('#finBars,.crack-fx,.impact-ink,.impact-neg') || document.querySelector('#stage').getAnimations({ subtree: true }).some((a) => a.playbackRate < 0.9), left: document.querySelector('#stage').classList.contains('finishing'), scale: getComputedStyle(document.querySelector('#shaker')).scale, over: T.st.presented }; }, how);
  check(`last blow (${kind}): plays, ends, and the board is itself again`, r.over && r.bars && !r.left && !r.film && r.scale === 'none' && r.ms < 9000, r); }

// 13b. the impact frame: a hit of 8, Armor that is broken through, a Divine Shield; not for small things; one frame however many shields a sweep breaks
await start(); for (const [name, want, o] of [['a hit of 8', 1, { atk: 8 }], ['a hit of 7', 0, { atk: 7 }], ['Armor 4 broken', 1, { atk: 5, armor: 4, face: 1 }], ['Armor 4 that holds', 0, { atk: 3, armor: 4, face: 1 }], ['a Divine Shield', 1, { atk: 3, shield: 1 }], ['three Divine Shields at once', 1, { sweep: 1 }]]) {
  const r = await page.evaluate(async (o) => { const T = __T, g = T.g, S = T.S; g.active = 0; g.players[0].board = []; g.players[1].board = []; g.players[1].secrets = []; Object.assign(g.players[1], { hp: 30, armor: o.armor || 0 }); g.players[0].hp = 30; g.turn = Math.max(g.turn, 5); T.st.busy = false; let ok = true;
    const foes = Array.from({ length: o.sweep ? 3 : o.face ? 0 : 1 }, () => Object.assign(Q.put(1, 'neu_medusa'), { hp: 30, maxHp: 30, atk: 0, shield: !!(o.shield || o.sweep) })), m = o.sweep ? null : Object.assign(Q.put(0, 'neu_ghoul'), { atk: o.atk, hp: 30, maxHp: 30, sick: false, attacks: 1 });
    T.render(); T.st.snap = S.snapshot(g); g.events.length = 0; const n0 = (S.fxStats && S.fxStats.crack) || 0; if (o.sweep) Q.play('mg_fire_ball', Q.ref(foes[1])); else { ok = T.E.attack(g, 0, Q.ref(m), o.face ? Q.hero(1) : Q.ref(foes[0])); T.afterAction(); }
    await new Promise((r) => setTimeout(r, 300)); const t0 = performance.now(); while (T.st.pendingFx && performance.now() - t0 < 15000) await new Promise((r) => setTimeout(r, 60)); await new Promise((r) => setTimeout(r, 1000));
    return { ok, hp: g.players[1].hp, armor: g.players[1].armor, n: ((S.fxStats && S.fxStats.crack) || 0) - n0, left: !!document.querySelector('.crack-fx,.impact-ink,.impact-neg'), shields: foes.filter((f) => f.shield).length }; }, o);
  check(`impact frame: ${name}`, r.n === want && !r.left && !r.shields, r); }

// 13c. Block X and Thorns X: said on the board when they work, the sign carries the number, a used Block is dull; a frozen minion is explained as Frozen
{ const r = await page.evaluate(async () => { const T = __T, g = T.g, S = T.S; g.active = 0; g.turn++; T.st.busy = false; g.players[0].board = []; g.players[1].board = []; g.players[1].secrets = []; const w = Q.put(1, 'sw_steel_kn', { hp: 30, block: 2, thorns: 1, frozen: true }), m = Q.put(0, 'neu_ghoul', { atk: 4, hp: 20 });
    T.render(); T.st.snap = S.snapshot(g); g.events.length = 0; const signs = [...document.querySelectorAll('#board-1 .mi-n')].map((e) => e.textContent).join(), seen = new Set(); T.E.attack(g, 0, Q.ref(m), Q.ref(w)); T.afterAction();
    const t0 = performance.now(); await new Promise((r) => setTimeout(r, 100)); while (T.st.pendingFx && performance.now() - t0 < 12000) { document.querySelectorAll('#fx .float.tag').forEach((e) => seen.add(e.textContent)); await new Promise((r) => setTimeout(r, 30)); }
    return { signs, seen: [...seen].join(), hp: w.hp, me: m.hp, spent: !!document.querySelector('#board-1 .mi-block.spent') }; });
  check('Block 2 and Thorns 1 are shown when they work', r.signs === '2,1' && r.seen === 'Block −2,Thorns 1' && r.hp === 28 && r.me === 15 && r.spent, r); }

// 13d. Dodge, Parry and Deflect: each says what happened, its sign is gone afterwards, and Parry's answer lands on the attacker
for (const [k, says, me] of [['dodge', 'DODGE!', 20], ['parry', 'PARRY!', 16], ['deflect', 'DEFLECT!', 20]]) { const r = await page.evaluate(async (k) => { const T = __T, g = T.g, S = T.S; g.active = 0; T.st.busy = false; g.players[0].board = []; g.players[1].board = []; g.players[1].secrets = []; g.players[0].mana = g.players[0].maxMana = 10; const w = Q.put(1, 'neu_medusa', { atk: 0, hp: 20, [k]: true }), m = Q.put(0, 'neu_ghoul', { atk: 4, hp: 20 });
    document.querySelectorAll('#fx .float').forEach((e) => e.remove()); T.render(); T.st.snap = S.snapshot(g); g.events.length = 0; const sign = !!document.querySelector(`#board-1 .mi-${k}`), seen = new Set(); if (k === 'deflect') Q.play('mg_cold_bolt', Q.ref(w)); else { T.E.attack(g, 0, Q.ref(m), Q.ref(w)); T.afterAction(); }
    const t0 = performance.now(); await new Promise((r) => setTimeout(r, 100)); while (T.st.pendingFx && performance.now() - t0 < 12000) { document.querySelectorAll('#fx .float.tag').forEach((e) => seen.add(e.textContent)); await new Promise((r) => setTimeout(r, 30)); } await new Promise((r) => setTimeout(r, 300));
    return { sign, seen: [...seen].join(), hp: w.hp, me: m.hp, gone: !document.querySelector(`#board-1 .mi-${k}`) && !document.querySelector('.impact-frame') }; }, k);
  check(`${k}: shown on the board, once`, r.sign && r.seen === says && r.hp === 20 && r.me === me && r.gone, r); }

// 13e. traps: the attacker walks into it, the card opens beside it (whole on the screen, not on top of it), it is thrown back to its place, nothing is left behind
for (const [id, side] of [['ar_landmine', 0], ['ar_claymore', 1], ['ar_sandman', 0], ['jjk_simple_domain', 1], ['ar_blast_m', 0], ['gs_mine_tr', 1]]) { const r = await page.evaluate(async ([id, side]) => { const T = __T, g = T.g, S = T.S; g.active = side; T.st.busy = false; for (const p of g.players) { p.board = []; p.secrets = []; p.hp = 30; p.armor = 0; p.mana = p.maxMana = 10; }
    const onPlay = /blast|mine_tr/.test(id), m = Q.put(side, 'neu_ghoul', { atk: 2, hp: 12, maxHp: 12 }); Q.put(side, 'neu_medusa'); g.players[1 - side].secrets = [{ uid: g.uid++, id }]; if (onPlay) g.players[side].hand = [{ uid: g.uid++, id: 'neu_medusa' }]; T.render(); await new Promise((r) => setTimeout(r, 600)); T.st.snap = S.snapshot(g); g.events.length = 0;
    const at = (u) => { const e = document.querySelector(`.minion[data-uid="${u}"]`), b = e && e.getBoundingClientRect(); return b && { x: b.left + b.width / 2, y: b.top + b.height / 2, l: b.left, r: b.right }; }, home = at(m.uid), n0 = (S.fxStats && S.fxStats.trap) || 0; if (onPlay) T.E.playCard(g, side, 0, null); else T.E.attack(g, side, Q.ref(m), Q.hero(1 - side)); const caught = onPlay ? (g.players[side].board.at(-1) || {}).uid : m.uid; T.afterAction();
    let card = null, away = 0; const t0 = performance.now(); await new Promise((r) => setTimeout(r, 60)); while (T.st.pendingFx && performance.now() - t0 < 15000) { const w = document.querySelector('#trapReveal.on #trCardWrap'), a = at(caught); if (a && home) away = Math.max(away, Math.abs(a.y - home.y)); if (w) { const b = w.getBoundingClientRect(); if (b.width > 60) card = { in: b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight, beside: !a || b.right <= a.x || b.left >= a.x, h: Math.round(b.height) }; } await new Promise((r) => setTimeout(r, 25)); } await new Promise((r) => setTimeout(r, 500));
    const end = at(m.uid), lay = document.querySelector('#trapReveal'); return { card, away: Math.round(away), back: !!end && Math.abs(end.y - home.y) < 3, dy: end && Math.round((end.y - home.y) * 10) / 10, n: S.fxStats.trap - n0, left: lay.classList.contains('on') || !!lay.querySelector('.card') }; }, [id, side]);
  check(`trap ${id}: sprung where it happens`, r.card && r.card.in && r.card.beside && r.card.h >= 190 && r.n === 1 && r.back && !r.left && (/blast|mine_tr/.test(id) || r.away > 60), r); }

// 13f. a spell takes shape at the Hero while it is aimed; a change of mind gives the card back; let go, it hits, and its number comes after the blow
await start();
{ const at = (s) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, s), look = () => page.evaluate(() => ({ held: __T.S.castHeld(), hand: __T.g.players[0].hand.length, arrow: document.querySelector('#arrowLayer').classList.contains('on'), from: (document.querySelector('#arrowPath').getAttribute('d') || '').match(/^M([\d.]+),([\d.]+)/)?.slice(1, 3).map(Number) }));
  const hero = await page.evaluate(() => { const { g, S, render } = __T; Q.clear(); Q.put(1, 'neu_ghoul', { hp: 9, maxHp: 9 }); g.players[0].hand = [{ uid: g.uid++, id: 'mg_jupitel' }]; g.players[0].mana = 10; render(); S.setHandOpen(true); return S.ptOfRef({ side: 0, kind: 'hero' }); }); await page.waitForTimeout(700);
  const grab = async () => { const a = await at('#hand .card[data-hand="0"]'); a[1] = Math.min(700, a[1]); await page.mouse.move(...a); await page.waitForTimeout(250); await page.mouse.down(); await page.mouse.move(a[0] + 5, a[1] - 70); await page.mouse.move(640, 420, { steps: 4 }); await page.waitForTimeout(300); return a; };
  const a = await grab(), one = await look(); await page.mouse.move(a[0], 712, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(700); const two = await look(); await page.mouse.move(1100, 420); await page.waitForTimeout(300);
  await grab(); await page.mouse.move(...(await at('#board-1 .minion')), { steps: 4 }); await page.waitForTimeout(150); await page.mouse.up(); await page.waitForTimeout(100); await idle(); const three = await look(), hp = await page.evaluate(() => __T.g.players[1].board[0]?.hp);
  check('an aimed spell takes shape at the Hero, a change of mind returns the card', one.held === 'mg_jupitel' && one.arrow && Math.hypot(one.from[0] - hero.x, one.from[1] - hero.y) < 5 && !two.held && !two.arrow && two.hand === 1, { one, two, hero }); check('the spell that took shape hits', hp === 4 && !three.held && three.hand === 0, { hp, three }); }

// 13g. shot from afar, a minion answers: it runs over (or shoots back) before the shooter's damage shows, once, and stands in its place again
await start();
for (const [name, foe, x, want] of [['a fighter runs over', 'neu_executioner', {}, 1], ['a shooter shoots back', 'neu_kobold_archer', {}, 1], ['its last blow', 'neu_ghoul', { hp: 1 }, 1], ['no attack, no answer', 'neu_ghoul', { atk: 0 }, 0]]) {
  const r = await page.evaluate(async ([foe, x]) => { const { g, E, S, st, afterAction, render } = __T, w = (ms) => new Promise((f) => setTimeout(f, ms)); Q.clear(); const a = Q.put(0, 'ar_vulture', { atk: 2, hp: 9, maxHp: 9 }), b = Q.put(1, foe, { atk: 3, hp: 9, maxHp: 9, ...x }); render(); await w(500); st.snap = S.snapshot(g); g.events.length = 0;
    const n0 = (S.fxStats && S.fxStats.back) || 0, y0 = S.ptOfRef(Q.ref(b)).y; E.attack(g, 0, Q.ref(a), Q.ref(b)); afterAction(); const t0 = performance.now(); await w(80); while (st.pendingFx && performance.now() - t0 < 12000) await w(20); await w(300); const p = S.ptOfRef(Q.ref(b)); return { back: ((S.fxStats && S.fxStats.back) || 0) - n0, off: p ? Math.round(Math.abs(p.y - y0)) : 0, stuck: !!st.pendingFx, hp: a.hp }; }, [foe, x]);
  check(`shot from afar: ${name}`, r.back === want && r.off < 3 && !r.stuck && r.hp === (want ? 6 : 9), r); }

// 13h. Ragnarok's cast bar: a spell with a cast time fills it before it goes, an instant one has none, and it never stays behind
await start();
for (const [id, side, want] of [['mg_storm_g', 0, true], ['mg_jupitel', 1, true], ['sig_backstab', 0, false], ['jjk_blue', 0, false]]) {
  const r = await page.evaluate(async ([id, side]) => { const { g, E, S, st, afterAction, render } = __T, w = (ms) => new Promise((f) => setTimeout(f, ms)); Q.clear(); g.active = side; Q.put(side, 'neu_ghoul', { hp: 20, maxHp: 20 }); const v = Q.put(1 - side, 'neu_ghoul', { hp: 20, maxHp: 20 }); g.players[side].hand = [{ uid: g.uid++, id }]; g.players[side].mana = 10; render(); await w(300); st.snap = S.snapshot(g); g.events.length = 0;
    const spec = E.needsTarget(g, side, 0); E.playCard(g, side, 0, spec ? Q.ref(v) : null); afterAction(); const t0 = performance.now(); let bar = 0, full = false, early = false, inside = true; await w(30); while (st.pendingFx && performance.now() - t0 < 15000) { const b = document.querySelector('.ro-cast'); if (b) { bar++; const q = b.getBoundingClientRect(); inside = inside && q.top >= 0 && q.bottom <= innerHeight && q.width > 60; if (b.classList.contains('full')) full = true; } if (!full && document.querySelector('#fx .float.dmg')) early = true; await w(15); }
    await w(260); const left = document.querySelectorAll('.ro-cast').length; g.active = 0; return { bar: bar > 0, full, early, inside, left }; }, [id, side]);
  check(`cast bar: ${id}`, r.bar === want && r.full === want && (!want || !r.early) && r.inside && r.left === 0, r); }

// 13i. Bleed: no blood before the cut, the Health drop drips, and it is gone once healed. Death Duel: a scene for two, then the board is as the engine says
await start();
{ const r = await page.evaluate(async () => { const { g, E, S, st, afterAction, render } = __T, w = (ms) => new Promise((f) => setTimeout(f, ms)), idle = async () => { const t = performance.now(); await w(60); while (st.pendingFx && performance.now() - t < 15000) await w(20); await w(120); }; Q.clear(); const v = Q.put(1, 'neu_golem', { atk: 2, hp: 9, maxHp: 9 }), drop = () => { const e = document.querySelector(`.minion[data-uid="${v.uid}"] .m-bleed`); return e ? (e.querySelector('svg path') && !e.textContent.trim() ? 'drips' : 'bad') : ''; };
    g.players[0].hand = [{ uid: g.uid++, id: 'sk_cleave' }]; g.players[0].mana = 10; render(); await w(300); st.snap = S.snapshot(g); g.events.length = 0; E.playCard(g, 0, 0, Q.ref(v)); afterAction(); const early = drop(); await idle(); const on = drop(); const hp = v.hp;
    st.snap = S.snapshot(g); g.events.length = 0; E.heal(g, Q.ref(v), 1, 1); afterAction(); await idle(); return { early, on, hp, healed: drop() }; });
  check('Bleed: the blood comes with the cut and goes when healed', r.early === '' && r.on === 'drips' && r.hp === 6 && r.healed === '', r); }
for (const [name, foe, alive] of [['wins', { atk: 3, hp: 12, maxHp: 12 }, [true, false]], ['loses', { atk: 9, hp: 20, maxHp: 20 }, [false, true]], ['both fall', { atk: 7, hp: 8, maxHp: 8 }, [false, false]]]) {
  const r = await page.evaluate(async (foe) => { const { g, E, S, st, afterAction, render } = __T, w = (ms) => new Promise((f) => setTimeout(f, ms)); Q.clear(); g.over = false; const v = Q.put(1, 'neu_golem', foe), by = Q.put(1, 'neu_golem', { hp: 9, maxHp: 9 }); g.players[0].hand = [{ uid: g.uid++, id: 'mvp_card_doppel' }]; g.players[0].mana = 10; render(); await w(300); st.snap = S.snapshot(g); g.events.length = 0; const n0 = (S.fxStats && S.fxStats.duel) || 0; E.playCard(g, 0, 0, Q.ref(v)); const me = g.events.find((e) => e.type === 'summon').uid; afterAction();
    let two = 0, veil = false; const t0 = performance.now(); await w(60); while (st.pendingFx && performance.now() - t0 < 25000) { two = Math.max(two, document.querySelectorAll('#duelLayer .duelist').length); veil = veil || !!document.querySelector('#duelVeil.on'); await w(20); } await w(500); const seen = (u) => { const e = document.querySelector(`.board .minion[data-uid="${u}"]`); return !!e && getComputedStyle(e).opacity === '1' && getComputedStyle(e).visibility === 'visible'; };
    return { n: S.fxStats.duel - n0, two, veil, me: seen(me), v: seen(v.uid), by: seen(by.uid), left: document.querySelectorAll('#duelLayer > *, #corpseLayer > *, .duel-away').length, dark: !!document.querySelector('#duelVeil.on'), body: document.body.classList.contains('in-duel') }; }, foe);
  check(`Death Duel: ${name}`, r.n === 1 && r.two === 2 && r.veil && r.me === alive[0] && r.v === alive[1] && r.by && !r.left && !r.dark && r.body, r); }
// 13j. what a minion carries is listed under its card: the giver's name and picture, then what will wear off or hurt it; the frame shows no number for Bleed
{ const uid = await page.evaluate(() => { const { g, E, render } = __T; Q.clear(); const m = Q.put(0, 'neu_golem'); for (const id of ['ac_blessing', 'sig_enchant_deadly', 'ac_blessing']) { g.players[0].mana = 10; g.players[0].hand = [{ uid: g.uid++, id }]; E.playCard(g, 0, 0, Q.ref(m)); } m.frozen = true; E.bleedMinion(g, Q.ref(m), 2); g.events.length = 0; g.players[0].hand = []; __T.st.snap = __T.S.snapshot(g); render(); return m.uid; });
  await page.mouse.move(4, 400); await page.waitForTimeout(300); const bx = await (await page.$(`.minion[data-uid="${uid}"]`)).boundingBox(); await page.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2, { steps: 3 }); await page.waitForTimeout(700);
  const r = await page.evaluate(() => { const pv = document.querySelector('#preview.on'), q = pv && pv.querySelector('.pv-ench'), c = pv && pv.querySelector('.pv-main').getBoundingClientRect(), b = q && q.getBoundingClientRect(); return q && { rows: [...q.querySelectorAll('.en')].map((e) => e.querySelector('b').textContent + (e.classList.contains('bad') ? '-' : '+')), art: q.querySelectorAll('img.en-pic').length, below: b.top >= c.bottom, inside: b.bottom <= innerHeight, right: (() => { const t = pv.querySelector('.pv-tips'); return !!t && t.getBoundingClientRect().left >= c.right && !t.querySelector('.pv-ench'); })(), plain: !/Rare|Formless|element/.test((pv.querySelector('.pv-tips') || {}).textContent || '') }; }); // rarity, tribe and element are on the card: never told again
  check('minion status list: who gave what, under the card', r && r.rows.join() === 'Blessing×2+,Enchant Deadly Poison+,Frozen-,Bleed 2-' && r.art === 2 && r.below && r.inside && r.right && r.plain, r); await page.mouse.move(4, 400); await page.waitForTimeout(200); }
// 13l. the Hero's Windfury ring goes round the Hero; two charms and a Block number are never under Attack or Health; every row is down again after blows and answers
{ const r = await page.evaluate(async () => { const { g, E, S, st, afterAction, render } = __T, w = (ms) => new Promise((f) => setTimeout(f, ms)); Q.clear(); g.over = false; g.active = 0; g.players[0].hand = []; const box = (s) => { const q = document.querySelector(s).getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2, l: q.left, r: q.right, t: q.top, b: q.bottom }; };
    g.players[0].windfury = true; render(); await w(200); const h = box('#hero-0 .hero-frame'), k = box('#hero-0 .m-wind > i'), wind = Math.hypot(h.x - k.x, h.y - k.y); g.players[0].windfury = false;
    const a = Q.put(0, 'neu_golem', { atk: 2, hp: 9, maxHp: 9 }), v = Q.put(1, 'neu_golem', { atk: 1, hp: 9, maxHp: 9, block: 2, poison: true }); render(); await w(900); const m = `.minion[data-uid="${v.uid}"]`, top = document.querySelector(m + ' .mi-n'), n = top.getBoundingClientRect(), zi = +getComputedStyle(document.querySelector(m + ' .m-icons')).zIndex, zb = +getComputedStyle(document.querySelector(m + ' .badge.hp')).zIndex, hp = box(m + ' .badge.hp b'), atk = box(m + ' .badge.atk b'), free = zi > zb && n.right <= hp.r && box(m + ' .m-icons').l >= atk.r - 2 && box(m + ' .m-icons').r <= hp.l + 4;
    for (let i = 0; i < 2; i++) { a.attacks = 1; st.snap = S.snapshot(g); g.events.length = 0; E.attack(g, 0, Q.ref(a), Q.ref(v)); afterAction(); const t0 = performance.now(); await w(60); while (st.pendingFx && performance.now() - t0 < 9000) await w(20); } await w(1000);
    return { wind: Math.round(wind), free, up: document.querySelectorAll('.board.striking').length }; });
  check('wind ring round the Hero, charms clear of the numbers, rows down again', r.wind <= 12 && r.free && !r.up, r); }

// 14. a slow line that loses the first request of every picture: the VS screen waits, and the board opens complete
{ const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' }), p = await ctx.newPage(); await p.addInitScript(() => localStorage.setItem('ro_qa_no_tutorial', '1')); await p.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort()); await p.goto(URL); await p.waitForSelector('#bDuel');
  await p.click('#bDuel'); await p.waitForTimeout(600); await p.evaluate(() => [...document.querySelectorAll('.hp-deck[data-deck]')].find((d) => /30\/30/.test(d.textContent))?.click()); await p.waitForTimeout(200);
  const seen = new Set(), asked = new Set(); await p.route(/\/assets\/.*\.webp/, async (r) => { const u = r.request().url(); asked.add(u); if (!seen.has(u)) { seen.add(u); return r.abort(); } await new Promise((x) => setTimeout(x, 250)); return r.continue(); });
  await p.evaluate(() => document.getElementById('hpPlay').click()); const bar = await p.waitForSelector('#matchIntro.loading', { timeout: 8000 }).then(() => true, () => false); await p.waitForFunction(() => !document.querySelector('#matchIntro'), null, { timeout: 20000 });
  const bad = await p.evaluate(() => [...document.querySelectorAll('#stage img, #clsModal img')].filter((i) => i.getAttribute('src') && i.offsetWidth && !(i.complete && i.naturalWidth)).map((i) => i.src.split('/').pop())); check('slow line: the VS screen waits and nothing on the board is missing', bar && !bad.length, { bar, bad: bad.slice(0, 6), files: asked.size }); await ctx.close(); }
check('no page errors', errors.length === 0, errors.slice(0, 5));
await browser.close();
notes.forEach((n) => console.log('  ok  ' + n)); failures.forEach((f) => console.log('FAIL  ' + f));
console.log(failures.length ? `\n${failures.length} FAILED` : '\nall duel flow checks passed'); process.exit(failures.length ? 1 : 0);

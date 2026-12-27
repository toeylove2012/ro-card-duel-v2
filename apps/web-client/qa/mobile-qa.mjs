// Mobile UI & touch QA for RO Card Duel (Playwright, Chromium).
// Usage: serve a build (vite preview / any static server) and run
//   QA_URL=http://localhost:4173/ node apps/web-client/qa/mobile-qa.mjs
// PLAYWRIGHT=/path/to/playwright/index.mjs overrides where Playwright is loaded from.
// Checks at 915x412 (20:9), 844x390 (19.5:9) and 667x375 (phone landscape) on Hub, Choose Your Deck, The Long Stair, My Collection
// (+ deck edit) and an active match (+ the ⚙ drawer), plus a 1280x720 desktop pass (QA_DESKTOP=0 skips it):
//   1. no overlapping interactive controls (and the named hot spots: toolbar vs enemy hand,
//      deck-count badge vs NEW!/element icon, the Tower Go label inside its circle)
//   2. interactive controls >= 40px (END TURN / ☰ / quick toggles >= 44px, Hero Power >= 52px)
//   3. no horizontal overflow, no console errors, no HTTP errors
//   4. phone battlefield: no black side bars; docked and expanded hand in Hearthstone's proportions (0.135 / 0.237 of the screen height) + X/Y crystal; + vertical
//      mana tray; touch-hold peek (~74% of the screen) lighting the crystals it costs; slide = other card; drag up = play;
//      enemy plays revealed big on the left; History tiles open the full card
//   6. 21:9 boards (all 3, QA hook localStorage ro_qa_board): edge to edge, no vertical crop on >= 16:9, Heroes in their
//      alcoves, END TURN on the oval (QA_BOARDS=0 skips)
//   5. desktop: hand at the bottom centre under your Hero (covers nothing, names and numbers in sight), the hovered card at least 180px wide and wholly on screen + horizontal 10-crystal mana bar; Choose Your Deck = 3x3 horizontal banner book
const pw = await import(process.env.PLAYWRIGHT || 'playwright');
const chromium = pw.chromium || pw.default.chromium;
const URL = process.env.QA_URL || 'http://localhost:8811/index.html';
const VIEWPORTS = (process.env.QA_VIEWPORTS || '915x412,844x390,667x375').split(',').map((s) => { const [w, h] = s.split('x').map(Number); return { width: w, height: h }; });
const SLOW = Math.max(1, +(process.env.QA_SLOW || 1)); // a machine that draws slowly (CI has no graphics card): the limits in ms are this many times wider
const failures = [];
const fail = (vp, screen, msg) => failures.push(`[${vp.width}x${vp.height}] ${screen}: ${msg}`);

// runs in the page: collects every visible interactive element
function scan(opts) {
  // the part of an element that is really on screen: clipped by every scrolling/overflow-hidden ancestor
  const clip = (e) => {
    const r = e.getBoundingClientRect(); let x1 = r.left, y1 = r.top, x2 = r.right, y2 = r.bottom;
    for (let p = e.parentElement; p && p !== document.documentElement; p = p.parentElement) {
      const cs = getComputedStyle(p); if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
      const q = p.getBoundingClientRect(); x1 = Math.max(x1, q.left); y1 = Math.max(y1, q.top); x2 = Math.min(x2, q.right); y2 = Math.min(y2, q.bottom);
    }
    x1 = Math.max(x1, 0); y1 = Math.max(y1, 0); x2 = Math.min(x2, innerWidth); y2 = Math.min(y2, innerHeight);
    return { x: x1, y: y1, w: Math.max(0, x2 - x1), h: Math.max(0, y2 - y1), full: r };
  };
  // fully on screen (a control half-scrolled out of its strip/list is checked once it is scrolled in)
  const vis = (e) => { const c = clip(e), r = c.full; const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.05 && c.w >= r.width - 1 && c.h >= r.height - 1; };
  const sel = 'button:not([disabled]),a[href],input,select,textarea,[role="button"],[data-tab],[data-mana],[data-deck],[data-boss],[data-wing]';
  const skipIn = opts.skipIn || [];
  const els = [...document.querySelectorAll(sel)].filter((e) => vis(e) && !skipIn.some((s) => e.closest(s)) && !e.closest('[aria-hidden="true"]'));
  const uniq = els.filter((e) => !els.some((o) => o !== e && o.contains(e)));
  const name = (e) => (e.id ? '#' + e.id : e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '')) + (e.textContent ? ` "${e.textContent.trim().replace(/\s+/g, ' ').slice(0, 18)}"` : '');
  const rect = (e) => clip(e);
  // what is actually drawn on top at the control's centre (catches covered controls)
  const covered = uniq.filter((e) => { const r = e.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return t && !e.contains(t) && !t.contains(e) && !(opts.okCover || []).some((s) => t.closest(s)); }).map(name);
  const small = uniq.filter((e) => { const r = e.getBoundingClientRect(); const min = (opts.min || {})[e.id] || 40; return !(opts.sizeSkip || []).some((s) => e.closest(s)) && (r.height < min - 0.5 || r.width < Math.min(min, 40) - 0.5); }).map((e) => `${name(e)} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`);
  const over = [];
  for (let i = 0; i < uniq.length; i++) for (let j = i + 1; j < uniq.length; j++) {
    const a = rect(uniq[i]), b = rect(uniq[j]);
    const ix = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), iy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    if (ix > 2 && iy > 2 && !(opts.overlapOk || []).some((s) => uniq[i].closest(s) && uniq[j].closest(s))) over.push(`${name(uniq[i])} × ${name(uniq[j])}`);
  }
  const hOverflow = document.documentElement.scrollWidth - innerWidth;
  return { count: uniq.length, covered, small, over, hOverflow };
}
const boxOf = (page, s) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }, s);
const intersects = (a, b) => a && b && Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1;

// ---- death in place, History pairs, hidden enemy Secret, spell wind-up, board keywords (needs window.__T) ----
const returning = (p) => p.addInitScript(() => { try { localStorage.setItem('ro_qa_first', '0'); localStorage.setItem('ro_qa_no_tutorial', '1'); localStorage.removeItem('ro_match_v1'); } catch {} }); // no welcome window on the fresh saves used here
let expectMissing = false; // the broken-art test requests a missing file on purpose
// the VS + coin opening runs first (about 3 s), then the Mulligan cards fly in: wait until they rest
async function mullReady(page) { await page.waitForSelector('#mullOk', { timeout: 12000 }).catch(() => fail(page.viewportSize(), 'mulligan', 'the Mulligan never opened after the VS opening')); await page.waitForTimeout(900); }
async function uxChecks(page, vp) {
  if (!(await page.evaluate(() => !!(window.__T && window.__T.afterAction && !window.__T.g.over)))) return;
  const errBefore = failures.length;
  const mk = (side, id) => `(() => { const T = window.__T, g = T.g, d = g.cards['${id}']; const m = { uid: g.uid++, id: '${id}', side: ${side}, name: d.name, atk: d.atk, hp: d.hp, maxHp: d.hp, taunt: !!d.taunt, shield: false, charge: false, rush: !!d.rush, lifesteal: false, cleave: false, thorns: 0, poison: false, stealth: false, windfury: false, spellDmg: 0, spellGrow: false, frozen: false, silenced: false, dr: d.deathrattle || null, sick: false, attacks: 1, refine: 0, durability: 0, cooldown: 0 }; g.players[${side}].board.push(m); return m.uid; })()`;
  await page.evaluate(() => { const T = window.__T; for (const p of T.g.players) p.board.length = 0; T.g.players[0].secrets.length = 0; T.render(); });
  const a = await page.evaluate(mk(0, 'rz_felt')), v = await page.evaluate(mk(1, 'rz_tok_wisp')), w = await page.evaluate(mk(1, 'rz_tok_wisp'));
  await page.evaluate(() => window.__T.render()); await page.waitForTimeout(900);
  const relBox = (sel) => page.evaluate((sel) => { const e = document.querySelector(sel), h = document.querySelector('#hero-1 .hero-frame'); if (!e || !h) return null; const r = e.getBoundingClientRect(), q = h.getBoundingClientRect(); return { x: r.left - q.left, y: r.top - q.top, w: r.width, h: r.height }; }, sel);
  // 1) board keywords: a Last Breath + Rush minion lists both (same extractor as the hand)
  if (vp.height > 520) {
    const r = await boxOf(page, `.minion[data-uid="${a}"]`);
    await page.mouse.move(5, 5); await page.mouse.move(r.x + r.w / 2, r.y + r.h / 2, { steps: 6 }); await page.waitForTimeout(500);
    const t = await page.evaluate(() => (document.querySelector('#preview.on') || {}).textContent || '');
    if (!/Last Breath|เสียงสุดท้าย/.test(t) || !/Rush|จู่โจม/.test(t)) fail(vp, 'keywords', 'board hover on Felt does not list Last Breath + Rush: ' + t.slice(0, 120));
    await page.mouse.move(5, 5); await page.waitForTimeout(200);
  }
  // 2+3) attack -> damage -> death: the corpse appears exactly where the minion was and dissolves in place
  const before = await relBox(`.minion[data-uid="${v}"]`), wBefore = await relBox(`.minion[data-uid="${w}"]`); const wSamples = [];
  await page.evaluate(({ a, v }) => { const T = window.__T, g = T.g; const en = g.players[1]; const i = en.board.findIndex((m) => m.uid === v); en.board.splice(i, 1);
    g.events.push({ type: 'attack', from: { side: 0, kind: 'minion', uid: a }, to: { side: 1, kind: 'minion', uid: v } }, { type: 'dmg', ref: { side: 1, kind: 'minion', uid: v }, amt: 3 }, { type: 'die', uid: v }); T.afterAction(); }, { a, v });
  const samples = [];
  for (let k = 0; k < 60; k++) { const s = await relBox('#corpseLayer .corpse'); if (s) { samples.push(s); const ws = await relBox(`.minion[data-uid="${w}"]`); if (ws) wSamples.push(ws); } else if (samples.length) break; await page.waitForTimeout(25); }
  if (!samples.length) fail(vp, 'death', 'no corpse was drawn for the dying minion');
  else {
    const f = samples[0], d0 = Math.max(Math.abs(f.x - before.x), Math.abs(f.y - before.y), Math.abs(f.w - before.w), Math.abs(f.h - before.h));
    const cx = (s) => s.x + s.w / 2, cy = (s) => s.y + s.h / 2, drift = Math.max(...samples.map((s) => Math.hypot(cx(s) - cx(f), cy(s) - cy(f))));
    if (d0 > 2) fail(vp, 'death', `corpse spawned ${d0.toFixed(1)}px off the minion's rect (${JSON.stringify(before)} vs ${JSON.stringify(f)})`);
    if (drift > 2) fail(vp, 'death', `corpse moved ${drift.toFixed(1)}px while dying (should stay in place)`);
    // survivors hold still while the corpse dissolves (even though the 'dmg' refresh already dropped the dead node)
    const hold = Math.max(0, ...wSamples.map((s) => Math.hypot(s.x - wBefore.x, s.y - wBefore.y)));
    if (hold > 2.5) fail(vp, 'death', `survivor moved ${hold.toFixed(1)}px while the corpse was still dissolving`);
  }
  await page.waitForFunction(() => window.__T.st.pendingFx === 0, null, { timeout: 10000 }).catch(() => fail(vp, 'death', 'death chain never finished'));
  const pair = await page.evaluate(() => { const t = document.querySelector('.h-tile .h-pair'); if (!t) return null; const tile = t.closest('.h-tile'); tile.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' })); if (!tile.classList.contains('open')) tile.classList.add('open'); const pop = tile.querySelector('.h-pop'), r = pop.getBoundingClientRect();
    const o = { dmg: (tile.querySelector('.h-dmg') || {}).textContent, x: !!tile.querySelector('.h-x'), w: r.width, in: r.left >= 0 && r.right <= innerWidth + 0.5 && r.top >= -0.5 && r.bottom <= innerHeight + 0.5 }; return o; });
  if (process.env.QA_SHOTS) await page.screenshot({ path: `${process.env.QA_SHOTS}/${vp.width}_history_pair.png` });
  await page.evaluate(() => document.querySelectorAll('.h-tile.open').forEach((t) => t.classList.remove('open')));
  if (!pair) fail(vp, 'history', 'the attack History tile has no [attacker] -> [target] pair');
  else {
    if (pair.dmg !== '-3' || !pair.x) fail(vp, 'history', `pair badge ${pair.dmg} / red X ${pair.x}`);
    if (vp.height <= 520 && pair.w > 260.5) fail(vp, 'history', `phone pair popover is ${Math.round(pair.w)}px wide (> 260)`);
    if (!pair.in) fail(vp, 'history', 'pair popover runs off the screen');
  }
  // ...and afterwards it has glided into its new slot (the board re-centred)
  { const wAfter = await relBox(`.minion[data-uid="${w}"]`); if (wAfter && Math.abs(wAfter.x - wBefore.x) < 2) fail(vp, 'death', 'survivor never glided into its new slot'); }
  // Flurry: a swirling aura on the frame, no small icon
  { const wf = await page.evaluate(() => { const T = window.__T, m = T.g.players[1].board[0]; if (!m) return null; m.windfury = true; T.render(); const e = document.querySelector(`.minion[data-uid="${m.uid}"]`); const r = { aura: !!e.querySelector('.m-wind'), icon: !!e.querySelector('.mi-wind') }; m.windfury = false; T.render(); return r; });
    if (wf && (!wf.aura || wf.icon)) fail(vp, 'windfury', `aura ${wf.aura}, icon ${wf.icon}`); }
  // hand cards carry no persistent will-change (Chrome would keep a blurry 1x bitmap for the first hover zoom)
  { const wc = await page.evaluate(() => { const c = document.querySelector('#hand .card[data-hand]'); return c ? getComputedStyle(c).willChange : 'auto'; });
    if (wc !== 'auto') fail(vp, 'hover', `hand card will-change is '${wc}'`); }
  // broken art: retried with ?_r=1, then the fallback art (never a black box)
  expectMissing = true;
  { const fb = await page.evaluate(async () => { const im = document.createElement('img'); document.getElementById('stage').appendChild(im); im.src = 'assets/__missing_art__.webp';
      for (let k = 0; k < 40 && !im.dataset.artFb; k++) await new Promise((r) => setTimeout(r, 50));
      for (let k = 0; k < 40 && !(im.complete && im.naturalWidth); k++) await new Promise((r) => setTimeout(r, 50));
      const o = { retried: im.dataset.artRetry === '1', fb: im.dataset.artFb === '1', ok: im.naturalWidth > 0 }; im.remove(); return o; });
    if (!fb.retried || !fb.fb || !fb.ok) fail(vp, 'art', 'broken image fallback: ' + JSON.stringify(fb)); }
  await page.waitForTimeout(200); expectMissing = false;
  // the survivor glided back to the centre slot
  const glide = await page.evaluate((w) => { const e = document.querySelector(`.minion[data-uid="${w}"]`); return e ? e.getAnimations().filter((x) => x.playState === 'running').length : -1; }, w);
  if (glide > 0) fail(vp, 'death', 'survivor still mid-glide after the chain finished');
  // 4) hidden enemy Secret: shown as '(?)', never named
  await page.evaluate(() => { const T = window.__T; T.g.events.push({ type: 'play', side: 1, id: null, hidden: true }); T.afterAction(); });
  await page.waitForFunction(() => window.__T.st.pendingFx === 0, null, { timeout: 8000 }).catch(() => fail(vp, 'secret', 'hidden Secret play never finished'));
  const sec = await page.evaluate(() => (document.querySelector('.h-tile .h-pop-title') || {}).textContent || '');
  if (!/\(\?\)/.test(sec)) fail(vp, 'secret', 'hidden enemy Secret tile reads: ' + sec);
  // 5) spell: wind-up before it resolves (a no-damage spell still takes a readable beat: about 700 ms by design, 600 leaves room for timer jitter and still catches a lost wind-up)
  const t0 = Date.now();
  await page.evaluate(() => { const T = window.__T; T.g.events.push({ type: 'play', side: 0, id: 'rz_true_plan', target: null }); T.afterAction(); });
  await page.waitForFunction(() => window.__T.st.pendingFx === 0, null, { timeout: 8000 }).catch(() => fail(vp, 'spell', 'spell play never finished'));
  const ms = Date.now() - t0, spd = await page.evaluate(() => localStorage.getItem('ro_duel_speed_v2') === '2' ? 2 : 1);
  if (ms * spd < 600) fail(vp, 'spell', `spell resolved in ${ms}ms (no wind-up beat)`);
  // ---- game feel: AoE sweep, barrage cadence, stacked float text, stat bump, trap reveal class ----
  const e1 = await page.evaluate(mk(1, 'rz_tok_wisp')), e2 = await page.evaluate(mk(1, 'rz_tok_wisp')), e3 = await page.evaluate(mk(1, 'rz_tok_wisp'));
  await page.evaluate(() => window.__T.render()); await page.waitForTimeout(500);
  const spdF = await page.evaluate(() => (localStorage.getItem('ro_duel_speed_v2') === '2' ? 2 : 1));
  const timed = async (fn, arg) => { const t0 = Date.now(); await page.evaluate(fn, arg); await page.waitForFunction(() => window.__T.st.pendingFx === 0, null, { timeout: 12000 }).catch(() => fail(vp, 'feel', 'chain never finished')); return (Date.now() - t0) * spdF; };
  const aoe = await timed((u) => { const T = window.__T; T.g.events.push({ type: 'play', side: 0, id: 'rz_el_minya', target: null }, ...u.map((uid) => ({ type: 'dmg', ref: { side: 1, kind: 'minion', uid }, amt: 1 }))); T.afterAction(); }, [e1, e2, e3]);
  if (aoe > 2300 * SLOW) fail(vp, 'feel', `AoE spell on 3 minions took ${aoe}ms (sequential projectiles?)`);
  const bar = await timed((u) => { const T = window.__T; const hits = [u[0], u[1], u[0], u[2], u[1], u[0]]; T.g.events.push({ type: 'play', side: 0, id: 'rz_final_loop', target: null }, ...hits.map((uid) => ({ type: 'dmg', ref: { side: 1, kind: 'minion', uid }, amt: 1 }))); T.afterAction(); }, [e1, e2, e3]);
  if (bar - 980 > 2900 * SLOW) fail(vp, 'feel', `6-hit barrage took ${bar}ms (should be ~140ms per missile after the 980ms Legendary cut-in)`);
  const fl = await page.evaluate((u) => { const T = window.__T; T.g.events.push({ type: 'dmg', ref: { side: 1, kind: 'minion', uid: u }, amt: 2, weak: true }); T.afterAction();
    return new Promise((res) => setTimeout(() => { const f = [...document.querySelectorAll('#fx .float')].map((x) => parseFloat(x.style.top)); res(f); }, 120)); }, e1);
  if (fl.length < 2 || new Set(fl).size < 2) fail(vp, 'feel', `stacked float texts share one height: ${JSON.stringify(fl)}`);
  await page.waitForFunction(() => window.__T.st.pendingFx === 0, null, { timeout: 8000 }).catch(() => {});
  // a big WEAK hit shows exactly one 'WEAK!' (the burst), not burst + float
  await page.waitForTimeout(1300); // let earlier float texts expire
  const weakN = await page.evaluate((u) => { const T = window.__T; T.g.events.push({ type: 'dmg', ref: { side: 1, kind: 'minion', uid: u }, amt: 4, weak: true }); T.afterAction();
    return new Promise((res) => setTimeout(() => res([...document.querySelectorAll('#fx .float, #fx .crit-burst')].filter((x) => /WEAK|แพ้ธาตุ/.test(x.textContent)).length), 160)); }, e3);
  await page.waitForFunction(() => window.__T.st.pendingFx === 0, null, { timeout: 8000 }).catch(() => {});
  if (weakN !== 1) fail(vp, 'feel', `a 4-damage WEAK hit shows ${weakN} WEAK! labels`);
  const bump = await page.evaluate((u) => { const T = window.__T, f = T.E.findMinion(T.g, u); f.m.atk += 2; T.render(); const b = document.querySelector(`.minion[data-uid="${u}"] .badge.atk`); return !!(b && b.getAnimations().length); }, e2);
  if (!bump) fail(vp, 'feel', 'Attack badge did not pop after a buff');
  const trap = await timed(() => { const T = window.__T; T.g.events.push({ type: 'secret', side: 0, id: 'ar_landmine' }); T.afterAction();
    window.__trapCls = null; const iv = setInterval(() => { const c = document.querySelector('#trCardWrap .card'); if (c) { window.__trapCls = c.className; clearInterval(iv); } }, 30); });
  const trapCls = await page.evaluate(() => window.__trapCls);
  // Lifesteal attack -> heal: the pink bolt path runs without errors (page errors fail the run)
  const lsMs = await timed((u) => { const T = window.__T, g = T.g, a = g.players[0].board.find((m) => m.uid === u.a) || g.players[0].board[0]; if (!a) return; a.lifesteal = true;
    g.events.push({ type: 'attack', from: { side: 0, kind: 'minion', uid: a.uid }, to: { side: 1, kind: 'minion', uid: u.t } }, { type: 'dmg', ref: { side: 1, kind: 'minion', uid: u.t }, amt: 1 }, { type: 'heal', ref: { side: 0, kind: 'hero' }, amt: 1 }); T.afterAction(); }, { a: -1, t: e2 });
  // ---- a drawn card never shows in hand before its draw animation lands it ----
  const pd = await page.evaluate(async () => {
    const T = window.__T, P = T.g.players[0]; const c1 = { uid: T.g.uid++, id: 'rz_tok_wisp' }, c2 = { uid: T.g.uid++, id: 'rz_tok_wisp' }; P.hand.push(c1, c2);
    T.g.events.push({ type: 'draw', side: 0, id: c1.id, uid: c1.uid }, { type: 'draw', side: 0, id: c2.id, uid: c2.uid }); T.afterAction(); T.render(); // an extra render right away must not reveal them
    const vis = (u) => { const e = document.querySelector(`#hand .card[data-uid="${u}"]`); return e ? getComputedStyle(e).visibility : 'none'; };
    const early = [vis(c1.uid), vis(c2.uid)]; await new Promise((r) => setTimeout(r, 300)); const mid = vis(c2.uid);
    for (let k = 0; k < 120 && T.st.pendingFx; k++) await new Promise((r) => setTimeout(r, 50));
    return { early, mid, late: [vis(c1.uid), vis(c2.uid)] }; });
  if (pd.early.some((v) => v !== 'hidden') || pd.mid !== 'hidden') fail(vp, 'draw', `drawn card visible in hand too early: ${JSON.stringify(pd)}`);
  if (pd.late.some((v) => v !== 'visible')) fail(vp, 'draw', `drawn card never revealed in hand: ${JSON.stringify(pd.late)}`);
  // ---- VFX: decals appear on impact, the stage dims for an AoE, and the loop sleeps when everything has faded ----
  const vx = await page.evaluate(async (u) => { const T = window.__T, V = T.S.VFX; if (!V || !V.stats) return null;
    T.g.events.push({ type: 'play', side: 0, id: 'sig_meltdown', target: null }, { type: 'dmg', ref: { side: 1, kind: 'minion', uid: u[0] }, amt: 1 }, { type: 'dmg', ref: { side: 1, kind: 'minion', uid: u[1] }, amt: 1 }); T.afterAction();
    let decals = 0, dim = 0; for (let k = 0; k < 80 && (T.st.pendingFx || k < 10); k++) { const s = V.stats(); decals = Math.max(decals, s.decals); dim = Math.max(dim, s.dim); await new Promise((r) => setTimeout(r, 40)); }
    let idle = false; for (let k = 0; k < 80 && !idle; k++) { idle = V.stats().idle; if (!idle) await new Promise((r) => setTimeout(r, 50)); }
    return { decals, dim, idle }; }, [e1, e3]);
  if (vx) {
    if (vx.dim < 0.1) fail(vp, 'vfx', `AoE did not dim the stage (peak ${vx.dim.toFixed(2)})`);
    if (!vx.idle) fail(vp, 'vfx', 'VFX loop never went idle after effects faded');
  } else fail(vp, 'vfx', 'VFX stats not exposed');
  // ---- full-screen layers cover the whole viewport (no side margins on 21:9) ----
  const cover = await page.evaluate(async () => {
    const full = (el) => { if (!el) return 'missing'; const r = el.getBoundingClientRect(); return Math.abs(r.left) < 1 && Math.abs(r.top) < 1 && Math.abs(r.width - innerWidth) < 1.5 && Math.abs(r.height - innerHeight) < 1.5 ? 'ok' : `${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)} vs ${innerWidth}x${innerHeight}`; };
    const out = { trap: full(document.getElementById('trapReveal')), loc: full(document.getElementById('locCutscene')) };
    const rf = document.getElementById('refineModal'); rf.classList.remove('hidden'); out.refine = full(rf); rf.classList.add('hidden');
    const m = document.getElementById('clsModal'), keep = m.innerHTML; m.innerHTML = '<div class="overlay"><div class="modal-box" style="width:600px;height:300px"></div></div>';
    const ov = m.querySelector('.overlay'); out.result = full(ov); const box = ov.firstChild.getBoundingClientRect(); out.boxIn = box.left >= 0 && box.right <= innerWidth + 1 && box.top >= 0 && box.bottom <= innerHeight + 1; m.innerHTML = keep;
    out.outside = !document.querySelector('#stage #trapReveal, #stage #locCutscene, #stage .overlay'); return out; });
  for (const k of ['trap', 'loc', 'refine', 'result']) if (cover[k] !== 'ok') fail(vp, 'overlay', `${k} does not fill the viewport: ${cover[k]}`);
  if (!cover.boxIn) fail(vp, 'overlay', 'overlay content is not inside the viewport');
  if (!cover.outside) fail(vp, 'overlay', 'a full-screen layer is still inside the scaled #stage');
  if (!/cls-/.test(trapCls || '')) fail(vp, 'feel', `trap reveal card has no class colour (${trapCls})`);
  // ---- minion / secret / deathrattle damage has VFX too; snappy draw; fanned shuffle; sync-decoded reveals ----
  const fx0 = await page.evaluate(() => Object.assign({ aoe: 0, proj: 0 }, window.__T.S.fxStats));
  // Rem-style Arrival hitting all enemy minions -> one AoE sweep
  await timed((u) => { const T = window.__T, g = T.g, d = g.cards.rz_rem; const m = { uid: g.uid++, id: 'rz_rem', side: 0, name: d.name, atk: d.atk, hp: d.hp, maxHp: d.hp, attacks: 0, sick: true }; g.players[0].board.push(m);
    T.g.events.push({ type: 'play', side: 0, id: 'rz_rem', target: null }, { type: 'summon', uid: m.uid }, ...u.map((uid) => ({ type: 'dmg', ref: { side: 1, kind: 'minion', uid }, amt: 1 }))); T.afterAction(); }, [e1, e2, e3]);
  // single-target Battlecry -> a projectile from the minion
  await timed((u) => { const T = window.__T, g = T.g, d = g.cards.mc_hammer_f; const m = { uid: g.uid++, id: 'mc_hammer_f', side: 0, name: d.name, atk: d.atk, hp: d.hp, maxHp: d.hp, attacks: 0, sick: true }; g.players[0].board.push(m);
    T.g.events.push({ type: 'play', side: 0, id: 'mc_hammer_f', target: { side: 1, kind: 'minion', uid: u } }, { type: 'summon', uid: m.uid }, { type: 'dmg', ref: { side: 1, kind: 'minion', uid: u }, amt: 1 }); T.afterAction(); }, e1);
  // Crusch lifts the minion she hits off the board (stage/film.js, lift): afterwards it stands there again
  await timed((u) => { const T = window.__T, g = T.g, d = g.cards.rz_crusch; const m = { uid: g.uid++, id: 'rz_crusch', side: 0, name: d.name, atk: d.atk, hp: d.hp, maxHp: d.hp, attacks: 0, sick: true }; g.players[0].board.push(m);
    T.g.events.push({ type: 'play', side: 0, id: 'rz_crusch', target: { side: 1, kind: 'minion', uid: u } }, { type: 'summon', uid: m.uid }, { type: 'dmg', ref: { side: 1, kind: 'minion', uid: u }, amt: 3 }); T.afterAction(); }, e1);
  await page.waitForFunction(() => !document.querySelector('#ultFilm'), null, { timeout: 20000 }).catch(() => fail(vp, 'film', 'the film of Crusch never ended'));
  if (await page.evaluate(() => [...document.querySelectorAll('.minion')].some((e) => e.style.opacity === '0'))) fail(vp, 'film', 'the minion Crusch lifted did not come back');
  // a trap goes off where it was sprung (stage/trap.js); an Arrival's damage still flies
  await timed((u) => { const T = window.__T; T.g.events.push({ type: 'secret', side: 0, id: 'gs_mine_tr' }, { type: 'dmg', ref: { side: 1, kind: 'minion', uid: u }, amt: 1 }); T.afterAction(); }, e2);
  const fx1 = await page.evaluate(() => Object.assign({ aoe: 0, proj: 0 }, window.__T.S.fxStats));
  if (fx1.aoe - fx0.aoe < 1) fail(vp, 'minion fx', 'Rem hitting all enemy minions showed no AoE sweep');
  if (fx1.proj - fx0.proj < 1) fail(vp, 'minion fx', 'Battlecry damage fired no projectile'); if ((fx1.trap || 0) - (fx0.trap || 0) < 1) fail(vp, 'minion fx', 'the trap did not go off');
  // draw: ~940ms per card at 1x
  const drawMs = await timed(() => { const T = window.__T, P = T.g.players[0]; const c = { uid: T.g.uid++, id: 'rz_tok_wisp' }; P.hand.push(c); T.g.events.push({ type: 'draw', side: 0, id: c.id, uid: c.uid }); T.afterAction(); });
  if (drawMs > 1350 * SLOW) fail(vp, 'draw', `one draw took ${drawMs}ms (target ~940ms)`);
  // shuffle 3: a clear fan, and the cards enter the deck one by one
  const shuf = await page.evaluate(async () => { const T = window.__T; T.g.events.push({ type: 'shuffle', side: 0, id: 'rz_tok_wisp', count: 3 }); T.afterAction();
    let xs = null; const counts = [];
    for (let k = 0; k < 120; k++) { const els = [...document.querySelectorAll('#drawLayer .dl-card')]; if (els.length === 3) { const at = els.map((e) => { const r = e.getBoundingClientRect(); return r.left + r.width / 2; }), gap = (l) => Math.min(...l.slice(1).map((x, i) => Math.abs(x - l[i]))); if (!xs || gap(at) > gap(xs)) xs = at; } /* the fan at its widest */ const live = els.filter((e) => e.getAnimations().length && +getComputedStyle(e).opacity > 0.05).length; counts.push(live); if (k > 15 && !els.length) break; await new Promise((r) => setTimeout(r, 25)); }
    return { xs, distinct: [...new Set(counts)].length }; });
  await page.waitForFunction(() => window.__T.st.pendingFx === 0, null, { timeout: 8000 }).catch(() => {});
  const gapPx = shuf.xs ? Math.min(...shuf.xs.slice(1).map((x, i) => Math.abs(x - shuf.xs[i]))) : 0;
  if (!shuf.xs || gapPx < 55) fail(vp, 'shuffle', `3 shuffled cards are not fanned (min gap ${gapPx.toFixed(0)}px on screen)`);
  // reveal cards decode synchronously
  const dec = await page.evaluate(() => { const T = window.__T; T.g.events.push({ type: 'play', side: 1, id: 'rz_tok_wisp', target: null }); T.afterAction(); return new Promise((r) => setTimeout(() => r((document.querySelector('#reveal img') || {}).decoding || 'none'), 200)); });
  await page.waitForFunction(() => window.__T.st.pendingFx === 0, null, { timeout: 8000 }).catch(() => {});
  if (dec !== 'sync') fail(vp, 'art', `reveal image decoding = ${dec}`);
  await page.evaluate(() => { const T = window.__T; for (const p of T.g.players) p.board.length = 0; T.render(); });
  if (failures.length === errBefore) console.log(`  ${vp.width}x${vp.height} feel: AoE x3 ${aoe}ms, barrage x6 ${bar}ms, minion fx +${fx1.aoe - fx0.aoe} AoE / +${fx1.proj - fx0.proj} bolts, draw ${drawMs}ms, shuffle fan ${gapPx.toFixed(0)}px, float stack ${fl.length}, stat bump, single WEAK!, draws hidden until drawn, vfx dim ${vx && vx.dim.toFixed(2)} / decals ${vx && vx.decals} / idle ${vx && vx.idle}, trap class ${String(trapCls).match(/cls-\S+/)}, overlays full-viewport`);
  await page.evaluate(() => { const T = window.__T; for (const p of T.g.players) p.board.length = 0; T.render(); });
  if (failures.length === errBefore) console.log(`  ${vp.width}x${vp.height} ux: corpse in place (${samples.length} frames), History pair -3 + X (${pair && Math.round(pair.w)}px), hidden Secret '(?)', spell wind-up ${ms}ms`);
}

const b = await chromium.launch();
for (const vp of VIEWPORTS) {
  const ctx = await b.newContext({ viewport: vp, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  // phones run in Thai by default (longest labels); QA_LANG=en for English
  await ctx.addInitScript((lang) => { try { localStorage.setItem('ro_duel_lang', lang); } catch {} }, process.env.QA_LANG || 'th');
  const page = await ctx.newPage(); await returning(page);
  page.on('pageerror', (e) => fail(vp, 'page', 'JS error: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !expectMissing && !/fonts\.g|ERR_FAILED/.test(m.text())) fail(vp, 'console', m.text()); });
  page.on('response', (r) => { if (r.status() >= 400 && !/fonts\.g|__missing_art__/.test(r.url())) fail(vp, 'http', `${r.status()} ${r.url()}`); });
  await page.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
  const check = async (screen, opts = {}) => {
    await page.waitForTimeout(400);
    const r = await page.evaluate(scan, opts);
    if (!r.count) fail(vp, screen, 'no interactive elements found');
    r.covered.forEach((x) => fail(vp, screen, 'covered control: ' + x));
    r.small.forEach((x) => fail(vp, screen, 'control below minimum size: ' + x));
    r.over.forEach((x) => fail(vp, screen, 'overlapping controls: ' + x));
    if (r.hOverflow > 0) fail(vp, screen, `horizontal overflow ${r.hOverflow}px`);
    if (process.env.QA_SHOTS) await page.screenshot({ path: `${process.env.QA_SHOTS}/${vp.width}_${screen}.png` });
    // scroll every vertical scroller to its end and check what comes into view there (filter bar, Play, lists)
    const moved = await page.evaluate(() => { let n = 0; for (const e of [document.scrollingElement, ...document.querySelectorAll('*')]) { if (!e) continue; const cs = e === document.scrollingElement ? null : getComputedStyle(e); if (e.scrollHeight > e.clientHeight + 4 && (!cs || /auto|scroll/.test(cs.overflowY))) { e.dataset.qaTop = e.scrollTop; e.scrollTop = e.scrollHeight; n++; } } return n; });
    let r2 = { count: 0 };
    if (moved) {
      await page.waitForTimeout(250);
      r2 = await page.evaluate(scan, opts);
      r2.covered.forEach((x) => fail(vp, screen + ' (scrolled)', 'covered control: ' + x));
      r2.small.forEach((x) => fail(vp, screen + ' (scrolled)', 'control below minimum size: ' + x));
      r2.over.forEach((x) => fail(vp, screen + ' (scrolled)', 'overlapping controls: ' + x));
      if (process.env.QA_SHOTS) await page.screenshot({ path: `${process.env.QA_SHOTS}/${vp.width}_${screen}_scrolled.png` });
      await page.evaluate(() => { for (const e of [document.scrollingElement, ...document.querySelectorAll('[data-qa-top]')]) { if (e && e.dataset && e.dataset.qaTop != null) { e.scrollTop = +e.dataset.qaTop; delete e.dataset.qaTop; } else if (e === document.scrollingElement) e.scrollTop = 0; } });
    }
    console.log(`  ${vp.width}x${vp.height} ${screen}: ${r.count}${moved ? ` + ${r2.count} (scrolled)` : ''} controls checked`);
  };
  await page.goto(URL); await page.waitForTimeout(900);
  await check('hub');
  // Open Packs count stays on its sign
  { const s = await boxOf(page, '#bPacks'), c = await boxOf(page, '#bPacks .hwb-count'); if (s && c && (c.y + c.h > s.y + s.h + 1)) fail(vp, 'hub', 'Open Packs badge hangs below the sign'); }
  await page.click('#bDuel'); await check('choose-deck', { overlapOk: ['.hp-grid'] });
  { const cut = await page.evaluate(() => { const d = document.querySelector('#hpDiff'), p = document.querySelector('#hpPlay'); return d && innerHeight <= 520 && innerWidth >= 600 && d.getBoundingClientRect().bottom > p.getBoundingClientRect().top + 1; }); if (cut) fail(vp, 'choose-deck', 'the AI difficulty button lies under Play'); }
  { const out = await page.evaluate(() => ['#hpPlay', '#hpBack', '#hpCollection'].filter((s) => { const e = document.querySelector(s); if (!e) return true; const r = e.getBoundingClientRect(); return r.top < 0 || r.bottom > innerHeight + 0.5 || r.left < 0 || r.right > innerWidth + 0.5; }));
    if (out.length) fail(vp, 'choose-deck', `not fully on screen without scrolling: ${out.join(', ')}`); }
  { const txt = await page.evaluate(() => document.querySelector('.hp-deck.sel .hp-count, .hp-deck .hp-count')?.textContent); if (txt && txt !== '30/30') fail(vp, 'choose-deck', `starter deck is ${txt}`); }
  { const bad = await page.evaluate(() => { const ds = [...document.querySelectorAll('.hp-grid > .hp-deck')]; return [...document.querySelectorAll('.hp-deck .hp-medal')].some((m) => { const r = m.getBoundingClientRect(), own = m.closest('.hp-deck'); return ds.some((d) => { if (d === own) return false; const q = d.getBoundingClientRect(); return Math.min(r.right, q.right) - Math.max(r.left, q.left) > 1 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 1; }); }); }); if (bad) fail(vp, 'choose-deck', 'a class emblem tab runs into the next deck banner'); }
  for (const sel of ['.hp-deck .hp-warn']) { const inside = await page.evaluate((sel) => [...document.querySelectorAll(sel)].every((e) => { const d = e.closest('.hp-deck').getBoundingClientRect(), r = e.getBoundingClientRect(); return r.left >= d.left - 1 && r.right <= d.right + 1 && r.top >= d.top - 1 && r.bottom <= d.bottom + 1; }), sel); if (!inside) fail(vp, 'choose-deck', `${sel} juts outside its deck card`); }
  await page.goto(URL); await page.waitForTimeout(700); await page.click('#bTower');
  await check('tower', { overlapOk: ['.et-wings'] });
  { const go = await page.evaluate(() => { const b = document.querySelector('#etGo'); if (!b) return null; const r = b.getBoundingClientRect(), rg = document.createRange(); rg.selectNodeContents(b); const t = rg.getBoundingClientRect(); return { ok: t.left >= r.left - 1 && t.right <= r.right + 1 && t.top >= r.top - 1 && t.bottom <= r.bottom + 1, cx: Math.abs((t.left + t.right) / 2 - (r.left + r.right) / 2) }; }); if (go && (!go.ok || go.cx > 3)) fail(vp, 'tower', `Go button label is not centred inside its circle (${JSON.stringify(go)})`); }
  await page.goto(URL); await page.waitForTimeout(700); await page.click('#bCol');
  await check('collection', { overlapOk: ['.hb-cards'], sizeSkip: ['.hb-card'] });
  { const m = await page.evaluate(() => { if (innerHeight > 520) return null; const R = (e) => e.getBoundingClientRect(), b = R(document.querySelector('.hb-book')), cs = [...document.querySelectorAll('.hb-card')].map(R), gems = [...document.querySelectorAll('.hb-mgem,#hbCraft')].map(R); return { n: cs.filter((r) => r.height > 95 && r.top >= b.top - 1 && r.bottom <= Math.min(b.bottom, innerHeight) + 1).length, cut: gems.some((r) => r.right > innerWidth || r.left < 0 || r.top < 0), hit: [...document.querySelectorAll('.hb-mgem')].filter((e) => { const r = R(e); return !e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }).length }; });
    if (m && (m.n !== 8 || m.cut || m.hit)) fail(vp, 'collection', `eight whole cards and the filters on one screen: ${JSON.stringify(m)}`); }
  { const n = await page.evaluate(() => { const t = document.querySelector('.hb-tabs'); return t ? { rows: new Set([...t.children].map((c) => Math.round(c.getBoundingClientRect().top))).size, cols: new Set([...t.children].map((c) => Math.round(c.getBoundingClientRect().left))).size, nowrap: getComputedStyle(t).flexWrap } : null; }); if (n && n.rows > 1 && n.cols > 1) fail(vp, 'collection', `class tabs wrap into ${n.rows} rows`); }
  // deck edit: count badge must not touch NEW! or the element icon
  await page.evaluate(() => document.getElementById('hbNew').click()); await page.waitForTimeout(400);
  { const m = await page.evaluate(() => { const R = (e) => e.getBoundingClientRect(), hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1, g = R(document.querySelector('.cs-grid')), seen = [...document.querySelectorAll('.cs-arch')].map(R).filter((r) => r.top < Math.min(g.bottom, innerHeight)), btn = [...document.querySelectorAll('.cs-foot button')];
      return { whole: seen.filter((r) => r.bottom <= Math.min(g.bottom, innerHeight) + 1).length, over: btn.some((b) => seen.some((r) => hit(R(b), r)) || hit(R(b), R(document.querySelector('.cs-detail')))), off: btn.some((b) => b.disabled || R(b).bottom > innerHeight), empty: !document.querySelector('.cs-detail h3') }; });
    if (m.whole < 9 || m.over || m.off || m.empty) fail(vp, 'new-deck', `class picker: ${JSON.stringify(m)}`); }
  await page.evaluate(() => document.querySelector('.cs-arch[data-id="swordsman"]').click()); await page.waitForTimeout(200);
  await page.evaluate(() => document.getElementById('csScratch').click()); await page.waitForTimeout(600);
  for (let i = 0; i < 4; i++) await page.evaluate((i) => document.querySelectorAll('.hb-card:not(.hb-ph)')[i]?.click(), i);
  await check('deck-edit', { overlapOk: ['.hb-cards', '.hb-list'], sizeSkip: ['.hb-card'] });
  { const at = await page.evaluate(() => { const r = document.querySelector('.hb-card:not(.hb-ph)').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }), n = () => page.evaluate(() => [document.querySelector('.hb-count span')?.textContent, !!document.querySelector('#insOv')].join()), c0 = await n(), cd = await page.context().newCDPSession(page), T = (type, q) => cd.send('Input.dispatchTouchEvent', { type, touchPoints: q ? [{ x: q[0], y: q[1] }] : [] });
    await T('touchStart', at); await page.waitForTimeout(650); await T('touchEnd'); await page.waitForTimeout(500); const c1 = await n(); await page.keyboard.press('Escape'); await page.waitForTimeout(250); const c2 = await n();
    if (c1 !== c0.replace('false', 'true') || c2 !== c0) fail(vp, 'deck-edit', `holding a card reads it and adds nothing: ${JSON.stringify([c0, c1, c2])}`); }
  { const m = await page.evaluate(() => { if (innerHeight > 520) return null; const R = (e) => e.getBoundingClientRect(), b = R(document.querySelector('.hb-book')), cs = [...document.querySelectorAll('.hb-card')].map(R), gems = [...document.querySelectorAll('.hb-mgem,#hbCraft')].map(R); return { n: cs.filter((r) => r.height > 95 && r.top >= b.top - 1 && r.bottom <= Math.min(b.bottom, innerHeight) + 1).length, cut: gems.some((r) => r.right > innerWidth || r.left < 0 || r.top < 0), hit: [...document.querySelectorAll('.hb-mgem')].filter((e) => { const r = R(e); return !e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }).length }; });
    if (m && (m.n !== 8 || m.cut || m.hit)) fail(vp, 'deck-edit', `eight whole cards and the filters on one screen: ${JSON.stringify(m)}`); }
  { const bad = await page.evaluate(() => [...document.querySelectorAll('.hb-card .hb-in')].filter((inb) => { const r = inb.getBoundingClientRect(); return [...inb.closest('.hb-card').querySelectorAll('.hb-new,.elem-pip,.c-elem,[class*="elem"]')].some((o) => { const q = o.getBoundingClientRect(); return q.width && Math.min(r.right, q.right) - Math.max(r.left, q.left) > 1 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 1; }); }).length); if (bad) fail(vp, 'deck-edit', `${bad} deck-count badge(s) overlap NEW!/element icons`); }
  // active match
  await page.goto(URL); await page.waitForTimeout(700); await page.click('#bDuel'); await page.waitForTimeout(500);
  await page.evaluate(() => [...document.querySelectorAll('.hp-deck[data-deck]')].find((d) => /30\/30/.test(d.textContent))?.click()); await page.waitForTimeout(300);
  await page.evaluate(() => document.getElementById('hpPlay').click()); await mullReady(page);
  { await page.waitForSelector('#clsModal .mull-panel .card.mc', { timeout: 6000 }).catch(() => {});
    const m = await page.evaluate(() => { const c = document.querySelector('#clsModal .mull-panel .card.mc'), ok = document.getElementById('mullOk'); return c && { h: c.getBoundingClientRect().height, ok: ok.getBoundingClientRect().height, in: [...document.querySelectorAll('#clsModal .mull-panel .card.mc'), ok].every((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; }) }; });
    if (!m) fail(vp, 'mulligan', 'no Mulligan cards');
    else { if (m.h < vp.height * 0.5) fail(vp, 'mulligan', `cards are ${Math.round(m.h)}px tall (< 50% of the screen)`); if (m.ok < 44) fail(vp, 'mulligan', `confirm button ${Math.round(m.ok)}px tall`); if (!m.in) fail(vp, 'mulligan', 'cards / confirm button run off screen'); }
    if (process.env.QA_SHOTS) await page.screenshot({ path: `${process.env.QA_SHOTS}/${vp.width}_mulligan.png` }); }
  await page.evaluate(() => document.getElementById('mullOk') && document.getElementById('mullOk').click()); await page.waitForTimeout(2200);
  // Predict (needs the test harness hook window.__T: a dev build of the duel with { g, st, render })
  { const pr = await page.evaluate(() => { const T = window.__T; if (!T) return 'skip'; const P = T.g.players[0]; T.g.pending = { type: 'predict', side: 0, uids: P.deck.slice(0, 2).map((c) => c.uid), hook: {} }; T.render();
      const c = document.querySelector('#clsModal .predict-panel .card.mc'); const r = c && c.getBoundingClientRect(); const all = [...document.querySelectorAll('#clsModal .predict-panel .card.mc')].every((e) => { const q = e.getBoundingClientRect(); return q.left >= 0 && q.right <= innerWidth && q.top >= 0 && q.bottom <= innerHeight; });
      T.g.pending = null; T.render(); return r ? { h: r.height, all } : null; });
    if (pr === null) fail(vp, 'predict', 'Predict modal did not render');
    else if (pr !== 'skip') { if (pr.h < vp.height * 0.5) fail(vp, 'predict', `cards are ${Math.round(pr.h)}px tall (< 50% of the screen)`); if (!pr.all) fail(vp, 'predict', 'cards run off screen'); } }
  { const ti = await page.evaluate(() => document.getElementById('turnInfo').getBoundingClientRect().height); if (ti > 32) fail(vp, 'match', `turn label wraps on your turn (${Math.round(ti)}px tall)`); }
  await check('match', { skipIn: ['#stage'], min: { endTurn: 44, hudMenuBtn: 44, autoBtn: 44, speedBtn: 44 } });
  { const pw0 = await boxOf(page, '#power-0'); if (!pw0 || pw0.w < 52 || pw0.h < 52) fail(vp, 'match', `Hero Power is ${pw0 && Math.round(pw0.w)}x${pw0 && Math.round(pw0.h)} (< 52)`); }
  { const eh = await boxOf(page, '#enemyHand'); for (const id of ['#hudTR', '#hudMenuBtn', '#hudRail', '#mana-1']) if (intersects(eh, await boxOf(page, id))) fail(vp, 'match', `${id} overlaps the enemy hand`); }
  { const open = await page.evaluate(() => { const l = document.getElementById('logPanel'); return !l || !l.classList.contains('collapsed'); }); if (open) fail(vp, 'match', 'Combat Log is open by default'); }
  { const m1 = await boxOf(page, '#mana-1'), mem = await boxOf(page, '#mem-1'); if (mem && mem.w && intersects(m1, { ...mem, y: mem.y - 4, h: mem.h + 8 })) fail(vp, 'match', 'Memory badge touches the enemy mana bar'); }
  // full-bleed: no black pillarbox bars at the left / right screen edges
  { const shot = await page.screenshot({ type: 'png' });
    const probe = await b.newPage(); await returning(probe);
    const dark = await probe.evaluate(async (src) => { const im = new Image(); im.src = src; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
      const col = (cx) => { const d = x.getImageData(cx, 0, 1, im.height).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / (d.length / 4) / 3; };
      return { left: col(2), right: col(im.width - 3) }; }, 'data:image/png;base64,' + shot.toString('base64'));
    await probe.close();
    if (dark.left < 14 || dark.right < 14) fail(vp, 'match', `black side bar (edge brightness L ${dark.left.toFixed(1)} / R ${dark.right.toFixed(1)})`); }
  // hand: real on-screen card sizes (no double scaling) and no collision with Hero / Hero Power / Mana / Memory
  const handCheck = async (state, minW) => {
    const r = await page.evaluate(() => { const box = (e) => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; };
      const cards = [...document.querySelectorAll('#hand .card')].map((c) => { const inner = c.getBoundingClientRect(); return { w: c.offsetWidth * (inner.width / Math.max(1, c.getBoundingClientRect().width)) , b: box(c) }; });
      const scaleOf = (e) => { let k = 1; for (let p = e; p; p = p.parentElement) { const t = getComputedStyle(p).transform; if (t && t !== 'none') { const m = new DOMMatrix(t); k *= Math.hypot(m.a, m.b); } const sc = getComputedStyle(p).scale; if (sc && sc !== 'none') k *= parseFloat(sc); } return k; };
      const c0 = document.querySelector('#hand .card');
      const others = ['#hero-0 .hero-frame', '#hero-0', '#power-0', '#hudMana', '#mem-0.on', '#endTurn'].map((s) => [s, document.querySelector(s)]).filter(([, e]) => e && e.getBoundingClientRect().width && getComputedStyle(e).visibility !== 'hidden').map(([s, e]) => [s, box(e)]);
      return { n: cards.length, cardW: c0 ? c0.offsetWidth * scaleOf(c0.parentElement) : 0, cards: cards.map((c) => c.b), others }; });
    if (!r.n) { fail(vp, 'match', `${state} hand is empty`); return; }
    if (Math.abs(r.cardW / vp.height - minW) > 0.004) fail(vp, 'match', `${state} hand cards are ${(r.cardW / vp.height).toFixed(3)} of the screen height wide (Hearthstone: ${minW})`);
    const hit = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1;
    for (const [s, o] of r.others) { if (state === 'open' && /hero|power/.test(s)) continue; if (r.cards.some((c) => hit(c, o))) fail(vp, 'match', `${state} hand overlaps ${s}`); }
    console.log(`  ${vp.width}x${vp.height} ${state} hand: ${r.n} cards, ${r.cardW.toFixed(0)}px wide on screen`);
  };
  await handCheck('docked', 0.135);
  // real touch (CDP touch events => pointerType 'touch' + synthetic clicks): taps never play a card
  if (vp.width === 915) {
    const cdp = await ctx.newCDPSession(page);
    const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y]) => ({ x: Math.round(x), y: Math.round(y) })) });
    const tap = async (x, y) => { await touch('touchStart', [[x, y]]); await page.waitForTimeout(50); await touch('touchEnd', []); };
    const drag = async (x, y, dy, steps = 10) => { await touch('touchStart', [[x, y]]); for (let i = 1; i <= steps; i++) { await touch('touchMove', [[x, y + (dy * i) / steps]]); await page.waitForTimeout(16); } await touch('touchEnd', []); };
    const state = () => page.evaluate(() => ({ hand: document.querySelectorAll('#hand .card[data-hand]').length, mana: (document.querySelector('#hudMana .hm-hex b') || {}).textContent, board: document.querySelectorAll('#board-0 .minion').length, open: document.getElementById('hand').classList.contains('expanded'), peek: document.getElementById('handPeek').classList.contains('on'), sel: !!document.querySelector('#hand .card.selected') }));
    const pickCard = () => page.evaluate(() => { const cs = [...document.querySelectorAll('#hand .card.playable')]; const e = cs.find((c) => /is-minion/.test(c.className)) || cs.find((c) => !/is-spell/.test(c.className)) || cs[0]; if (!e) return null; const r = e.getBoundingClientRect(); return { i: e.dataset.hand, x: r.left + r.width / 2, y: Math.min(r.top + r.height * 0.55, innerHeight - 14), minion: /is-minion/.test(e.className) }; });
    const s0 = await state();
    const d = await boxOf(page, '#hand .card[data-hand]');
    await tap(d.x + d.w / 2, Math.min(d.y + d.h / 2, vp.height - 10)); await page.waitForTimeout(450);
    let s1 = await state();
    if (!s1.open || s1.hand !== s0.hand || s1.mana !== s0.mana || s1.board !== s0.board) fail(vp, 'touch', `tapping the docked hand: ${JSON.stringify({ s0, s1 })}`);
    let c = await pickCard();
    for (let t = 0; t < 4 && !(c && c.minion); t++) { // need a playable minion for the drag test: pass turns until one shows up
      await page.evaluate(() => document.getElementById('endTurn').click());
      for (let i = 0; i < 120; i++) { await page.waitForTimeout(200); if (await page.evaluate(() => !document.getElementById('endTurn').disabled)) break; }
      await page.evaluate(() => { const b = document.querySelector('#clsModal [data-disc], #clsModal [data-pred]'); if (b) b.click(); });
      await page.waitForTimeout(500); if (!(await state()).open) { const h = await boxOf(page, '#hand .card[data-hand]'); await tap(h.x + h.w / 2, Math.min(h.y + h.h / 2, vp.height - 10)); await page.waitForTimeout(450); }
      c = await pickCard();
    }
    if (!c) fail(vp, 'touch', 'no playable card to test with');
    else {
      const base = await state();
      for (const n of [2, 3]) {
        for (let k = 0; k < n; k++) { await tap(c.x, c.y); await page.waitForTimeout(110); }
        await page.waitForTimeout(500);
        const s = await state();
        if (s.hand !== base.hand || s.mana !== base.mana || s.board !== base.board || s.sel) fail(vp, 'touch', `${n} taps on a playable card changed the game: ${JSON.stringify({ base, s })}`);
        if (!s.peek || !s.open) fail(vp, 'touch', `${n} taps: peek ${s.peek ? 'on' : 'off'}, hand ${s.open ? 'open' : 'folded'} (want Peek only)`);
      }
      await drag(c.x, c.y, -20); await page.waitForTimeout(600);
      { const s = await state(); if (s.hand !== base.hand || s.mana !== base.mana || s.board !== base.board) fail(vp, 'touch', `a short drag (dy -20) played the card: ${JSON.stringify({ base, s })}`); }
      if (!(await state()).open) { const h = await boxOf(page, '#hand .card[data-hand]'); await tap(h.x + h.w / 2, Math.min(h.y + h.h / 2, vp.height - 10)); await page.waitForTimeout(450); }
      c = await pickCard();
      await drag(c.x, c.y, -140, 14); await page.waitForTimeout(1600);
      { const s = await state(); if (s.mana === base.mana || (c.minion && s.board !== base.board + 1)) fail(vp, 'touch', `drag up (dy -140) did not play the card on the first try: ${JSON.stringify({ base, s })}`); }
      console.log(`  ${vp.width}x${vp.height} touch: docked tap opens, 2x/3x taps peek only, dy -20 cancels, dy -140 plays`);
    }
    await page.evaluate(() => { const b = document.querySelector('#clsModal [data-disc], #clsModal [data-pred]'); if (b) b.click(); }); await page.waitForTimeout(900); // let a drawn card finish flying in
    if (await page.evaluate(() => document.getElementById('hand').classList.contains('expanded'))) { await page.touchscreen.tap(Math.round(vp.width / 2), Math.round(vp.height * 0.45)); await page.waitForTimeout(400); }
    await handCheck('docked', 0.135);
    // land on one card, slide to its neighbour (Peek shows that one), pull up: the card on show is the card that is played
    { const at = await page.evaluate(() => { const T = window.__T; if (!T) return null; const g = T.g; g.active = 0; T.st.busy = false; T.st.mode = null; Object.assign(g.players[0], { mana: 10, maxMana: 10, board: [] }); g.players[0].hand = ['neu_hornet', 'neu_desert_wolf', 'neu_ghoul', 'neu_injustice', 'neu_loli_ruri', 'neu_chimera'].map((id) => ({ uid: g.uid++, id })); T.render(); T.S.setHandOpen(true); return true; });
      if (at) { await page.waitForTimeout(700); const pos = await page.evaluate(() => [...document.querySelectorAll('#hand .card[data-hand]')].map((e) => { const r = e.getBoundingClientRect(); return [r.left + 14, Math.min(r.top + r.height * 0.4, innerHeight - 10)]; })), [a, b] = [pos[1], pos[3]];
        await touch('touchStart', [a]); await page.waitForTimeout(260); for (let k = 1; k <= 6; k++) { await touch('touchMove', [[a[0] + ((b[0] - a[0]) * k) / 6, a[1]]]); await page.waitForTimeout(30); } await page.waitForTimeout(200); const shown = await page.evaluate(() => __T.S.peeked());
        for (let k = 1; k <= 8; k++) { await touch('touchMove', [[b[0] + ((vp.width / 2 - b[0]) * k) / 8, a[1] - ((a[1] - vp.height * 0.5) * k) / 8]]); await page.waitForTimeout(30); } await touch('touchEnd', []); await page.waitForTimeout(1500);
        const got = await page.evaluate(() => __T.g.players[0].board.map((m) => m.id)[0]); if (shown !== 3 || got !== 'neu_injustice') fail(vp, 'touch', `slid from card 1 to card 3 and pulled up: Peek showed ${shown}, played ${got}`); else console.log(`  ${vp.width}x${vp.height} touch: the card on show is the card that is played`);
        await page.waitForFunction(() => !__T.st.pendingFx, null, { timeout: 15000 }).catch(() => {}); await page.evaluate(() => __T.S.setHandOpen(false)); await page.waitForTimeout(400); } }
    // the Forge of other worlds with a finger: drag the card onto the deck, the hammer falls, the card in hand is its stronger self
    { await page.evaluate(() => { const T = window.__T, g = T.g; Object.assign(g.players[0], { mana: 7, maxMana: 7, hand: ['neu_ghoul', 'sl_kamish_wrath'].map((id) => ({ uid: g.uid++, id })) }); g.active = 0; T.st.busy = false; T.render(); T.S.setHandOpen(true); T.render(); }); await page.waitForTimeout(800);
      const [a, d] = await page.evaluate(() => { const r = document.querySelector('#hand .card[data-hand="1"]').getBoundingClientRect(), q = document.querySelector('#deck-0').getBoundingClientRect(); return [[r.left + r.width * 0.4, Math.min(r.top + r.height * 0.4, innerHeight - 10)], [q.left + q.width / 2, q.top + q.height / 2]]; });
      await touch('touchStart', [a]); for (let k = 1; k <= 14; k++) { await touch('touchMove', [[a[0] + ((d[0] - a[0]) * k) / 14, a[1] + ((d[1] - a[1]) * k) / 14 - Math.sin((k / 14) * Math.PI) * 70]]); await page.waitForTimeout(30); }
      const lit = await page.evaluate(() => { const r = document.querySelector('#deckForge i').getBoundingClientRect(); return document.querySelector('#deckForge').classList.contains('hot') && r.width > 20 && r.right <= innerWidth + 4; }); await touch('touchEnd', []);
      await page.waitForFunction(() => document.querySelector('.fg-hammer'), null, { timeout: 4000 }).catch(() => {}); const ham = await page.evaluate(() => !!document.querySelector('.fg-hammer img')); await page.waitForFunction(() => !__T.st.pendingFx && !document.querySelector('.fg-card'), null, { timeout: 15000 }).catch(() => {});
      const r = await page.evaluate(() => ({ hand: __T.g.players[0].hand.map((c) => c.id), mana: __T.g.players[0].mana })); if (!lit || !ham || r.mana !== 5 || r.hand[1] !== 'sl_kamish_wrath_forged') fail(vp, 'forge', `dragged a card onto the deck: ${JSON.stringify({ lit, ham, ...r })}`); else console.log(`  ${vp.width}x${vp.height} touch: a card dragged onto the deck is forged`);
      await page.evaluate(() => __T.S.setHandOpen(false)); await page.waitForTimeout(400); }
    // the two rows leave each other in peace: a Taunt shield in the lower row never hides the charm at the foot of the upper one
    { const r = await page.evaluate(async () => { const { g, render, st } = __T, still = () => new Promise((f) => setTimeout(f, 900)); if (st.pendingFx) return null; const keep = g.players.map((p) => p.board), mk = (s, x) => ({ uid: g.uid++, id: 'neu_golem', side: s, name: 'x', atk: 2, hp: 2, maxHp: 2, attacks: 0, sick: true, ...x }); g.players[1].board = [mk(1, { dodge: true })]; g.players[0].board = [mk(0, { taunt: true })]; render(); await still();
        const q = (s) => document.querySelector(s).getBoundingClientRect(), z = (o) => +getComputedStyle(document.getElementById('board-' + o)).zIndex, ch = q('#board-1 .m-icons'), body = q('#board-0 .m-body'), top = q('#board-1 .m-body'), plate = q('#hero-1 .hero-frame'), out = { above: z(1) > z(0), clear: ch.bottom <= body.top, under: top.top >= plate.bottom - 4, px: [plate.bottom, top.top, ch.bottom, body.top].map(Math.round) }; g.players.forEach((p, i) => { p.board = keep[i]; }); render(); await still(); return out; });
      if (r && !(r.above && r.clear && r.under)) fail(vp, 'board', `the rows cover each other: ${JSON.stringify(r)}`); else if (r) console.log(`  ${vp.width}x${vp.height} board: charms of the upper row stay clear of the shields below`); }
    // long-press a minion on the board: the inspect card is big (>= 40% of the screen even above its longest list) and fully on screen
    { const m = await boxOf(page, '#board-0 .minion, #board-1 .minion');
      if (m) { await page.evaluate(() => { for (const p of __T.g.players) for (const q of p.board) if (!q.isLocation) { q.ench = ['Blessing', 'Deadly Coating', 'Doppelganger', '*hand', 'Medusa', 'Gloria', 'Ghoul', 'Blessing'].map((n) => ({ n, a: 1, h: 1, kw: [], c: 1 })); q.frozen = true; } }); // the longest list there can be
        await touch('touchStart', [[m.x + m.w / 2, m.y + m.h / 2]]); await page.waitForTimeout(650); await touch('touchEnd', []); await page.waitForTimeout(250);
        const pb = await page.evaluate(() => { const b = document.getElementById('pvBig'), c = b && b.querySelector('.card'); if (!c || !b.classList.contains('on')) return null; const r = c.getBoundingClientRect(), q = b.getBoundingClientRect(); return { h: r.height, rows: b.querySelectorAll('.pv-ench .en').length, under: (() => { const e = b.querySelector('.pv-ench'), t = b.querySelector('.pb-tips'); if (!e) return false; const v = e.getBoundingClientRect(); return v.top >= r.bottom - 2 && (!t || t.getBoundingClientRect().left >= r.right - 2); })(), in: q.left >= 0 && q.top >= 0 && q.right <= innerWidth && q.bottom <= innerHeight }; });
        if (!pb || pb.h < vp.height * 0.4 || !pb.in || pb.rows !== 4 || !pb.under) fail(vp, 'touch', `long-press inspect of a minion: ${JSON.stringify(pb)}`);
        if (process.env.QA_SHOTS) await page.screenshot({ path: `${process.env.QA_SHOTS}/${vp.width}_inspect.png` });
        await page.evaluate(() => { for (const p of __T.g.players) for (const q of p.board) { q.ench = []; q.frozen = false; } }); await page.touchscreen.tap(Math.round(vp.width / 2), 8); await page.waitForTimeout(300); } }
    // damaged Heroes and minions keep a visible white Health number (it used to go red-on-red); needs the harness hook
    { const r = await page.evaluate(() => {
        const T = window.__T; if (!T) return 'skip';
        for (const P of T.g.players) { P.hp = Math.max(1, P.hp - 7); for (const m of P.board) if (!m.isLocation && m.maxHp > 1) m.hp = Math.max(1, m.hp - 1); }
        T.render();
        const bad = [], hp = [...document.querySelectorAll('#hero-0 .badge.hp, #hero-1 .badge.hp, #board-0 .minion .badge.hp, #board-1 .minion .badge.hp')];
        for (const e of hp) { const b = e.querySelector('b'), cs = getComputedStyle(b), r = b.getBoundingClientRect(), t = b.textContent.trim();
          if (!t || r.width < 4 || r.height < 6 || cs.visibility === 'hidden' || +cs.opacity < 0.95 || cs.color !== (e.classList.contains('damaged') ? 'rgb(255, 122, 94)' : e.classList.contains('buffed') ? 'rgb(93, 255, 98)' : 'rgb(255, 255, 255)')) bad.push(`${e.closest('[id],.minion').id || 'minion'} "${t}" ${cs.color} ${Math.round(r.height)}px`);
          const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (top && !e.contains(top) && !top.closest('#hudLayer')) bad.push(`${t} covered by ${top.className}`); }
        return { n: hp.length, damaged: document.querySelectorAll('.badge.hp.damaged').length, bad };
      });
      if (r !== 'skip') { if (r.n < 3 || r.bad.length) fail(vp, 'hp', `Health numbers after damage: ${JSON.stringify(r)}`); else console.log(`  ${vp.width}x${vp.height} hp: ${r.n} Health badges (${r.damaged} damaged) all show a readable number (red = damaged)`); }
      if (process.env.QA_SHOTS) await page.screenshot({ path: `${process.env.QA_SHOTS}/${vp.width}_damaged.png` }); }
    { const both = await page.evaluate(() => document.querySelectorAll('#hand .mem-badge').length); if (both) fail(vp, 'hand', 'Memory pill still floats over hand cards'); }
    // Rush by touch: a diagonal drag from the hand to the board plays it; once its animation is over it can hit a minion
    if (await page.evaluate(() => !!window.__T)) {
      await page.evaluate(() => { const T = window.__T, g = T.g, E = T.E; if (T.st.mull) return; const en = g.players[1], P = g.players[0]; const was = g.active; en.board = []; en.secrets = []; /* the bot may have put down a Taunt with Block 2 or a trap: the hit would land and take nothing */ g.active = 1; en.mana = 10; en.hand.unshift({ uid: 99902, id: 'sw_peco' }); E.playCard(g, 1, 0, null); g.events.length = 0; g.active = was; P.hand.unshift({ uid: 99901, id: 'rz_felt' }); P.mana = Math.max(P.mana, 2); P.maxMana = Math.max(P.maxMana, 2); T.render(); });
      await page.waitForTimeout(400);
      if (!(await page.evaluate(() => document.getElementById('hand').classList.contains('expanded')))) { const h = await boxOf(page, '#hand .card[data-hand]'); await tap(h.x + h.w / 2, Math.min(h.y + h.h / 2, vp.height - 10)); await page.waitForTimeout(450); }
      const felt = await page.evaluate(() => { const e = [...document.querySelectorAll('#hand .card[data-hand]')].find((x) => /Pocketwatch/.test(x.textContent)); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, Math.min(r.top + r.height * 0.55, innerHeight - 14)]; });
      const bd = await boxOf(page, '#board-0');
      const dragTo = async (a, b) => { await touch('touchStart', [a]); for (let i = 1; i <= 14; i++) { await touch('touchMove', [[a[0] + (b[0] - a[0]) * i / 14, a[1] + (b[1] - a[1]) * i / 14]]); await page.waitForTimeout(16); } await touch('touchEnd', []); };
      if (felt) await dragTo(felt, [bd.x + bd.w * 0.6, bd.y + bd.h / 2]);
      await page.waitForFunction(() => window.__T.st.pendingFx === 0, null, { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(300);
      const rush = await page.evaluate(() => { const e = document.querySelector('#board-0 .minion.rush-ready'); if (!e) return null; const T = window.__T, m = T.E.findMinion(T.g, +e.dataset.uid).m, ts = T.E.minionTargets(T.g, m).filter((x) => x.kind === 'minion'), tg = ts.find((x) => T.E.findMinion(T.g, x.uid).m.id === 'sw_peco') || ts[0]; /* the 2/1 put there above, whatever else is on the board */ const te = tg && document.querySelector(`#board-1 .minion[data-uid="${tg.uid}"]`); if (!te) return null; const r = e.getBoundingClientRect(), t = te.getBoundingClientRect(); return { a: [r.left + r.width / 2, r.top + r.height / 2], t: [t.left + t.width / 2, t.top + t.height / 2], uid: tg.uid, hp: T.E.findMinion(T.g, tg.uid).m.hp }; });
      if (!rush) fail(vp, 'rush', 'Felt (Rush) dragged diagonally to the board was not played / not ready to attack: ' + JSON.stringify({ felt, st: await page.evaluate(() => ({ act: window.__T.g.active, fx: window.__T.st.pendingFx, busy: window.__T.st.busy, mana: window.__T.g.players[0].mana, hand: window.__T.g.players[0].hand.map((c) => c.id), b0: window.__T.g.players[0].board.map((m) => m.id + (m.sick ? 's' : '')), b1: window.__T.g.players[1].board.length, cls: [...document.querySelectorAll('#board-0 .minion')].map((e) => e.className) })) }));
      else {
        await dragTo(rush.a, rush.t); await page.waitForFunction(() => window.__T.st.pendingFx === 0, null, { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(300);
        const hp = await page.evaluate((u) => { const f = window.__T.E.findMinion(window.__T.g, u); return f ? f.m.hp : 0; }, rush.uid);
        if (hp >= rush.hp) fail(vp, 'rush', `Rush attack by touch did not hit the 2/1 minion (Health ${rush.hp} -> ${hp})`);
        else console.log(`  ${vp.width}x${vp.height} rush: diagonal drag plays Felt, Rush attack by touch works`);
      }
    }
    // Peek on a Returner card: Thai keyword notes (Memory / Contract) beside the giant card, inside the screen
    if (await page.evaluate(() => !!window.__T)) {
      await page.evaluate(() => { const T = window.__T; T.g.players[0].hand.unshift({ uid: 99903, id: 'rz_echidna' }); T.render(); });
      await page.waitForTimeout(300);
      if (!(await page.evaluate(() => document.getElementById('hand').classList.contains('expanded')))) { const h = await boxOf(page, '#hand .card[data-hand]'); await tap(h.x + h.w / 2, Math.min(h.y + h.h / 2, vp.height - 10)); await page.waitForTimeout(450); }
      const ec = await page.evaluate(() => { const e = [...document.querySelectorAll('#hand .card[data-hand]')].find((x) => /Archivist/.test(x.textContent)); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, Math.min(r.top + r.height * 0.6, innerHeight - 14)]; });
      if (ec) { await tap(ec[0], ec[1]); await page.waitForTimeout(400); }
      const pt = await page.evaluate(() => { const t = document.querySelector('#handPeek.on .peek-tips'); if (!t) return null; const r = t.getBoundingClientRect(), hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
        return { struck: t.querySelectorAll('.kw-struck').length, text: t.textContent, in: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, mana: hit(r, document.getElementById('hudMana').getBoundingClientRect()), rail: hit(r, document.getElementById('hudRail').getBoundingClientRect()), card: hit(r, document.querySelector('#handPeek .pk-card').getBoundingClientRect()) }; });
      if (!pt) fail(vp, 'peek', 'Peek on the Archivist shows no keyword notes');
      else { if (!/ความทรงจำ/.test(pt.text) || !/สัญญา/.test(pt.text)) fail(vp, 'peek', `Peek notes miss Memory / Contract in Thai: "${pt.text.slice(0, 120)}"`); if (pt.struck) fail(vp, 'peek', `${pt.struck} keyword notes are shown as struck out on a card in hand`); if (!pt.in || pt.mana || pt.rail || pt.card) fail(vp, 'peek', `Peek notes placement: ${JSON.stringify({ ...pt, text: undefined })}`); }
      if (process.env.QA_SHOTS) await page.screenshot({ path: `${process.env.QA_SHOTS}/${vp.width}_peek-tips.png` });
      await page.touchscreen.tap(Math.round(vp.width / 2), Math.round(vp.height * 0.3)); await page.waitForTimeout(400);
      if (await page.evaluate(() => document.getElementById('handPeek').classList.contains('on'))) fail(vp, 'peek', 'one tap on the board does not close the Peek');
    }
    // Element chart from the ⚙ menu: a centred popover, fully visible
    { await page.click('#hudMenuBtn'); await page.waitForTimeout(200); await page.click('.hud-row[data-for="elemWrap"] .hud-lbl'); await page.waitForTimeout(300);
      const ep = await page.evaluate(() => { const b = document.querySelector('#elemPop.on .ep-box'); if (!b) return null; const r = b.getBoundingClientRect(); return { rows: b.querySelectorAll('.ec-row').length, in: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, h: r.height }; });
      if (!ep || ep.rows < 3 || !ep.in) fail(vp, 'elements', `element chart popover: ${JSON.stringify(ep)}`);
      if (process.env.QA_SHOTS) await page.screenshot({ path: `${process.env.QA_SHOTS}/${vp.width}_elements.png` });
      await page.touchscreen.tap(20, Math.round(vp.height / 2)); await page.waitForTimeout(250);
      if (await page.evaluate(() => !!document.querySelector('#elemPop.on'))) fail(vp, 'elements', 'element chart popover does not close on tap'); }
  }
  await page.evaluate(() => document.querySelector('#hand .card').click()); await page.waitForTimeout(700);
  if (process.env.QA_SHOTS) await page.screenshot({ path: `${process.env.QA_SHOTS}/${vp.width}_hand-open.png` });
  await handCheck('open', 0.237);
  // mana: one X/Y crystal while docked, the vertical tray while expanded
  { const st = await page.evaluate(() => { const m = document.getElementById('hudMana'), tr = m && m.querySelector('.hm-tray'); return m && { open: m.classList.contains('open'), trayOp: +getComputedStyle(tr).opacity, gems: m.querySelectorAll('.hm-gem').length, trayH: tr.getBoundingClientRect().height }; });
    if (!st || !st.open || st.trayOp < 0.9 || st.gems !== 10) fail(vp, 'match', `expanded hand: vertical mana tray not shown (${JSON.stringify(st)})`); }
  { const ov = await page.evaluate(() => { const et = document.getElementById('endTurn'); if (getComputedStyle(et).visibility === 'hidden') return false; const a = document.querySelector('#hudMana .hm-tray').getBoundingClientRect(), b = et.getBoundingClientRect(); return Math.min(a.right, b.right) - Math.max(a.left, b.left) > b.width * 0.45 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1; }); /* 16:9: the tray may lie over its right part, as in Hearthstone */ if (ov) fail(vp, 'match', 'mana tray overlaps END TURN'); }
  // C: touch-hold peek, slide to another card, release keeps the hand open
  { const cs = await page.evaluate(() => [...document.querySelectorAll('#hand .card[data-hand]')].map((c) => { const r = c.getBoundingClientRect(); return { x: r.left + r.width / 2, y: Math.min(r.top + r.height * 0.62, innerHeight - 14), p: c.classList.contains('playable') }; }));
    const pick = cs.find((c) => c.p) || cs[0];
    await page.mouse.move(pick.x, pick.y); await page.mouse.down(); await page.waitForTimeout(450);
    const pk = await page.evaluate(() => { const e = document.getElementById('handPeek'), r = (e.querySelector('.pk-card') || e).getBoundingClientRect(); return { on: e.classList.contains('on'), h: r.height, top: r.top, bottom: r.bottom, name: (e.querySelector('.c-name-txt, .c-name') || {}).textContent, cost: +e.dataset.cost, playable: e.dataset.playable === '1', spend: document.querySelectorAll('#hudMana .hm-gem.spend').length }; });
    if (!pk.on || pk.h < vp.height * 0.7 - 1 || pk.h > vp.height * 0.78 + 1 || pk.top < 0 || pk.bottom > vp.height) fail(vp, 'match', `touch-hold peek ${pk.on ? Math.round(pk.h) + 'px tall' : 'not shown'} (want 70-78% of ${vp.height})`);
    if (pk.playable && pk.spend !== pk.cost) fail(vp, 'match', `peek of a ${pk.cost}-cost card lights ${pk.spend} crystals`);
    if (process.env.QA_SHOTS) await page.screenshot({ path: `${process.env.QA_SHOTS}/${vp.width}_peek.png` });
    const other = cs.find((c) => Math.abs(c.x - pick.x) > 40);
    if (other) { await page.mouse.move(other.x, pick.y, { steps: 6 }); await page.waitForTimeout(150); const n2 = await page.evaluate(() => (document.querySelector('#handPeek .c-name-txt, #handPeek .c-name') || {}).textContent); if (n2 === pk.name) fail(vp, 'match', 'sliding to another card keeps the same peek'); }
    await page.mouse.up(); await page.waitForTimeout(250);
    const after = await page.evaluate(() => ({ on: document.getElementById('handPeek').classList.contains('on'), open: document.getElementById('hand').classList.contains('expanded') }));
    if (!after.on || !after.open) fail(vp, 'match', `after the peek: peek ${after.on ? 'shown' : 'hidden'}, hand ${after.open ? 'open' : 'folded'} (want: peek stays, hand open)`); }
  // a peek with a token card and notes beside it: nothing of it is cut off, by the window or by its own box (Bellion's Grave Cellist was, on the left and below)
  { const cut = await page.evaluate(async () => { const T = window.__T, P = T.g.players[0], was = P.hand, out = [], wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
      P.hand = ['neu_golem', 'sl_bellion', 'mg_jupitel', 'sl_bellion'].map((id, i) => ({ uid: 9900 + i, id })); T.render(); await wait(500);
      for (const i of [1, 3]) { const r = document.querySelector(`#hand .card[data-hand="${i}"]`).getBoundingClientRect(); T.S.peekOff(); for (const f of [0.5, 0.3, 0.15, 0.75]) if (T.S.peeked() !== i) { T.S.peekOff(); T.S.peekAt(r.left + r.width * f, Math.min(innerHeight - 8, r.top + 30)); } await wait(220);
        const e = document.getElementById('handPeek'), aside = e.querySelector('.pk-aside'); if (T.S.peeked() !== i || !aside || !aside.querySelector('.pb-side')) { out.push(`card ${i}: no token card beside the peek`); continue; }
        if (getComputedStyle(aside).overflow !== 'visible') out.push('the box beside the card cuts what stands out of it');
        for (const x of e.querySelectorAll('.pv-ghost-tag,.c-cost,.badge,.peek-tips>div')) { const q = x.getBoundingClientRect(); if (q.left < -1 || q.top < -1 || q.right > innerWidth + 1 || q.bottom > innerHeight + 1) out.push(`card ${i}: ${x.className || 'note'} at ${[q.left, q.top, q.right, q.bottom].map(Math.round)}`); } }
      T.S.peekOff(); P.hand = was; T.render(); await wait(300); return out; });
    if (cut.length) fail(vp, 'match', `peek cut off: ${cut.slice(0, 4).join('; ')}`); }
  // drag UP from the expanded hand = play the card onto the board
  { const before = await page.evaluate(() => document.querySelectorAll('#hand .card[data-hand]').length);
    const c = await page.evaluate(() => { const e = [...document.querySelectorAll('#hand .card.playable')].find((x) => /is-minion/.test(x.className)) || document.querySelector('#hand .card.playable'); if (!e) return null; const r = e.getBoundingClientRect(); for (let fx = 0.15; fx < 0.95; fx += 0.1) { const x = r.left + r.width * fx, y = Math.min(r.top + r.height * 0.6, innerHeight - 14), t = document.elementFromPoint(x, y); if (t && t.closest('.card') === e) return { x, y, uid: e.dataset.uid }; } return { x: r.left + r.width / 2, y: Math.min(r.top + r.height * 0.6, innerHeight - 14), uid: e.dataset.uid }; }); // a spot of the card no neighbour covers
    if (c) {
      const brd = await boxOf(page, '#board-0');
      await page.mouse.move(c.x, c.y); await page.mouse.down(); await page.mouse.move(c.x, c.y - 70, { steps: 6 }); await page.mouse.move(brd.x + brd.w / 2, brd.y + brd.h / 2, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(1800);
      const n = await page.evaluate(() => document.querySelectorAll('#hand .card[data-hand]').length);
      const left = await page.evaluate((u) => !document.querySelector(`#hand .card[data-uid="${u}"]`), c.uid); // this very card (its Arrival may draw another one)
      if (!left) fail(vp, 'match', `drag-up from the expanded hand did not play the card (${before} -> ${n} cards) ` + JSON.stringify(await page.evaluate(() => window.__T && { fx: window.__T.st.pendingFx, act: window.__T.g.active, busy: window.__T.st.busy, mode: window.__T.st.mode && window.__T.st.mode.type })));
      await page.evaluate(() => { const b = document.querySelector('#clsModal button, #clsModal [data-disc]'); if (b) b.click(); }); await page.waitForTimeout(400);
    } }
  await page.mouse.click(Math.round(vp.width / 2), Math.round(vp.height * 0.45)); await page.waitForTimeout(500);
  // enemy turn: every enemy play is revealed big on the LEFT
  { let rv = null;
    for (let t = 0; t < 3 && !rv; t++) {
      await page.evaluate(() => document.getElementById('endTurn').click());
      for (let i = 0; i < 80 && !rv; i++) { await page.waitForTimeout(120); rv = await page.evaluate(() => { const r = document.querySelector('#reveal.show .card'); if (!r) return null; const b = r.getBoundingClientRect(); return b.height > 20 ? { x: b.left, w: b.width, h: b.height } : null; }); }
      if (rv) { await page.waitForTimeout(350); const r2 = await page.evaluate(() => { const r = document.querySelector('#reveal.show .card'); if (!r) return null; const b = r.getBoundingClientRect(); return { x: b.left, w: b.width, h: b.height }; }); if (r2 && r2.h > rv.h) rv = r2; }
      if (rv && process.env.QA_SHOTS) await page.screenshot({ path: `${process.env.QA_SHOTS}/${vp.width}_reveal.png` });
      { const ti = await page.evaluate(() => { const e = document.getElementById('turnInfo'); return { h: e.getBoundingClientRect().height, b: e.getBoundingClientRect().bottom, t: e.textContent }; }); if (ti.h > 32 || ti.b > vp.height) fail(vp, 'match', `turn label on the enemy turn: ${Math.round(ti.h)}px tall "${ti.t}"`); }
      for (let i = 0; i < 100; i++) { await page.waitForTimeout(200); if (await page.evaluate(() => !document.getElementById('endTurn').disabled || document.querySelector('#clsModal .overlay'))) break; }
      await page.evaluate(() => { const b = document.querySelector('#clsModal [data-disc], #clsModal [data-pred]'); if (b) b.click(); });
    }
    await page.waitForTimeout(400);
    if (!rv) fail(vp, 'match', 'no enemy card reveal seen in 3 enemy turns');
    else { if (rv.h < vp.height * 0.58) fail(vp, 'match', `enemy reveal is ${Math.round(rv.h)}px tall (< 58% of the screen)`); if (rv.x + rv.w / 2 > vp.width / 2) fail(vp, 'match', 'enemy reveal is not on the left'); } }
  // History tiles on the left rail: tap opens the full card, tapping elsewhere closes it
  { const t = await boxOf(page, '#hudRail .h-tile:has(.h-card)'); // tiles of hero attacks have no card to show
    if (!t) fail(vp, 'match', 'no History tiles on the left rail');
    else {
      if (t.x > 60) fail(vp, 'match', 'History rail is not on the left edge');
      await page.touchscreen.tap(t.x + t.w / 2, t.y + t.h / 2); await page.waitForTimeout(300);
      const pop = await page.evaluate(() => { const c = document.querySelector('#hudRail .h-tile.open .h-pop .card'); if (!c) return null; const r = c.getBoundingClientRect(), p = c.closest('.h-pop').getBoundingClientRect(); return { op: +getComputedStyle(c.closest('.h-pop')).opacity, h: r.height, pair: !!c.closest('.h-pair'), in: p.left >= 0 && p.top >= 0 && p.right <= innerWidth && p.bottom <= innerHeight }; });
      if (!pop || pop.op < 0.9 || pop.h < vp.height * (pop.pair ? 0.33 : 0.5) || !pop.in) fail(vp, 'match', `History tile tap: card preview ${JSON.stringify(pop)}`);
      const ovf = await page.evaluate(() => [...document.querySelectorAll('#hudRail .h-tile.open .h-pop, #hudRail .h-tile.open .h-info, #hudRail .h-tile.open .h-pop-row, #hudRail .h-tile.open .h-pop-title')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.className));
      if (ovf.length) fail(vp, 'match', `History tooltip text overflows: ${ovf.join(', ')}`);
      const pw = await page.evaluate(() => document.querySelector('#hudRail .h-tile.open .h-pop').getBoundingClientRect().width); if (pw > 260.5) fail(vp, 'match', `History tooltip is ${Math.round(pw)}px wide (> 260)`);
      if (process.env.QA_SHOTS) await page.screenshot({ path: `${process.env.QA_SHOTS}/${vp.width}_history.png` });
      await page.touchscreen.tap(Math.round(vp.width / 2), Math.round(vp.height * 0.45)); await page.waitForTimeout(250);
      if (await page.evaluate(() => !!document.querySelector('.h-tile.open'))) fail(vp, 'match', 'History card stays open after tapping the board');
    } }
  // card draw on #drawLayer: a face-up card big enough to read, inside the screen; then shuffle / burn / fatigue / shield break / freeze / coin / weapon break run cleanly
  if (await page.evaluate(() => !!(window.__T && window.__T.afterAction))) {
    await page.evaluate(() => { const T = window.__T; if (T.g.over) return; T.g.events.length = 0; T.E.draw(T.g, 0); T.afterAction(); });
    let best = null;
    for (let i = 0; i < 30; i++) { await page.waitForTimeout(60); const r = await page.evaluate(() => { const c = document.querySelector('#drawLayer .dl-card .dl-front .card'); if (!c) return null; const q = c.getBoundingClientRect(); return { x: q.left, y: q.top, r: q.right, b: q.bottom, h: q.height }; }); if (r && (!best || r.h > best.h)) best = r; if (best && best.h > 100 && i > 12) break; }
    if (!best) fail(vp, 'draw', 'no drawn card shown on #drawLayer');
    else { const min = vp.height <= 520 ? vp.height * 0.45 : 200; if (best.h < min || best.x < 0 || best.y < 0 || best.r > vp.width || best.b > vp.height) fail(vp, 'draw', `drawn card ${Math.round(best.h)}px tall at ${Math.round(best.x)},${Math.round(best.y)} (want >= ${Math.round(min)}px, inside the screen)`); else console.log(`  ${vp.width}x${vp.height} draw: card shown ${Math.round(best.h)}px tall, inside the screen`); }
    await page.waitForFunction(() => window.__T.st.pendingFx === 0, null, { timeout: 10000 }).catch(() => fail(vp, 'draw', 'draw animation never finished'));
    const errBefore = failures.length;
    await page.evaluate(() => { const T = window.__T, g = T.g, E = T.E, P = g.players[0]; if (g.over) return;
      const m = g.players[1].board[0] || P.board[0];
      g.events.push({ type: 'shuffle', side: 0, id: 'rz_tok_insignia', count: 1 }, { type: 'shuffle', side: 1, count: 2 }, { type: 'coin', side: 0, kind: 'zeny', n: 1 }, { type: 'weaponbreak', side: 0 }, { type: 'predict', side: 0, n: 2 }, { type: 'memory', side: 0, delta: 1, value: 1 });
      if (m) g.events.push({ type: 'pop', uid: m.uid }, { type: 'freeze', ref: { kind: 'minion', uid: m.uid, side: m.side } }, { type: 'silence', ref: { kind: 'minion', uid: m.uid, side: m.side } });
      while (P.hand.length < 10) P.hand.push({ uid: 70000 + P.hand.length, id: 'sw_peco' });
      E.draw(g, 0); E.draw(g, 1); T.afterAction(); });
    await page.waitForFunction(() => window.__T.st.pendingFx === 0, null, { timeout: 15000 }).catch(() => fail(vp, 'fx', 'shuffle / burn / shield-break chain never finished'));
    await page.evaluate(() => { const T = window.__T, P = T.g.players[0]; P.hand.length = Math.min(P.hand.length, 6); T.render(); });
    if (failures.length === errBefore) console.log(`  ${vp.width}x${vp.height} fx: shuffle, burn, enemy draw, shield break, freeze, silence, coin, weapon break, predict, memory ran cleanly`);
  }
  await uxChecks(page, vp);
  // windows over the board are laid out for the phone, not shrunk with the board: letters >= 12 px, things to press >= 44 px, all of it on screen
  for (const [name, sel, open, close] of [
    ['Weapon Forge', '#rfBox', () => { const T = window.__T, g = T.g; const id = Object.keys(g.cards).find((i) => g.cards[i].weaponLv), inst = { uid: g.uid++, id, refine: 6, bonusAtk: 6, bonusDur: 0 }; g.players[0].hand.push(inst); T.st.forge = { inst, enriched: false, busy: false, fx: '' }; T.render(); }, () => { const T = window.__T; T.g.players[0].hand.pop(); T.st.forge = null; T.render(); }],
    ['job choice', '.branch-panel', () => { const T = window.__T, g = T.g, q = Object.values(g.quests).find((x) => (x.branches || []).length > 1); g.pending = { type: 'branch', side: 0, quest: q.id, choices: q.branches }; T.render(); }, () => { const T = window.__T; T.g.pending = null; T.render(); }],
    ['graveyard', '.grave-panel', () => { const T = window.__T; window.__gy = T.g.players[0].graveyard; T.g.players[0].graveyard = ['neu_medusa', 'neu_hornet', 'neu_chimera', 'neu_ghoul', 'neu_violy']; T.st.grave = 'you'; T.render(); }, () => { const T = window.__T; T.g.players[0].graveyard = window.__gy; T.st.grave = null; T.render(); }]
  ]) {
    await page.evaluate(open); await page.waitForTimeout(350);
    const bad = await page.evaluate((s) => { const e = document.querySelector(s); if (!e) return ['not open']; const out = [], R = e.getBoundingClientRect(); if (R.left < -1 || R.top < -1 || R.right > innerWidth + 1 || R.bottom > innerHeight + 1) out.push(`off screen ${Math.round(R.width)}x${Math.round(R.height)}`);
      for (const x of e.querySelectorAll('*')) { if (x.closest('.card,svg')) continue; const r = x.getBoundingClientRect(); if (!r.width || !x.offsetHeight) continue; const k = r.width / x.offsetWidth; if ([...x.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && getComputedStyle(x).opacity !== '0' && parseFloat(getComputedStyle(x).fontSize) * (e.currentCSSZoom || 1) < 11.9 && k) out.push(`text ${getComputedStyle(x).fontSize} "${x.textContent.trim().slice(0, 14)}"`); if (x.matches('button,[data-branch]') && Math.min(r.width, r.height) < 43.5) out.push(`button ${Math.round(r.width)}x${Math.round(r.height)} "${x.textContent.trim().slice(0, 14)}"`); }
      return out; }, sel);
    if (bad.length) fail(vp, 'window', `${name}: ${bad.slice(0, 4).join('; ')}`); if (process.env.QA_SHOTS) await page.screenshot({ path: `${process.env.QA_SHOTS}/${vp.width}_${sel.slice(1)}.png` });
    await page.evaluate(close); await page.waitForTimeout(120);
  }
  // ⚙ top-right, no Combat Log button on the board, the text log lives in the ⚙ menu
  { const g = await boxOf(page, '#hudMenuBtn'); if (!g || g.x < vp.width / 2 || g.y > 60) fail(vp, 'match', '⚙ menu button is not top-right');
    if (await page.evaluate(() => { const b = document.getElementById('logToggle'); return !!b && b.getBoundingClientRect().width > 0; })) fail(vp, 'match', 'Combat Log button is still shown on the board'); }
  await page.click('#hudMenuBtn'); await check('match-menu', { skipIn: ['#stage'], okCover: ['#hudMenu'] });
  await page.click('.hud-row[data-for="__log"]'); await page.waitForTimeout(250);
  if (!(await page.evaluate(() => { const l = document.getElementById('hudLog'); return l && l.getBoundingClientRect().height > 60; }))) fail(vp, 'match', 'combat log sheet does not open from the ⚙ menu');
  await ctx.close();
}
// ---- desktop 1280x720: battlefield layout untouched, Choose Your Deck = 3x3 horizontal banner book ----
if (process.env.QA_DESKTOP !== '0') {
  const vp = { width: 1280, height: 720 };
  const ctx = await b.newContext({ viewport: vp }); const page = await ctx.newPage(); await returning(page);
  page.on('pageerror', (e) => fail(vp, 'page', 'JS error: ' + e.message));
  await page.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
  await page.goto(URL); await page.waitForTimeout(700); await page.click('#bDuel'); await page.waitForTimeout(600);
  if (process.env.QA_SHOTS) await page.screenshot({ path: `${process.env.QA_SHOTS}/1280_choose-deck.png` });
  const book = await page.evaluate(() => {
    const ds = [...document.querySelectorAll('.hp-grid > .hp-deck')].map((e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
    const vis = (s) => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; };
    return { ds, cols: new Set(ds.map((d) => Math.round(d.x))).size, rows: new Set(ds.map((d) => Math.round(d.y))).size, play: vis('#hpPlay'), back: vis('#hpBack'), coll: vis('#hpCollection'), modes: vis('.hp-modes'), hero: vis('.hp-arch') };
  });
  if (book.ds.length !== 9 || book.cols !== 3 || book.rows !== 3) fail(vp, 'choose-deck', `deck grid is ${book.ds.length} slots in ${book.cols}x${book.rows}`);
  if (book.ds.some((d) => d.w / d.h < 1.7)) fail(vp, 'choose-deck', 'deck slots are not horizontal banners');
  for (let i = 0; i < book.ds.length; i++) for (let j = i + 1; j < book.ds.length; j++) if (intersects(book.ds[i], book.ds[j])) fail(vp, 'choose-deck', `deck slots ${i} and ${j} overlap`);
  for (const k of ['play', 'back', 'coll', 'modes', 'hero']) if (!book[k]) fail(vp, 'choose-deck', `${k} is not fully on screen`);
  // Starter Originals: Swordsman + Returner ready on a fresh save; 1 click from an empty slot; Load Starter Original in My Collection
  { const st = await page.evaluate(() => [...document.querySelectorAll('.hp-deck[data-deck]')].map((d) => ({ t: d.querySelector('.hp-dname').textContent, n: d.querySelector('.hp-count').textContent, s: !!d.querySelector('.hp-starter') })));
    for (const nm of ['Starter Swordsman', 'Starter Clockwright']) { const x = st.find((d) => d.t === nm); if (!x || x.n !== '30/30' || !x.s) fail(vp, 'starter', `${nm} is not a ready 30/30 Starter deck (${JSON.stringify(x)})`); }
    await page.click('[data-newslot]'); await page.click('.cs-arch[data-id="ninja"]'); await page.click('#csStarter'); await page.waitForTimeout(600);
    const sel = await page.evaluate(() => { const d = document.querySelector('.hp-deck.sel'); return d && { t: d.querySelector('.hp-dname').textContent, n: d.querySelector('.hp-count').textContent, s: !!d.querySelector('.hp-starter'), play: !document.getElementById('hpPlay').disabled }; });
    if (!sel || sel.t !== 'Starter Ninja' || sel.n !== '30/30' || !sel.s || !sel.play) fail(vp, 'starter', `1-click Starter Ninja from an empty slot: ${JSON.stringify(sel)}`);
    await page.click('#hpCollection'); await page.waitForTimeout(700); await page.click('#hbNew'); await page.click('.cs-arch[data-id="magician"]'); await page.click('#csStarter'); await page.waitForTimeout(700);
    const ed = await page.evaluate(() => ({ count: (document.querySelector('.hb-count span') || {}).textContent, name: (document.getElementById('hbName') || {}).value, loadDisabled: document.getElementById('hbStarter').disabled }));
    if (ed.count !== '30/30' || ed.name !== 'Starter Magician' || !ed.loadDisabled) fail(vp, 'starter', `1-click Starter Magician in My Collection: ${JSON.stringify(ed)}`);
    await page.click('.hb-li'); await page.waitForTimeout(200); await page.click('#hbStarter'); await page.waitForTimeout(200);
    const ask = await page.evaluate(() => document.getElementById('hbStarter').textContent); if (!/Replace/.test(ask)) fail(vp, 'starter', `Load Starter Original did not ask before replacing cards ("${ask}")`);
    await page.click('#hbStarter'); await page.waitForTimeout(300);
    const back = await page.evaluate(() => (document.querySelector('.hb-count span') || {}).textContent); if (back !== '30/30') fail(vp, 'starter', `Load Starter Original left the deck at ${back}`);
    if (process.env.QA_SHOTS) await page.screenshot({ path: `${process.env.QA_SHOTS}/1280_starter-collection.png` });
    await page.click('#hbDone'); await page.waitForTimeout(300);
    if (!(await page.evaluate(() => [...document.querySelectorAll('.hb-deckrow')].some((r) => /Starter Magician/.test(r.textContent) && r.querySelector('.hb-starter'))))) fail(vp, 'starter', 'My Decks list has no Starter badge on Starter Magician');
    await page.click('#hbBack'); await page.waitForTimeout(500); await page.click('#bDuel'); await page.waitForTimeout(500); }
  await page.evaluate(() => [...document.querySelectorAll('.hp-deck[data-deck]')].find((d) => /Starter Swordsman/.test(d.textContent))?.click()); await page.waitForTimeout(300);
  await page.evaluate(() => document.getElementById('hpPlay').click()); await mullReady(page);
  await page.evaluate(() => document.getElementById('mullOk') && document.getElementById('mullOk').click()); await page.waitForTimeout(2200);
  await page.mouse.move(3, 400); await page.waitForFunction(() => { const y = [...document.querySelectorAll('#hand .card')].map((c) => Math.round(c.getBoundingClientRect().top)).join(); const same = window.__handY === y; window.__handY = y; return same && y; }, null, { timeout: 9000, polling: 400 }).catch(() => {}); // the hand at rest: a card still flying in passes over the hero
  const d = await page.evaluate(() => { const h = document.getElementById('hand'), m = document.getElementById('mana-0'), hl = document.getElementById('hudLayer');
    const cs = [...h.querySelectorAll('.card')].map((c) => c.getBoundingClientRect()); const cx = cs.length ? (Math.min(...cs.map((r) => r.left)) + Math.max(...cs.map((r) => r.right))) / 2 : 0;
    const hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
    const over = ['#hero-0', '#power-0', '#mana-0', '#mem-0.on', '#endTurn', '#deck-0', '#grave-0'].filter((s) => { const e = document.querySelector(s); return e && e.getBoundingClientRect().width && cs.some((r) => hit(r, e.getBoundingClientRect())); });
    const minW = cs.length ? Math.min(...cs.map((r) => r.width)) : 0, low = cs.length ? Math.max(...cs.map((r) => r.bottom)) : 0;
    return { compact: document.getElementById('clsRoot').classList.contains('compact'), hud: getComputedStyle(hl).display, inline: h.style.transform, desk: h.classList.contains('desk'), cx, over, minW, low, gems: m.querySelectorAll('.gem').length, manaVis: m.getBoundingClientRect().width > 0 && getComputedStyle(m).display !== 'none', hex: getComputedStyle(m.querySelector('.mana-hex')).display }; });
  if (d.compact || d.hud !== 'none') fail(vp, 'match', 'desktop switched to the phone HUD');
  if (d.inline) fail(vp, 'match', `desktop hand has a phone transform (${d.inline})`);
  // desktop hand sits at the bottom centre, under your Hero, as on the PC board of the reference game
  if (!d.desk || Math.abs(d.cx - vp.width / 2) > 24) fail(vp, 'match', `desktop hand is not centred (${Math.round(d.cx)} of ${vp.width})`);
  if (d.over.length) fail(vp, 'match', `desktop hand covers ${d.over.join(', ')}`);
  if (d.minW < 80) fail(vp, 'match', `desktop hand cards are ${Math.round(d.minW)}px wide (< 80)`);
  if (d.low > vp.height + 32) fail(vp, 'match', 'desktop hand runs too far off the bottom of the screen'); // a resting card shows its picture, name and numbers
  if (!d.manaVis || d.gems !== 10 || d.hex !== 'none') fail(vp, 'match', `desktop mana bar changed (${d.gems} crystals, hex ${d.hex})`);
  if (process.env.QA_SHOTS) await page.screenshot({ path: `${process.env.QA_SHOTS}/1280_match.png` });
  // card draw on #drawLayer: a face-up card big enough to read, inside the screen; then shuffle / burn / fatigue / shield break / freeze / coin / weapon break run cleanly
  if (await page.evaluate(() => !!(window.__T && window.__T.afterAction))) {
    await page.evaluate(() => { const T = window.__T; if (T.g.over) return; T.g.events.length = 0; T.E.draw(T.g, 0); T.afterAction(); });
    let best = null;
    for (let i = 0; i < 30; i++) { await page.waitForTimeout(60); const r = await page.evaluate(() => { const c = document.querySelector('#drawLayer .dl-card .dl-front .card'); if (!c) return null; const q = c.getBoundingClientRect(); return { x: q.left, y: q.top, r: q.right, b: q.bottom, h: q.height }; }); if (r && (!best || r.h > best.h)) best = r; if (best && best.h > 100 && i > 12) break; }
    if (!best) fail(vp, 'draw', 'no drawn card shown on #drawLayer');
    else { const min = vp.height <= 520 ? vp.height * 0.45 : 200; if (best.h < min || best.x < 0 || best.y < 0 || best.r > vp.width || best.b > vp.height) fail(vp, 'draw', `drawn card ${Math.round(best.h)}px tall at ${Math.round(best.x)},${Math.round(best.y)} (want >= ${Math.round(min)}px, inside the screen)`); else console.log(`  ${vp.width}x${vp.height} draw: card shown ${Math.round(best.h)}px tall, inside the screen`); }
    await page.waitForFunction(() => window.__T.st.pendingFx === 0, null, { timeout: 10000 }).catch(() => fail(vp, 'draw', 'draw animation never finished'));
    const errBefore = failures.length;
    await page.evaluate(() => { const T = window.__T, g = T.g, E = T.E, P = g.players[0]; if (g.over) return;
      const m = g.players[1].board[0] || P.board[0];
      g.events.push({ type: 'shuffle', side: 0, id: 'rz_tok_insignia', count: 1 }, { type: 'shuffle', side: 1, count: 2 }, { type: 'coin', side: 0, kind: 'zeny', n: 1 }, { type: 'weaponbreak', side: 0 }, { type: 'predict', side: 0, n: 2 }, { type: 'memory', side: 0, delta: 1, value: 1 });
      if (m) g.events.push({ type: 'pop', uid: m.uid }, { type: 'freeze', ref: { kind: 'minion', uid: m.uid, side: m.side } }, { type: 'silence', ref: { kind: 'minion', uid: m.uid, side: m.side } });
      while (P.hand.length < 10) P.hand.push({ uid: 70000 + P.hand.length, id: 'sw_peco' });
      E.draw(g, 0); E.draw(g, 1); T.afterAction(); });
    await page.waitForFunction(() => window.__T.st.pendingFx === 0, null, { timeout: 15000 }).catch(() => fail(vp, 'fx', 'shuffle / burn / shield-break chain never finished'));
    await page.evaluate(() => { const T = window.__T, P = T.g.players[0]; P.hand.length = Math.min(P.hand.length, 6); T.render(); });
    if (failures.length === errBefore) console.log(`  ${vp.width}x${vp.height} fx: shuffle, burn, enemy draw, shield break, freeze, silence, coin, weapon break, predict, memory ran cleanly`);
  }
  await uxChecks(page, vp);
  // hover a hand card: its notes sit beside the lifted card, never over your minion lane
  if (await page.evaluate(() => !!window.__T)) {
    await page.evaluate(() => { const T = window.__T, g = T.g, E = T.E, P = g.players[0]; P.mana = 10; P.maxMana = 10;
      for (let k = 0; k < 3; k++) { const i = P.hand.findIndex((c, j) => g.cards[c.id].type === 'minion' && E.canPlay(g, 0, j) && !E.needsTarget(g, 0, j)); if (i < 0) break; E.playCard(g, 0, i, null); while (g.pending) E.resolvePending(g, E.aiPendingChoice(g)); }
      g.events.length = 0; P.hand.length = Math.min(P.hand.length, 8); P.hand.push({ uid: 99904, id: 'rz_felt' }); T.render(); });
    await page.waitForTimeout(600);
    const fc = await page.evaluate(() => { const e = [...document.querySelectorAll('#hand .card[data-hand]')].find((x) => /Pocketwatch/.test(x.textContent)); const r = e.getBoundingClientRect(); for (let fx = 0.85; fx > 0.1; fx -= 0.1) { const x = r.left + r.width * fx, y = r.top + r.height * 0.4, t = document.elementFromPoint(x, y); if (t && t.closest('.card') === e) return [x, y]; } return [r.left + r.width / 2, r.top + r.height * 0.4]; });
    await page.mouse.move(5, 5); await page.waitForTimeout(100); await page.mouse.move(fc[0], fc[1], { steps: 8 }); await page.waitForTimeout(600);
    const pv = await page.evaluate(() => { const p = document.querySelector('#preview.pv-hand.on'); if (!p) return null; const r = p.getBoundingClientRect(), hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
      return { minions: [...document.querySelectorAll('#board-0 .minion')].filter((m) => hit(r, m.getBoundingClientRect())).length, n: document.querySelectorAll('#board-0 .minion').length, in: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight }; });
    const up = await page.evaluate(() => { const e = document.querySelector('#hand .card:hover'); if (!e) return null; const r = e.getBoundingClientRect(); return { w: Math.round(r.width), in: r.left >= 0 && r.top >= 0 && r.bottom <= innerHeight + 2 }; });
    if (!up || up.w < 180 || !up.in) fail(vp, 'match', `the hovered hand card is not readable (${JSON.stringify(up)})`);
    if (!pv) fail(vp, 'match', 'desktop hover on a Rush card shows no keyword notes');
    else if (pv.minions || !pv.in) fail(vp, 'match', `desktop hand notes cover ${pv.minions}/${pv.n} of your minions (on screen: ${pv.in})`);
    if (process.env.QA_SHOTS) await page.screenshot({ path: `${process.env.QA_SHOTS}/1280_hover.png` });
    await page.mouse.move(5, 5);
  }
  console.log(`  1280x720 desktop: deck book ${book.cols}x${book.rows}, hand cards ${Math.round(d.minW)}px clear of the Hero / mana / END TURN, mana crystals ${d.gems}`);
  await ctx.close();
}
// ---- every card's rules text renders in <= 4 lines without clipping (EN and TH) ----
if (process.env.QA_TEXT !== '0') {
  const vp = { width: 1280, height: 720 };
  for (const lang of ['en', 'th']) {
    const page = await b.newPage({ viewport: vp }); await returning(page);
    await page.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
    await page.goto(URL); await page.evaluate((l) => localStorage.setItem('ro_duel_lang', l), lang); await page.reload(); await page.waitForTimeout(600);
    await page.click('#bDuel'); await page.waitForTimeout(500);
    await page.evaluate(() => [...document.querySelectorAll('.hp-deck[data-deck]')].find((d) => /30\/30/.test(d.textContent))?.click()); await page.waitForTimeout(200);
    await page.evaluate(() => document.getElementById('hpPlay').click()); await mullReady(page);
    await page.evaluate(() => document.getElementById('mullOk') && document.getElementById('mullOk').click()); await page.waitForTimeout(1600);
    const res = await page.evaluate(async () => {
      const T = window.__T; if (!T) return null; const P = T.g.players[0], ids = Object.keys(T.g.cards), out = [];
      for (let i = 0; i < ids.length; i += 10) {
        P.hand.length = 0; for (const id of ids.slice(i, i + 10)) P.hand.push({ uid: T.g.uid++, id }); T.render();
        await new Promise((r) => setTimeout(r, 30));
        document.querySelectorAll('#hand .card[data-hand]').forEach((c, k) => { const t = c.querySelector('.c-text'), sp = t && t.querySelector('span'); if (!sp) return;
          const lines = Math.round(sp.offsetHeight / parseFloat(getComputedStyle(t).lineHeight)); if (lines > 4 || t.scrollHeight > t.clientHeight + 1) out.push(`${ids[i + k]} (${lines} lines)`); });
      }
      P.hand.length = 0; T.render(); return { n: ids.length, bad: out };
    });
    if (res) { if (res.bad.length) fail(vp, 'card text ' + lang, `${res.bad.length} card(s) over 4 lines / clipped: ${res.bad.slice(0, 12).join(', ')}`); else console.log(`  card text ${lang.toUpperCase()}: all ${res.n} cards fit 4 lines`); }
    await page.close();
  }
}
// ---- 21:9 boards: full-bleed (no side bars, no vertical crop on 20:9/21:9) + Hero alcoves / END TURN oval alignment ----
// Board geometry in stage units (2100x900 art centred on the 1600x900 play area): alcoves (800,175) / (800,765), oval (1375,455)
if (process.env.QA_BOARDS !== '0') {
  for (const vp of (process.env.QA_BOARD_VIEWPORTS || '915x412,844x390,1280x720').split(',').map((s) => { const [w, h] = s.split('x').map(Number); return { width: w, height: h }; })) {
    const phone = vp.height <= 520;
    const ctx = await b.newContext(phone ? { viewport: vp, isMobile: true, hasTouch: true } : { viewport: vp });
    for (const key of ['aldermere', 'the_long_stair', 'candlewick_court']) {
      const page = await ctx.newPage(); await returning(page);
      page.on('pageerror', (e) => fail(vp, 'board ' + key, 'JS error: ' + e.message));
      await page.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
      await page.goto(URL); await page.evaluate((k) => localStorage.setItem('ro_qa_board', k), key); await page.waitForTimeout(500);
      await page.click('#bDuel'); await page.waitForTimeout(500);
      await page.evaluate(() => [...document.querySelectorAll('.hp-deck[data-deck]')].find((d) => /30\/30/.test(d.textContent))?.click()); await page.waitForTimeout(200);
      await page.evaluate(() => document.getElementById('hpPlay').click()); await mullReady(page);
      await page.evaluate(() => document.getElementById('mullOk') && document.getElementById('mullOk').click()); await page.waitForTimeout(1600);
      const r = await page.evaluate(() => {
        const st = document.getElementById('stage'), s = st.getBoundingClientRect(), k = s.width / 1600, R = (e) => e.getBoundingClientRect();
        const at = (x, y) => ({ x: s.left + x * k, y: s.top + y * k }), ctr = (e) => { const b = R(e); return { x: b.left + b.width / 2, y: b.top + b.height / 2, h: b.height }; };
        const bg = R(document.getElementById('bg'));
        return { board: st.dataset.board, img: getComputedStyle(document.getElementById('bg')).backgroundImage, bg: { l: bg.left, r: bg.right, t: bg.top, b: bg.bottom },
          h1: ctr(document.getElementById('hero-1')), h0: ctr(document.getElementById('hero-0')), et: ctr(document.getElementById('endTurn')),
          a1: at(800, 175), a0: at(800, 765), ov: at(1375, 455), k };
      });
      const tag = 'board ' + key;
      if (r.board !== key || !r.img.includes('board_' + key)) fail(vp, tag, `wrong board (${r.board}, ${r.img.slice(-40)})`);
      if (r.bg.l > 0.5 || r.bg.r < vp.width - 0.5) fail(vp, tag, `side bars: board spans x ${r.bg.l.toFixed(1)}..${r.bg.r.toFixed(1)} of ${vp.width}`);
      if (vp.width / vp.height >= 16 / 9 - 0.01 && (Math.abs(r.bg.t) > 0.5 || Math.abs(r.bg.b - vp.height) > 0.5)) fail(vp, tag, `board is cropped vertically (y ${r.bg.t.toFixed(1)}..${r.bg.b.toFixed(1)})`);
      // the platforms of the new boards stand in the middle; the Heroes (heroSlot.js) stand on them, END TURN keeps clear of both decks
      for (const [n, h] of [['enemy Hero', r.h1], ['your Hero', r.h0]]) if (Math.abs(h.x - r.a1.x) > 4 * r.k + 1) fail(vp, tag, `${n} is ${Math.abs(h.x - r.a1.x).toFixed(1)}px beside its platform`);
      const et = await page.evaluate(() => { const b = (q) => document.querySelector(q).getBoundingClientRect(), e = b('#endTurn'); return ['#deck-0', '#deck-1', '#power-0', '#power-1'].filter((q) => { const o = b(q); return Math.min(o.right, e.right) - Math.max(o.left, e.left) > 1 && Math.min(o.bottom, e.bottom) - Math.max(o.top, e.top) > 1; }); }); if (et.length) fail(vp, tag, `END TURN lies over ${et}`);
      if (phone) { const tall = await page.evaluate(() => { const e = document.getElementById('endTurn'), b = e.getBoundingClientRect(), x = b.left + b.width / 2; let n = 0; for (let y = b.top - 30; y < b.bottom + 30; y++) { const t = document.elementFromPoint(x, y); if (t && e.contains(t)) n++; } return n; }); if (tall < 44) fail(vp, tag, `END TURN's touch area is ${tall}px tall (< 44)`); }
      if (process.env.QA_SHOTS) await page.screenshot({ path: `${process.env.QA_SHOTS}/board_${key}_${vp.width}.png` });
      console.log(`  ${vp.width}x${vp.height} ${key}: board x ${r.bg.l.toFixed(0)}..${r.bg.r.toFixed(0)}, y ${r.bg.t.toFixed(0)}..${r.bg.b.toFixed(0)}`);
      await page.close();
    }
    await ctx.close();
  }
}
await b.close();
if (failures.length) { console.log(`\nMOBILE QA: ${failures.length} problem(s)`); failures.forEach((f) => console.log(' - ' + f)); process.exit(1); }
console.log('\nMOBILE QA: all checks passed');

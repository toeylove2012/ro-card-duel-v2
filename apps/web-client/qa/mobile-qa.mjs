// Mobile UI & touch QA for RO Card Duel (Playwright, Chromium).
// Usage: serve a build (vite preview / any static server) and run
//   QA_URL=http://localhost:4173/ node apps/web-client/qa/mobile-qa.mjs
// PLAYWRIGHT=/path/to/playwright/index.mjs overrides where Playwright is loaded from.
// Checks at 915x412 (20:9), 844x390 (19.5:9) and 667x375 (phone landscape) on Hub, Choose Your Deck, Endless Tower, My Collection
// (+ deck edit) and an active match (+ the ☰ drawer):
//   1. no overlapping interactive controls (and the named hot spots: toolbar vs enemy hand,
//      deck-count badge vs NEW!/element icon, the Tower Go label inside its circle)
//   2. interactive controls >= 40px (END TURN / ☰ / quick toggles >= 44px, Hero Power >= 52px)
//   3. no horizontal overflow, no console errors, no HTTP errors
const pw = await import(process.env.PLAYWRIGHT || 'playwright');
const chromium = pw.chromium || pw.default.chromium;
const URL = process.env.QA_URL || 'http://localhost:8811/index.html';
const VIEWPORTS = (process.env.QA_VIEWPORTS || '915x412,844x390,667x375').split(',').map((s) => { const [w, h] = s.split('x').map(Number); return { width: w, height: h }; });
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

const b = await chromium.launch();
for (const vp of VIEWPORTS) {
  const ctx = await b.newContext({ viewport: vp, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => fail(vp, 'page', 'JS error: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_FAILED/.test(m.text())) fail(vp, 'console', m.text()); });
  page.on('response', (r) => { if (r.status() >= 400 && !/fonts\.g/.test(r.url())) fail(vp, 'http', `${r.status()} ${r.url()}`); });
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
  { const txt = await page.evaluate(() => document.querySelector('.hp-deck.sel .hp-count, .hp-deck .hp-count')?.textContent); if (txt && txt !== '30/30') fail(vp, 'choose-deck', `starter deck is ${txt}`); }
  for (const sel of ['.hp-deck .hp-medal', '.hp-deck .hp-warn']) { const inside = await page.evaluate((sel) => [...document.querySelectorAll(sel)].every((e) => { const d = e.closest('.hp-deck').getBoundingClientRect(), r = e.getBoundingClientRect(); return r.left >= d.left - 1 && r.right <= d.right + 1 && r.top >= d.top - 1 && r.bottom <= d.bottom + 1; }), sel); if (!inside) fail(vp, 'choose-deck', `${sel} juts outside its deck card`); }
  await page.goto(URL); await page.waitForTimeout(700); await page.click('#bTower');
  await check('tower', { overlapOk: ['.et-wings'] });
  { const go = await page.evaluate(() => { const b = document.querySelector('#etGo'); if (!b) return null; const r = b.getBoundingClientRect(), rg = document.createRange(); rg.selectNodeContents(b); const t = rg.getBoundingClientRect(); return { ok: t.left >= r.left - 1 && t.right <= r.right + 1 && t.top >= r.top - 1 && t.bottom <= r.bottom + 1, cx: Math.abs((t.left + t.right) / 2 - (r.left + r.right) / 2) }; }); if (go && (!go.ok || go.cx > 3)) fail(vp, 'tower', `Go button label is not centred inside its circle (${JSON.stringify(go)})`); }
  await page.goto(URL); await page.waitForTimeout(700); await page.click('#bCol');
  await check('collection', { overlapOk: ['.hb-cards'], sizeSkip: ['.hb-card'] });
  { const n = await page.evaluate(() => { const t = document.querySelector('.hb-tabs'); return t ? { rows: new Set([...t.children].map((c) => Math.round(c.getBoundingClientRect().top))).size, nowrap: getComputedStyle(t).flexWrap } : null; }); if (n && n.rows > 1) fail(vp, 'collection', `class tabs wrap into ${n.rows} rows`); }
  // deck edit: count badge must not touch NEW! or the element icon
  await page.evaluate(() => document.getElementById('hbNew').click()); await page.waitForTimeout(400);
  await page.evaluate(() => document.querySelector('.cs-arch[data-id="swordsman"]').click()); await page.waitForTimeout(200);
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => /^(Choose|เลือก)$/.test(b.textContent.trim())).click()); await page.waitForTimeout(600);
  for (let i = 0; i < 4; i++) await page.evaluate((i) => document.querySelectorAll('.hb-card:not(.hb-ph)')[i]?.click(), i);
  await check('deck-edit', { overlapOk: ['.hb-cards', '.hb-list'], sizeSkip: ['.hb-card'] });
  { const bad = await page.evaluate(() => [...document.querySelectorAll('.hb-card .hb-in')].filter((inb) => { const r = inb.getBoundingClientRect(); return [...inb.closest('.hb-card').querySelectorAll('.hb-new,.elem-pip,.c-elem,[class*="elem"]')].some((o) => { const q = o.getBoundingClientRect(); return q.width && Math.min(r.right, q.right) - Math.max(r.left, q.left) > 1 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 1; }); }).length); if (bad) fail(vp, 'deck-edit', `${bad} deck-count badge(s) overlap NEW!/element icons`); }
  // active match
  await page.goto(URL); await page.waitForTimeout(700); await page.click('#bDuel'); await page.waitForTimeout(500);
  await page.evaluate(() => [...document.querySelectorAll('.hp-deck[data-deck]')].find((d) => /30\/30/.test(d.textContent))?.click()); await page.waitForTimeout(300);
  await page.evaluate(() => document.getElementById('hpPlay').click()); await page.waitForTimeout(1800);
  await page.evaluate(() => document.getElementById('mullOk') && document.getElementById('mullOk').click()); await page.waitForTimeout(2200);
  await check('match', { skipIn: ['#stage'], min: { endTurn: 44, hudMenuBtn: 44, autoBtn: 44, speedBtn: 44 } });
  { const pw0 = await boxOf(page, '#power-0'); if (!pw0 || pw0.w < 52 || pw0.h < 52) fail(vp, 'match', `Hero Power is ${pw0 && Math.round(pw0.w)}x${pw0 && Math.round(pw0.h)} (< 52)`); }
  { const eh = await boxOf(page, '#enemyHand'); for (const id of ['#hudTL', '#hudTR', '#hudMenuBtn', '#hudLog']) if (intersects(eh, await boxOf(page, id))) fail(vp, 'match', `${id} overlaps the enemy hand`); }
  { const open = await page.evaluate(() => { const l = document.getElementById('logPanel'); return !l || !l.classList.contains('collapsed'); }); if (open) fail(vp, 'match', 'Combat Log is open by default'); }
  { const m1 = await boxOf(page, '#mana-1'), mem = await boxOf(page, '#mem-1'); if (mem && mem.w && intersects(m1, { ...mem, y: mem.y - 4, h: mem.h + 8 })) fail(vp, 'match', 'Memory badge touches the enemy mana bar'); }
  // full-bleed: no black pillarbox bars at the left / right screen edges
  { const shot = await page.screenshot({ type: 'png' });
    const probe = await b.newPage();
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
      const others = ['#hero-0 .hero-frame', '#hero-0', '#power-0', '#mana-0', '#mem-0.on'].map((s) => [s, document.querySelector(s)]).filter(([, e]) => e && e.getBoundingClientRect().width).map(([s, e]) => [s, box(e)]);
      return { n: cards.length, cardW: c0 ? c0.offsetWidth * scaleOf(c0.parentElement) : 0, cards: cards.map((c) => c.b), others }; });
    if (!r.n) { fail(vp, 'match', `${state} hand is empty`); return; }
    if (r.cardW < minW) fail(vp, 'match', `${state} hand cards are ${r.cardW.toFixed(0)}px wide on screen (< ${minW})`);
    const hit = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1;
    for (const [s, o] of r.others) { if (state === 'open' && /hero|power/.test(s)) continue; if (r.cards.some((c) => hit(c, o))) fail(vp, 'match', `${state} hand overlaps ${s}`); }
    console.log(`  ${vp.width}x${vp.height} ${state} hand: ${r.n} cards, ${r.cardW.toFixed(0)}px wide on screen`);
  };
  await handCheck('docked', 85);
  await page.evaluate(() => document.querySelector('#hand .card').click()); await page.waitForTimeout(700);
  if (process.env.QA_SHOTS) await page.screenshot({ path: `${process.env.QA_SHOTS}/${vp.width}_hand-open.png` });
  await handCheck('open', 130);
  await page.mouse.click(Math.round(vp.width / 2), 60); await page.waitForTimeout(600);
  await page.click('#hudMenuBtn'); await check('match-menu', { skipIn: ['#stage'] });
  await ctx.close();
}
await b.close();
if (failures.length) { console.log(`\nMOBILE QA: ${failures.length} problem(s)`); failures.forEach((f) => console.log(' - ' + f)); process.exit(1); }
console.log('\nMOBILE QA: all checks passed');

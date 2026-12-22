// The first duel on a fresh save, played the way the pointing hand shows: node qa/tutorial-qa.mjs (QA_URL, PLAYWRIGHT as in the other scripts)
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const URL = process.env.QA_URL || 'http://localhost:8811/index.html', SHOTS = process.env.QA_SHOTS; let bad = 0;
const ok = (c, name, x = '') => { console.log(`  ${c ? 'ok ' : 'FAIL'} ${name}${c ? '' : ' ' + x}`); if (!c) bad++; };
const browser = await chromium.launch();
for (const [w, h, lang] of [[1280, 720, 'en'], [844, 390, 'th']]) {
  const phone = h < 500, ctx = await browser.newContext({ viewport: { width: w, height: h }, ...(phone ? { hasTouch: true, isMobile: true } : {}) }), p = await ctx.newPage(), errs = [], tag = `${w}x${h} ${lang}`;
  p.on('pageerror', (e) => errs.push(e.message)); await p.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort()); await p.addInitScript((l) => { if (!localStorage.getItem('ro_duel_lang')) localStorage.setItem('ro_duel_lang', l); }, lang);
  await p.goto(URL); await p.waitForSelector('[data-go]', { timeout: 8000 }); await p.click('[data-go]');
  const cdp = phone ? await ctx.newCDPSession(p) : null, touch = (type, q) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: q ? [{ x: q[0], y: q[1] }] : [] });
  const drag = async (a, z) => { if (phone) { await touch('touchStart', a); for (let i = 1; i <= 12; i++) { await touch('touchMove', [a[0] + ((z[0] - a[0]) * i) / 12, a[1] + ((z[1] - a[1]) * i) / 12]); await p.waitForTimeout(22); } } else { await p.mouse.move(...a); await p.mouse.down(); await p.mouse.move(...z, { steps: 12 }); } };
  const lit = () => p.evaluate(() => { const q = (s) => { const e = document.querySelector(s), r = e.getBoundingClientRect(); return e.style.display === 'none' ? null : [r.left + r.width / 2, r.top + r.height / 2]; }, t = document.querySelector('.co-tip').getBoundingClientRect(), hit = [...document.querySelectorAll('.co-ring')].some((e) => { const r = e.getBoundingClientRect(); return e.style.display !== 'none' && Math.min(r.right, t.right) - Math.max(r.left, t.left) > 1 && Math.min(r.bottom, t.bottom) - Math.max(r.top, t.top) > 1; });
    return { a: q('.co-ring.a'), b: q('.co-ring.b'), step: document.querySelectorAll('.co-dots .ok').length, inside: t.left >= 0 && t.top >= 0 && t.right <= innerWidth && t.bottom <= innerHeight, hit }; });
  const seen = new Set();
  for (let i = 0; i < 8; i++) {
    await p.waitForSelector('#coach.on', { timeout: 20000 }); await p.waitForTimeout(650); const q = await lit(); seen.add(q.step); ok(q.inside && !q.hit, `${tag}: the note of step ${q.step + 1} is on screen and covers nothing lit`, JSON.stringify(q)); if (SHOTS) await p.screenshot({ path: `${SHOTS}/tut_${w}_${i}.png` });
    if (i === 0) { await p.evaluate(() => document.getElementById('endTurn').click()); await p.waitForTimeout(200); ok(await p.evaluate(() => window.__T.g.active === 0 && window.__T.g.players[0].board.length === 0), `${tag}: End Turn does nothing before its step`); }
    if (!q.b) { const y = Math.min(q.a[1], h - 8); if (phone) await p.touchscreen.tap(q.a[0], y); else await p.mouse.click(q.a[0], y); await p.waitForTimeout(500); continue; }
    await drag(q.a, q.b); await p.waitForTimeout(300); if (q.step === 1) ok(await p.evaluate(() => /1\.5/.test((document.querySelector('.elem-adv.foe') || {}).textContent || '')), `${tag}: the element advantage shows while aiming`);
    if (phone) await touch('touchEnd'); else await p.mouse.up(); await p.waitForTimeout(400); if (await p.evaluate(() => window.__T.g.over)) break;
  }
  ok(seen.size === 5, `${tag}: all five steps were shown`, [...seen].join()); await p.waitForSelector('#tutPlay', { timeout: 15000 });
  ok(await p.evaluate(() => { const s = JSON.parse(localStorage.ro_duel_store_v2); return window.__T.g.winner === 0 && s.tutorialDone === true && !(s.stats && s.stats.games) && s.gold === 300; }), `${tag}: won, saved as done, no gold or stats`);
  await p.click('#tutPlay'); await p.waitForSelector('#hpPlay', { timeout: 5000 }); await p.reload(); await p.waitForTimeout(900); ok(!(await p.$('[data-go]')), `${tag}: the welcome window does not come back`);
  await p.click('#bSet'); await p.click('[data-set="tut"]'); await p.waitForSelector('#coach.on', { timeout: 20000 }); await p.click('.co-skip'); await p.waitForSelector('#bDuel', { timeout: 5000 }); ok(!(await p.$('#coach')), `${tag}: replay from Settings, then Skip returns to the menu`);
  ok(!errs.length, `${tag}: no page errors`, errs.join(' | ')); await ctx.close();
}
await browser.close(); console.log(bad ? `${bad} tutorial check(s) FAILED` : 'all tutorial checks passed'); process.exit(bad ? 1 : 0);

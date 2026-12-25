// Three set pieces for single cards. The engine has decided everything already; whatever is interrupted here is put back by playEvents (finally).
//   blackHole(els): Satella's Arrival draws every other minion in; they fall back out of the sky as what she made of them
//   skyCut(attacker, target): Kasumi Miwa's killing blow, fought in the air on copies (stage/duel.js actor)
//   rushHit / rushEnd: Mutilate, one dash for every hit
export function mountSpectacle(X) {
  const { $, V, VFX, calm, centerOf, pace, raiseRow } = X, ms = (t) => t / V.SPEED;
  const T = (x, y, s = 1, r = 0, sx = 1, sy = 1) => `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) rotate(${r.toFixed(1)}deg) scale(${(s * sx).toFixed(3)},${(s * sy).toFixed(3)})`;
  const ready = () => !calm() && VFX.stats().gpu;
  // els: who is drawn in; inside(): they are gone from sight, change them now; everyone falls back out of the sky
  async function blackHole(els, { p = { x: 800, y: 400 }, pal = 'shadow', inside = () => {} } = {}) {
    if (!ready() || !VFX.hole || !els.length) return false; const rows = [...new Set(els.map((el) => el.closest('.board')))].map((r) => els.find((el) => el.closest('.board') === r));
    const h = VFX.hole(p, 1.3 + els.length * 0.07 + 0.7, pal, 250), at = els.map((el) => ({ el, ...centerOf(el), k: parseFloat(getComputedStyle(el).scale) || 1 })).sort((a, b) => Math.hypot(b.x - p.x, b.y - p.y) - Math.hypot(a.x - p.x, a.y - p.y)); rows.forEach((el) => raiseRow(el, true)); const gap = Math.min(110, 700 / els.length);
    try {
    const lean = at.map((o) => { const dx = p.x - o.x, dy = p.y - o.y, l = Math.hypot(dx, dy) || 1, k = 16; return o.el.animate([{ transform: 'none' }, { transform: T((dx / l) * k * 0.4, (dy / l) * k * 0.4, 1, dx / 90), offset: 0.55 }, ...[0.7, 0.8, 0.9].map((q, i) => ({ transform: T((dx / l) * k + (i % 2 ? 3 : -3), (dy / l) * k + (i % 2 ? -2 : 2), 1.02, dx / 60), offset: q })), { transform: T((dx / l) * k * 1.4, (dy / l) * k * 1.4, 1.03, dx / 50) }], { duration: ms(760), fill: 'forwards', easing: 'ease-in' }); });
    await pace(740);
    await Promise.all(at.map(async (o, i) => { await pace(i * gap); const dx = (p.x - o.x) / o.k, dy = (p.y - o.y) / o.k, turn = dx < 0 ? -1 : 1, F = []; // a spiral, thinner and longer the nearer it comes
      for (let j = 0; j <= 18; j++) { const u = j / 18, e = u ** 1.7, a = e * 4.4 * turn, r = 1 - e, x = -dx * r, y = -dy * r, X1 = (x * Math.cos(a) - y * Math.sin(a) * 1.5) + dx, Y1 = (y * Math.cos(a) + x * Math.sin(a) * 0.62) + dy - Math.sin(u * Math.PI) * 26; F.push({ transform: T(X1, Y1, 1.06 * (1 - e * 0.92), e * 300 * turn, 1 - 0.42 * Math.sin(u * Math.PI), 1 + 0.75 * Math.sin(u * Math.PI)), filter: `brightness(${(1 - 0.75 * e).toFixed(2)})`, offset: u }); }
      const an = o.el.animate(F, { duration: ms(860), fill: 'forwards' }); lean[at.indexOf(o)].cancel(); await an.finished.catch(() => {}); o.el.style.visibility = 'hidden'; an.cancel(); h.swallow(o); }));
    await pace(120); inside(); await h.shut();
    await Promise.all(at.map(async (o, i) => { await pace(90 + i * 55); o.el.style.visibility = ''; await o.el.animate([{ transform: T(0, -430 / o.k, 1.7, -14), opacity: 0 }, { opacity: 1, offset: 0.25 }, { transform: T(0, 0, 1, 0), opacity: 1 }], { duration: ms(200), easing: 'cubic-bezier(.6,0,1,.7)' }).finished.catch(() => {}); VFX.land && VFX.land({ x: o.x, y: o.y }); if (VFX.freezeBurst) VFX.freezeBurst({ x: o.x, y: o.y }); }));
    return true;
    } finally { rows.forEach((el) => raiseRow(el, false)); at.forEach((o) => { o.el.style.visibility = ''; }); }
  }
  // ---------- Kasumi Miwa, when her blow kills: a whirlwind takes the target up, she is beside it in the air, and they come down together ----------
  async function skyCut(aRef, tRef) {
    if (!ready() || !VFX.whirl) return false; const t = X.actor(tRef), m = X.actor(aRef); /* she stands in front */ if (!m || !t) { X.endDuel(); return false; }
    const g = t.pt(), UP = tRef.side ? 104 : 124, top = { v: 0 }, sh = VFX.airShade(g), side = m.at.x <= g.x ? -1 : 1, still = (o) => { const c = o.el.cloneNode(true); c.classList.add('after'); o.el.parentNode.insertBefore(c, o.el); c.animate([{ opacity: 0.55, filter: 'brightness(1.7) saturate(.4)' }, { opacity: 0, filter: 'brightness(2.2) saturate(0)' }], { duration: ms(230), fill: 'forwards' }).finished.catch(() => {}).then(() => c.remove()); };
    const lift = (t0, T, f) => { (function tick() { const u = Math.min(1, (performance.now() - t0) / ms(T)); top.v = f(u); sh.at(top.v / UP); if (u < 1) requestAnimationFrame(tick); })(); };
    m.mv([{ x: m.at.x - side * -10, s: 0.95, r: side * 6 }], 150, 'ease-out'); await pace(110); VFX.launch(g, 'wind'); VFX.whirl(g, 0.95, () => top.v); lift(performance.now(), 330, (u) => UP * (1 - (1 - u) ** 2.2));
    await t.mv([{ y: g.y - UP * 0.8, s: 1.24, r: -14 * side, o: 0.45 }, { y: g.y - UP, s: 1.36, r: 10 * side }], 330, 'cubic-bezier(.1,.8,.3,1)');
    VFX.blink(m.pt(), 'wind'); const y = g.y - UP, at = (s, dy = 0) => ({ x: g.x + s * 104, y: y + dy }); await m.mv([{ ...at(side, 16), s: 1.3, r: side * -16 }], 60); // she is simply there
    for (let i = 0; i < 4; i++) { const from = i % 2 ? -side : side, d = from > 0 ? Math.PI : 0; still(m); VFX.airHit({ x: g.x, y }, d + (i % 2 ? 0.45 : -0.45), i, 'wind');
      await Promise.all([m.mv([{ ...at(-from, i % 2 ? 18 : -22), s: 1.34, r: from * (i % 2 ? 18 : -18) }], 92, 'cubic-bezier(.3,0,.2,1)'), t.mv([{ x: g.x - from * 9, y: y - i * 5, s: 1.42, r: from * -13, o: 0.4 }, { x: g.x, y: y - i * 5, s: 1.36, r: from * 6 }], 92)]); }
    await Promise.all([m.mv([{ x: g.x + side * 26, y: y - 92, s: 1.42, r: side * -8 }], 170, 'cubic-bezier(.2,.7,.3,1)'), t.mv([{ y: y - 26, s: 1.4, r: 0 }], 170)]); still(m); VFX.spike({ x: g.x, y: y - 24 }, 'wind'); await pace(70);
    lift(performance.now(), 150, (u) => UP * (1 - u ** 1.6)); await Promise.all([t.mv([{ y: g.y, s: 1, r: 0 }], 150, 'cubic-bezier(.6,0,1,.8)'), m.mv([{ x: g.x + side * 62, y: g.y + 4, s: 1.12, r: 0 }], 165, 'cubic-bezier(.6,0,1,.8)')]); VFX.crash(g, 'wind'); sh.off();
    t.el.remove(); t.src.classList.remove('duel-away');
    const home = m.mv([{ x: (m.x + m.at.x) / 2, y: Math.min(m.y, m.at.y) - 34, s: 1.1, o: 0.5 }, { x: m.at.x, y: m.at.y, s: 1 }], 300, 'cubic-bezier(.4,0,.3,1)').then(() => { m.el.remove(); m.src.classList.remove('duel-away'); }); return { home };
  }

  // ---------- Mutilate: the Hero is gone, a line of light runs through one target after another, he is back, and every cut opens at once ----------
  let rush = null;
  async function rushHit(side, p) {
    if (!ready() || !VFX.dash) return false; let first = false;
    if (!rush) { const el = $(`#hero-${side} .hero-frame`), h = centerOf(el); first = true; rush = { el, side, at: h, n: 0, dir: 0, marks: [], an: el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.86)' }], { duration: ms(110), fill: 'forwards' }) }; VFX.blink(h); VFX.stageDim && VFX.stageDim(0.4, 1.15); await pace(130); }
    const R = rush, a = R.at, near = Math.hypot(p.x - a.x, p.y - a.y) < 120, d = near ? R.dir + Math.PI + (R.n % 2 ? 0.7 : -0.7) : Math.atan2(p.y - a.y, p.x - a.x), s = near ? { x: p.x - Math.cos(d) * 84, y: p.y - Math.sin(d) * 84 } : a, b = { x: p.x + Math.cos(d) * 84, y: p.y + Math.sin(d) * 84 };
    await VFX.dash(s, b, R.n); R.marks.push({ p: { ...p }, r: d, q: VFX.rushMark(p, d) }); R.at = b; R.dir = d; R.n++; return true;
  }
  async function rushEnd(cut = false) {
    const R = rush; if (!R) return; rush = null; if (cut) { R.marks.forEach((m) => { if (m.q) m.q.life = 0; }); R.an.cancel(); return; }
    await pace(190); const back = R.el.animate([{ opacity: 0, transform: 'scale(1.12)', filter: 'brightness(2.4)' }, { opacity: 1, transform: 'none', filter: 'none' }], { duration: ms(180), easing: 'ease-out' }); R.an.cancel(); VFX.blink(centerOf(R.el)); VFX.rushFlash(R.marks); await back.finished.catch(() => {});
  }
  // Sonic Blow: the target is thrown left and right under the eight cuts (times: fx/ro.js roSonicRush)
  function rattle(ref) { const el = X.elOfRef(ref); if (!el || calm()) return; const F = [{ transform: 'none' }]; for (let i = 0; i < 8; i++) F.push({ transform: `translate(${i % 2 ? 7 : -7}px,${i % 3 ? -2 : 3}px) rotate(${i % 2 ? 3 : -3}deg)`, filter: i % 2 ? 'brightness(1.5)' : 'none', offset: (0.06 + i * 0.062) / 0.63 }); F.push({ transform: 'none' }); el.animate(F, { duration: ms(630) }); }
  return { rattle, blackHole, skyCut, rushHit, rushEnd, canRush: () => ready() && !!VFX.dash };
}

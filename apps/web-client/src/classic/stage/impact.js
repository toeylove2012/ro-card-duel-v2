// The one place that decides what a blow does to the whole picture. Three tiers: light (6-7 damage: the board goes grey and dark for a beat), heavy
// (8+, armour or a Divine Shield that breaks: a short negative, ink, cracks from the point that was hit) and lethal (the last blow of the match, stage/finish.js).
// Never two in a row: within COOL ms only a higher tier may follow. Nothing here puts a CSS filter on the board: #plate is a sheet between the board and the
// effects, so the effects keep their colour, and only its opacity and blending change (a phone gets the dark sheet alone).
const LOOK = { heavy: ['#ffffff', 450, 13], steel: ['#d6ecff', 280, 11], gold: ['#ffe89a', 230, 11] }; // colour, reach, how many cracks
export const COOL = 180, HEAVY = 8, PLATE = 3; // damage; Armor that has to be there for its breaking to be worth a frame

// Broken glass seen from the front: long needles out of one point (wide at the blow, nothing at the tip), short splinters between them, and the
// pieces in between marked off by arcs. gash = the dark opening, edge = the light on its rim.
export function cracks(n, reach, rnd = Math.random) {
  const P = (x, y) => `${x.toFixed(1)} ${y.toFixed(1)}`, rays = []; let gash = '', edge = '';
  const needle = (a0, r0, len, w) => { // a line that breaks its direction a little, thinner and thinner
    let a = a0, x = Math.cos(a0) * r0, y = Math.sin(a0) * r0; const L = [], R = [], mid = [[x, y]], K = 6;
    for (let k = 0; k <= K; k++) { const h = (w * Math.pow(1 - k / K, 0.8)) / 2 * (0.75 + rnd() * 0.5), nx = -Math.sin(a), ny = Math.cos(a); L.push(P(x + nx * h, y + ny * h)); R.unshift(P(x - nx * h, y - ny * h)); if (k < K) { a = a0 + (rnd() - 0.5) * 0.62; x += (Math.cos(a) * len) / K; y += (Math.sin(a) * len) / K; mid.push([x, y]); } }
    gash += `M${L.join('L')}L${R.join('L')}Z`; edge += `M${L.join('L')}`; return mid;
  };
  for (let i = 0; i < n; i++) { const a = ((i + (rnd() - 0.5) * 0.6) / n) * Math.PI * 2; rays.push(needle(a, 4, reach * (0.5 + rnd() * 0.5), 9 + rnd() * 6)); if (rnd() < 0.75) needle(a + Math.PI / n, reach * 0.05, reach * (0.14 + rnd() * 0.14), 6); if (rnd() < 0.6) { const m = rays[i][3], b = Math.atan2(m[1], m[0]) + (rnd() < 0.5 ? -0.55 : 0.55), g = gash.length; needle(b, Math.hypot(m[0], m[1]), reach * 0.2, 4); if (g === gash.length) continue; } }
  for (const [k, keep] of [[1, 0.85], [3, 0.5]]) for (let i = 0; i < n; i++) { if (rnd() > keep) continue; const p = rays[i][k], q = rays[(i + 1) % n][k], mx = ((p[0] + q[0]) / 2) * (0.8 + rnd() * 0.3), my = ((p[1] + q[1]) / 2) * (0.8 + rnd() * 0.3); edge += `M${P(...p)}L${P(mx, my)}L${P(...q)}`; }
  return { gash, edge };
}

export function mountImpact(X) {
  const { $, VFX, V, S, sfx, calm } = X; let last = 0, at = -1e9, rank = 0, timers = [];
  const plate = $('#plate');
  function show(p, tier, steps) { // steps: [class, from ms, to ms]
    const now = performance.now(); if (now - at < COOL && tier <= rank) return false; at = now; rank = tier; timers.forEach(clearTimeout); timers = []; plate.className = ''; plate.style.setProperty('--px', p.x + 'px'); plate.style.setProperty('--py', p.y + 'px'); S.frames = (S.frames || 0) + 1;
    for (const [c, a, b] of steps) { if (a) timers.push(setTimeout(() => plate.classList.add(c), a / V.SPEED)); else plate.classList.add(c); timers.push(setTimeout(() => plate.classList.remove(c), b / V.SPEED)); } return true;
  }
  // light: also the beat of a parry, a Domain, a named skill
  function impactFrame(p, ms = 85, lines = false) {
    if (calm() || !p || !show(p, 1, [['grey', 0, ms]])) return; VFX.freeze((ms * 0.7) / V.SPEED); lines && VFX.speedLines && VFX.speedLines(p);
  }
  // a blow of `amt` lands on p: the tier follows from its weight
  function strikeFrame(p, amt, lines = false) { if (amt >= HEAVY) return crackFrame(p, 'heavy'); impactFrame(p, 85, lines); VFX.camera && VFX.camera(p, 0.8); return true; }
  // kind: heavy | steel | gold. force: the last blow of the match (stage/finish.js), which has a lens of its own
  function crackFrame(p, kind = 'heavy', force = false) {
    const now = performance.now(); if (!p || calm() || (!force && (V.closeUp || now - last < 900))) return false; last = now; // never two in a row: a sweep breaks everything at once
    const [col, reach, n] = LOOK[kind], T = 350 / V.SPEED; show(p, force ? 3 : 2, [['neg', 0, 55], ['ink', 0, kind === 'heavy' ? 190 : 130]]); (S.fxStats || (S.fxStats = { aoe: 0, proj: 0 })).crack = (S.fxStats.crack || 0) + 1;
    VFX.freeze((T * 0.45)); if (VFX.hitstop) VFX.hitstop(T * 0.45, 0.08); if (!force) { VFX.camera && VFX.camera(p, kind === 'heavy' ? 3 : 1.6); if (kind === 'heavy' && VFX.speedLines) VFX.speedLines(p); }
    const el = document.createElement('div'); el.className = 'crack-fx'; el.style.cssText = `left:${p.x}px;top:${p.y}px`;
    const { gash, edge } = cracks(n, reach); el.innerHTML = `<svg viewBox="-500 -500 1000 1000" width="1000" height="1000" stroke-linejoin="miter"><path d="${edge}" fill="none" stroke="#05060a" stroke-width="5" opacity=".55"/><path d="${gash}" fill="#05060a"/><path d="${edge}" fill="none" stroke="${col}" stroke-width="2.2"/><path d="${gash}" fill="${col}" opacity=".16"/></svg>`;
    $('#fx').appendChild(el); const svg = el.firstChild; svg.animate([{ clipPath: 'circle(1% at 50% 50%)' }, { clipPath: `circle(${reach / 9.6}% at 50% 50%)` }], { duration: T * 0.24, easing: 'cubic-bezier(.1,.9,.3,1)', fill: 'both' });
    el.animate([{ opacity: 1, scale: '1' }, { opacity: 1, scale: '1.02', offset: 0.5 }, { opacity: 0, scale: '1.06' }], { duration: T * 1.6, fill: 'forwards', easing: 'ease-in' }).finished.then(() => el.remove(), () => el.remove());
    if (sfx.cue && !force) sfx.cue(kind === 'heavy' ? 'slam' : 'film_glass_world', { vol: kind === 'heavy' ? 0.9 : 0.45, rate: kind === 'steel' ? 0.8 : 1.1, jitter: 0, gap: 0.2 }, ['shatter']);
    return true;
  }
  return { crackFrame, impactFrame, strikeFrame };
}

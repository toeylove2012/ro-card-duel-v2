// Broken glass, drawn by code on small canvases between the effects and the numbers: the pane that turns a spell away (Deflect), the shell of Gojo's
// Infinity (it puts itself together, lights up where it is struck, bursts) and the tear that Sukuna's World Slash leaves in the table itself.
const RES = 1.5, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), out = (u) => 1 - (1 - u) ** 3, inn = (u) => u * u * u, back = (u) => 1 + 2.2 * (u - 1) ** 3 + 1.2 * (u - 1) ** 2;
const seeded = (s) => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };

// A disc of radius 1 cracked from its middle: `rays` lines out of it, rings across them. Neighbours share their corners, so together they are whole. d, a: where a piece lies
export function web(rays, rings, rnd = Math.random) {
  const turn = Array.from({ length: rays }, (_, i) => ((i + (rnd() - 0.5) * 0.7) / rays) * Math.PI * 2), V = [turn.map(() => [0, 0]), ...rings.map((r, k) => turn.map((a, i) => { const q = k === rings.length - 1 ? 1 : r * (0.84 + rnd() * 0.32), t = a + (k === rings.length - 1 ? 0 : (rnd() - 0.5) * 0.16); return [Math.cos(t) * q, Math.sin(t) * q]; }))], cells = [];
  for (let k = 0; k < rings.length; k++) for (let i = 0; i < rays; i++) { const j = (i + 1) % rays, poly = k ? [V[k][i], V[k + 1][i], V[k + 1][j], V[k][j]] : [[0, 0], V[1][i], V[1][j]], x = poly.reduce((s, p) => s + p[0], 0) / poly.length, y = poly.reduce((s, p) => s + p[1], 0) / poly.length; cells.push({ poly, x, y, d: Math.hypot(x, y), a: Math.atan2(y, x), ring: k, r: rnd() }); }
  return cells;
}
// The same disc broken the way glass really is: every piece is what lies nearest to one of `n` scattered points
export function shards(n, rnd = Math.random) {
  const pts = []; let gap = 1.5 / Math.sqrt(n); while (pts.length < n) { let ok = null; for (let k = 0; k < 30 && !ok; k++) { const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 0.97, q = [Math.cos(a) * r, Math.sin(a) * r]; if (pts.every((p) => Math.hypot(p[0] - q[0], p[1] - q[1]) > gap)) ok = q; } if (ok) pts.push(ok); else gap *= 0.9; }
  const disc = Array.from({ length: 40 }, (_, i) => [Math.cos((i / 40) * Math.PI * 2), Math.sin((i / 40) * Math.PI * 2)]);
  return pts.map((p) => { let poly = disc; for (const q of pts) { if (q === p) continue; const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, dx = q[0] - p[0], dy = q[1] - p[1], side = (v) => (v[0] - mx) * dx + (v[1] - my) * dy, next = []; poly.forEach((v, i) => { const w = poly[(i + 1) % poly.length], a = side(v), b = side(w); if (a <= 0) next.push(v); if (a * b < 0) { const u = a / (a - b); next.push([v[0] + (w[0] - v[0]) * u, v[1] + (w[1] - v[1]) * u]); } }); poly = next; }
    const x = poly.reduce((s, v) => s + v[0], 0) / poly.length, y = poly.reduce((s, v) => s + v[1], 0) / poly.length, d = Math.hypot(x, y); return { poly, x, y, d, a: Math.atan2(y, x), ring: d < 0.35 ? 0 : d < 0.6 ? 1 : d < 0.82 ? 2 : 3, r: rnd() }; });
}
/** How far the tear is open t seconds after the cut: a line, the gap, a breath, closed again. Also what is left of the line */
export function tearAt(t) { return { draw: out(clamp(t / 0.1)), open: t < 0.1 ? 0 : t < 0.28 ? back(clamp((t - 0.1) / 0.18)) : t < 0.66 ? 1 + 0.04 * Math.sin((t - 0.28) * 14) : 1 - inn(clamp((t - 0.66) / 0.2)), line: t < 0.86 ? 1 : 1 - clamp((t - 0.86) / 0.8) }; }
export const TEAR = 1.66;

export function mountGlass(X) {
  const { $, V, stage, calm } = X; let layer = null;
  const now = () => performance.now(), path = (c, P) => { c.beginPath(); P.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p[0], p[1])); c.closePath(); };
  // one canvas of w x h around p; draw(c, t) in seconds of the game's own speed until it says it is done
  function sheet(p, w, h, draw, res = RES) {
    if (!layer || !layer.isConnected) { layer = document.createElement('div'); layer.id = 'glassLayer'; stage.appendChild(layer); }
    const cv = document.createElement('canvas'), c = cv.getContext('2d'); cv.width = w * res; cv.height = h * res; cv.style.cssText = `position:absolute;left:${p.x - w / 2}px;top:${p.y - h / 2}px;width:${w}px;height:${h}px`; layer.appendChild(cv); let last = now(), t = 0, over = false;
    const step = () => { if (over || !cv.isConnected) return; const n = now(); t += Math.min(0.1, (n - last) / 1000) * V.SPEED; last = n; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); c.setTransform(res, 0, 0, res, cv.width / 2, cv.height / 2); if (draw(c, t) === false) { over = true; cv.remove(); return; } requestAnimationFrame(step); }; step();
    return { time: () => t, end: () => { over = true; cv.remove(); } };
  }

  // ---------- Deflect: a curved pane stands between the spell and the minion ----------
  // p: the minion, from: who aims. `at` is where the spell meets the glass, hit() cracks it and throws the light off
  function pane(p, from) {
    const l = Math.hypot(from.x - p.x, from.y - p.y) || 1, n = { x: (from.x - p.x) / l, y: (from.y - p.y) / l }, u = { x: -n.y, y: n.x }, at = { x: p.x + n.x * 78, y: p.y + n.y * 78 }, cells = shards(34), M = (x, y, push = 0) => [u.x * x * 88 + n.x * (y * 40 + 13 * (1 - x * x) - 6 - push), u.y * x * 88 + n.y * (y * 40 + 13 * (1 - x * x) - 6 - push)]; let hitAt = null;
    const s = sheet(at, 380, 380, (c, t) => {
      const k = back(clamp(t / 0.16)), h = hitAt === null ? -1 : t - hitAt; if (h > 0.72 || t > 4) return false; const push = h >= 0 ? 13 * Math.exp(-h * 9) * Math.cos(h * 26) : 0, wave = h * 4.6, gone = clamp((h - 0.26) / 0.44); c.scale(k, k);
      for (const q of cells) {
        const lit = h < 0 ? 0 : Math.exp(-(((q.d - wave) / 0.26) ** 2)), cracked = h >= 0 && wave > q.d ? 1 : 0, fly = cracked * out(gone) * (0.35 + q.d) * 78, o = 1 - inn(gone), dx = (u.x * Math.cos(q.a) + n.x * (0.5 * Math.sin(q.a) - 0.35 + q.r * 0.7)) * fly, dy = (u.y * Math.cos(q.a) + n.y * (0.5 * Math.sin(q.a) - 0.35 + q.r * 0.7)) * fly + gone * gone * 18; if (o <= 0.02) continue;
        c.save(); c.translate(dx, dy); if (fly) { const m = M(q.x, q.y); c.translate(...m); c.rotate((q.r - 0.5) * 2.4 * gone); c.scale(1 - 0.5 * gone, 1 - 0.5 * gone); c.translate(-m[0], -m[1]); } path(c, q.poly.map(([x, y]) => M(x, y, push)));
        c.fillStyle = `rgba(${170 + 70 * lit},${205 + 45 * lit},255,${((0.15 + 0.10 * q.r + 0.62 * lit) * o).toFixed(3)})`; c.fill(); c.lineWidth = 0.8 + 2.6 * lit + cracked * 0.7; c.strokeStyle = `rgba(${225 + 30 * lit},240,255,${((0.24 + 0.55 * cracked + 0.3 * lit) * o).toFixed(3)})`; c.stroke(); c.restore();
      }
      if (gone < 1) { const rim = Array.from({ length: 41 }, (_, i) => { const a = (i / 40) * Math.PI * 2; return M(Math.cos(a), Math.sin(a), push); }); path(c, rim); c.lineWidth = 5; c.strokeStyle = `rgba(120,150,255,${(0.35 * (1 - gone)).toFixed(3)})`; c.stroke(); c.lineWidth = 2; c.strokeStyle = `rgba(240,248,255,${(0.9 * (1 - gone)).toFixed(3)})`; c.stroke(); }
      if (h >= 0 && h < 0.16) { const q = 1 - h / 0.16, g = c.createRadialGradient(...M(0, 0), 0, ...M(0, 0), 46); g.addColorStop(0, `rgba(255,255,255,${q})`); g.addColorStop(1, 'rgba(160,190,255,0)'); c.fillStyle = g; c.fillRect(-80, -80, 160, 160); }
    });
    return { at, n, u, hit() { hitAt = Math.max(0.05, s.time()); }, end: s.end };
  }

  // ---------- Infinity: a shell of cells round the Hero ----------
  const A = 89, B = 98, shell = shards(38, seeded(77)); let still = null;
  // what is seen all the time: the shell at rest, drawn once
  function shellArt() {
    if (still) return still; const cv = document.createElement('canvas'), c = cv.getContext('2d'); cv.width = (A * 2 + 12) * 2; cv.height = (B * 2 + 12) * 2; c.setTransform(2, 0, 0, 2, cv.width / 2, cv.height / 2);
    for (const q of shell) { path(c, q.poly.map(([x, y]) => [x * A, y * B])); c.fillStyle = `rgba(130,205,255,${(0.02 + 0.13 * q.d ** 3 * (0.6 + q.r)).toFixed(3)})`; c.fill(); c.lineWidth = 0.9; c.strokeStyle = `rgba(190,235,255,${(0.07 + 0.30 * q.d ** 2).toFixed(3)})`; c.stroke(); }
    const e = (r, w, s) => { c.beginPath(); c.ellipse(0, 0, A - r, B - r, 0, 0, 7); c.lineWidth = w; c.strokeStyle = s; c.stroke(); }; e(0, 6, 'rgba(110,190,255,.30)'); e(0, 2.4, 'rgba(225,248,255,.95)'); e(6, 3, 'rgba(120,130,255,.30)');
    c.lineCap = 'round'; c.lineWidth = 5; c.strokeStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.ellipse(0, 0, A - 13, B - 13, 0, Math.PI * 1.10, Math.PI * 1.34); c.stroke(); still = cv.toDataURL('image/webp', 0.9); return still;
  }
  let dressed = false; const dress = () => { if (dressed) return; dressed = true; X.rootEl.style.setProperty('--inf-shell', `url("${shellArt()}")`); };
  const color = (torn, o) => (torn ? `rgba(255,120,140,${o})` : `rgba(150,215,255,${o})`);
  function orb(p, mode, { torn = false, side = 0 } = {}) { // on: it puts itself together · hit: struck, it holds · off: it bursts
    dress(); if (calm()) return Promise.resolve(); const bubble = $(`#hero-${side} .inf-bubble`), hide = (o) => { if (bubble && bubble.isConnected) bubble.style.opacity = o; };
    if (mode === 'on') { hide(0); return new Promise((done) => { let told = false; sheet(p, 560, 560, (c, t) => {
      if (t < 0.52) for (const q of shell) { const u = clamp((t - (3 - q.ring) * 0.05 - q.r * 0.07) / 0.3), e = out(u), r = (1 - e) * (120 + 90 * q.r), m = [q.x * A, q.y * B]; if (!u) continue; c.save(); c.translate(Math.cos(q.a) * r, Math.sin(q.a) * r); c.translate(...m); c.rotate((1 - e) * (q.r - 0.5) * 5); c.translate(-m[0], -m[1]); path(c, q.poly.map(([x, y]) => [x * A, y * B])); const lock = Math.exp(-(((t - 0.46) / 0.07) ** 2)); c.fillStyle = color(false, (0.10 + 0.22 * u + 0.45 * lock).toFixed(3)); c.fill(); c.lineWidth = 1.2 + lock; c.strokeStyle = `rgba(235,250,255,${(0.35 + 0.6 * lock).toFixed(3)})`; c.stroke(); c.restore(); }
      if (t > 0.42) { const u = clamp((t - 0.42) / 0.3); c.beginPath(); c.ellipse(0, 0, A + 60 * out(u), B + 60 * out(u), 0, 0, 7); c.lineWidth = 5 * (1 - u); c.strokeStyle = `rgba(170,225,255,${(0.8 * (1 - u)).toFixed(3)})`; c.stroke(); } if (t > 0.5 && !told) { told = true; hide(''); done(); } return t < 0.72 ? undefined : false; }); setTimeout(() => { hide(''); done(); }, 1500 / V.SPEED); }); }
    const from = { x: (Math.random() - 0.5) * 70, y: side ? 44 : -44 }, cells = web(10, [0.12, 0.27, 0.48, 1]), R = 210;
    if (mode === 'hit') { sheet(p, 260, 280, (c, t) => { const wave = t * 3.0, fade = 1 - clamp((t - 0.3) / 0.35); if (fade <= 0) return false; c.beginPath(); c.ellipse(0, 0, A, B, 0, 0, 7); c.clip(); for (const q of cells) { const lit = Math.exp(-(((q.d - wave) / 0.14) ** 2)), on = wave > q.d ? Math.exp(-(wave - q.d) * 1.1) : 0; if (lit + on < 0.02) continue; path(c, q.poly.map(([x, y]) => [from.x + x * R, from.y + y * R])); c.fillStyle = color(false, (0.5 * lit * fade).toFixed(3)); c.fill(); c.lineWidth = 1 + 2 * on; c.strokeStyle = `rgba(240,252,255,${(0.95 * on * fade).toFixed(3)})`; c.stroke(); }
      const u = clamp(t / 0.5); c.beginPath(); c.arc(from.x, from.y, 200 * out(u), 0, 7); c.lineWidth = 7 * (1 - u) + 1; c.strokeStyle = `rgba(120,240,255,${(0.85 * (1 - u)).toFixed(3)})`; c.stroke(); const g = c.createRadialGradient(from.x, from.y, 0, from.x, from.y, 40); g.addColorStop(0, `rgba(255,255,255,${clamp(1 - t * 5)})`); g.addColorStop(1, 'rgba(150,220,255,0)'); c.fillStyle = g; c.fillRect(-130, -140, 260, 280); }); return Promise.resolve(); }
    sheet(p, 640, 640, (c, t) => { const h = Math.max(0, t - 0.09); if (h > 0.85) return false; const u = h / 0.85; for (const q of shell) { const e = out(u) * (110 + 150 * q.r) * (0.5 + q.d), m = [q.x * A, q.y * B], o = 1 - inn(u); c.save(); c.translate(Math.cos(q.a) * e, Math.sin(q.a) * e + 150 * u * u); c.translate(...m); c.rotate((q.r - 0.5) * 9 * out(u)); const z = 1 - 0.45 * u; c.scale(z * (1 - 0.6 * Math.abs(Math.sin(u * 7 + q.r * 6))), z); c.translate(-m[0], -m[1]); path(c, q.poly.map(([x, y]) => [x * A, y * B])); const f = Math.exp(-t * 14); c.fillStyle = color(torn, ((0.28 + 0.6 * f) * o).toFixed(3)); c.fill(); c.lineWidth = 1.5 + 2 * f; c.strokeStyle = `rgba(245,252,255,${(0.9 * o).toFixed(3)})`; c.stroke(); c.restore(); }
      if (t < 0.4) { const r = out(t / 0.4); c.beginPath(); c.ellipse(0, 0, A + 130 * r, B + 130 * r, 0, 0, 7); c.lineWidth = 9 * (1 - r) + 1; c.strokeStyle = color(torn, (0.9 * (1 - r)).toFixed(3)); c.stroke(); } }); return Promise.resolve();
  }

  // ---------- World Slash: the table itself comes apart along the line, and closes again ----------
  let table = null; const tableArt = () => { const u = (getComputedStyle($('#bg')).backgroundImage.match(/url\("?([^")]+)/) || [])[1]; if (!u) return null; if (!table || table.src !== u) { table = new Image(); table.src = u; } return table.complete && table.naturalWidth ? table : null; };
  function tear(p, dir) {
    tableArt(); if (calm()) return; const HALF = 560, N = 30, ux = Math.cos(dir), uy = Math.sin(dir), nx = -uy, ny = ux, rnd = Math.random; let z = 0;
    const mid = Array.from({ length: N + 1 }, (_, i) => { const s = (i / N) * 2 - 1; z = z * 0.45 + (rnd() - 0.5) * 24; return { s, l: s * HALF, z, w: Math.pow(Math.max(0, 1 - Math.abs(s) ** 1.7), 0.8), a: 0.75 + rnd() * 0.5, b: 0.75 + rnd() * 0.5 }; }), P = (m, off) => [ux * m.l + nx * (m.z + off), uy * m.l + ny * (m.z + off)];
    const slabs = []; for (const side of [-1, 1]) for (let i = 2; i < N - 2;) { const n = 2 + ((rnd() * 2.4) | 0), j = Math.min(N - 1, i + n), w = (mid[i].w + mid[j].w) / 2, inner = mid.slice(i, j + 1), H = (34 + rnd() * 62) * w + 8; slabs.push({ side, inner, outer: inner.map((m, k) => ({ m, off: H * (0.7 + rnd() * 0.6) * (k === 0 || k === inner.length - 1 ? 0.72 : 1), slip: (rnd() - 0.5) * 26 })).reverse(), lift: (26 + rnd() * 44) * w, turn: (rnd() - 0.5) * 0.5, up: rnd() }); i = j; }
    const chips = Array.from({ length: 16 }, () => { const s = (rnd() * 2 - 1) * 0.8, side = rnd() < 0.5 ? -1 : 1; return { s, side, r: 7 + rnd() * 15, far: 70 + rnd() * 110, spin: (rnd() - 0.5) * 7, a: rnd() * 6 }; });
    sheet(p, 1240, 1000, (c, t) => {
      if (t > TEAR) return false; const { draw, open, line } = tearAt(t), W = 30, art = tableArt(), shown = mid.filter((m) => Math.abs(m.s) <= draw + 0.001); if (shown.length < 2) return;
      const seam = (off) => { c.beginPath(); shown.forEach((m, i) => { const q = P(m, off(m)); c[i ? 'lineTo' : 'moveTo'](q[0], q[1]); }); };
      if (open > 0.01) {
        for (const [w, o] of [[150, 0.10], [90, 0.14]]) { seam(() => 0); c.lineWidth = w * open; c.lineJoin = 'round'; c.strokeStyle = `rgba(255,30,60,${o * clamp(open)})`; c.stroke(); }
        const top = mid.map((m) => P(m, -W * m.w * m.a * open)), low = mid.map((m) => P(m, W * m.w * m.b * open)); path(c, [...top, ...low.slice().reverse()]); c.fillStyle = '#030006'; c.fill(); c.save(); c.clip(); // nothing is behind the world; only folds of red far down
        for (let k = 0; k < 6; k++) { const q = (k / 5) * 2 - 1; c.beginPath(); mid.forEach((m, i) => { const o = P(m, (q * W * 0.95 + 5 * Math.sin(m.l * 0.022 + t * 5 + k * 1.7)) * m.w * open); c[i ? 'lineTo' : 'moveTo'](o[0], o[1]); }); c.lineWidth = 2 + 5 * Math.abs(q); c.strokeStyle = `rgba(${150 + 90 * Math.abs(q)},${10 + 30 * Math.abs(q)},${40 + 30 * Math.abs(q)},${(0.12 + 0.5 * Math.abs(q)).toFixed(2)})`; c.stroke(); } c.restore();
        for (const b of slabs) { const cx = b.inner[b.inner.length >> 1], m = P(cx, b.side * 30), lift = b.side * b.lift * open, poly = [...b.inner.map((q) => P(q, b.side * W * q.w * (b.side < 0 ? q.a : q.b) * open)), ...b.outer.map((o) => { const q = P(o.m, b.side * (W * o.m.w * open + o.off)); return [q[0] + ux * o.slip, q[1] + uy * o.slip]; })];
          c.save(); c.translate(nx * lift + m[0], ny * lift + m[1] - 10 * open * b.up); c.rotate(b.turn * open); c.scale(1 + 0.07 * open, 1 + 0.07 * open); c.translate(-m[0], -m[1]); c.globalAlpha = clamp(open * 1.6);
          c.save(); c.translate(4, 9); path(c, poly); c.fillStyle = 'rgba(0,0,0,.38)'; c.fill(); c.restore(); path(c, poly); c.save(); c.clip(); if (art) c.drawImage(art, -p.x, -p.y, 1600, 900); else { c.fillStyle = '#5a3a34'; c.fill(); } c.fillStyle = b.up > 0.5 ? 'rgba(255,70,90,.22)' : 'rgba(40,0,14,.42)'; c.fill(); c.restore(); c.lineJoin = 'round'; c.lineWidth = 2; c.strokeStyle = 'rgba(255,205,210,.85)'; c.stroke(); c.restore(); }
        for (const q of chips) { const m = { l: q.s * HALF, z: 0 }, o = P(m, q.side * q.far * open), k = clamp(open); c.save(); c.translate(o[0], o[1]); c.rotate(q.a + q.spin * t); path(c, [[-q.r, -q.r * 0.3], [q.r * 0.9, -q.r * 0.5], [q.r * 0.4, q.r * 0.6]]); c.fillStyle = `rgba(255,90,110,${0.55 * k})`; c.fill(); c.lineWidth = 1.2; c.strokeStyle = `rgba(255,225,228,${0.9 * k})`; c.stroke(); c.restore(); }
      }
      if (line > 0) { const o = line * (1 - 0.75 * clamp(open)); for (const [w, s] of [[11, `rgba(255,30,60,${0.35 * o})`], [4, `rgba(255,120,140,${0.7 * o})`], [1.7, `rgba(255,255,255,${o})`]]) { seam(() => 0); c.lineWidth = w * (0.5 + 0.5 * line); c.lineJoin = 'miter'; c.strokeStyle = s; c.stroke(); } }
    }, V.COMPACT_ON ? 0.75 : 1);
  }
  return { glass: { pane, orb, tear, dress } };
}

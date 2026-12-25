// Damage numbers. Two ideas: a number is MADE OF what hit (burning coal, ice, cut steel, stone, lightning...), and it WEIGHS what it says
// (1-2 hops, 5+ is slammed down, 8+ falls from above and cracks the board). A number is drawn once on a small canvas per look and size, and
// from then on only moved. What breaks is drawn on that number's one canvas while the pieces fly (pieces), a few copies of the finished picture per frame.
export const LOOKS = ['fire', 'ice', 'lightning', 'shadow', 'holy', 'wind', 'poison', 'arcane', 'bullet', 'steel', 'stone'];
const OF_STYLE = { fire: 'fire', ice: 'ice', lightning: 'lightning', shadow: 'shadow', holy: 'holy', heal: 'poison', poison: 'poison', arrow: 'wind', wind: 'wind', bullet: 'bullet', arcane: 'arcane' };
// cut: a blade did it. An element keeps its own material and only falls apart along the cut
export const lookOf = (style, cut) => OF_STYLE[style] || (cut ? 'steel' : 'stone');
export const weightOf = (amt) => (amt >= 8 ? 3 : amt >= 5 ? 2 : amt >= 3 ? 1 : 0);
// Where the n-th thing said about one unit within a moment stands: above the last one, by the height of that one, a little to the side in turns
export function stackStep(prev, size, k = 1) { return prev ? { y: prev.y + Math.max(46, (prev.size * 0.42 + size * 0.36)) * k, x: (prev.x > 0 ? -1 : 1) * 16 * k, size } : { y: 0, x: 0, size }; }
export const sizeOfNumber = (amt) => [62, 74, 92, 116][weightOf(amt)] + (amt >= 8 ? Math.min(22, (amt - 8) * 3) : 0);

const FONT = "'Arial Black','Segoe UI Black',Impact,system-ui,'Noto Sans Thai',sans-serif";
const rng = (s) => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
const grad = (c, y0, y1, ...st) => { const g = c.createLinearGradient(0, y0, 0, y1); st.forEach(([o, k]) => g.addColorStop(o, k)); return g; };
function cracks(c, R, w, h, n, col, lw, seg = 5, jag = 0.16) { c.strokeStyle = col; c.lineJoin = 'round'; for (let i = 0; i < n; i++) { let x = R() * w, y = R() * h, a = R() * 6.28; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < seg; k++) { a += (R() - 0.5) * 1.7; x += Math.cos(a) * h * jag; y += Math.sin(a) * h * jag; c.lineTo(x, y); } c.lineWidth = lw * (0.5 + R()); c.stroke(); } }
const blobs = (c, R, w, h, n, col, r) => { c.fillStyle = col; for (let i = 0; i < n; i++) { c.beginPath(); c.arc(R() * w, R() * h, r * (0.4 + R()), 0, 6.3); c.fill(); } };
// edge: the dark line that keeps it readable on any board · rim: the lit line inside it · body(c, R, w, h, s): what it is made of, painted only inside the figures
const MAT = {
  fire: { edge: '#160401', rim: '#ffe0a0', glow: '#ff5a10', body(c, R, w, h, s) { c.fillStyle = grad(c, 0, h, [0, '#8a1e06'], [0.4, '#d8400a'], [0.75, '#ff8a1a'], [1, '#ffd95a']); c.fillRect(0, 0, w, h); blobs(c, R, w, h * 0.75, 20, '#2a0a0440', s * 0.13); cracks(c, R, w, h, 9, '#ffcf4a', s * 0.05); cracks(c, R, w, h, 6, '#fff6c8', s * 0.025); } },
  ice: { edge: '#06264a', rim: '#ffffff', glow: '#6fd4ff', body(c, R, w, h, s) { c.fillStyle = grad(c, 0, h, [0, '#f4fdff'], [0.5, '#8edcff'], [1, '#2f8ee6']); c.fillRect(0, 0, w, h); for (let i = 0; i < 22; i++) { const x = R() * w, y = R() * h, q = s * (0.12 + R() * 0.24); c.beginPath(); c.moveTo(x, y); c.lineTo(x + q * (R() - 0.2) * 2, y - q); c.lineTo(x + q * 1.1, y + q * (R() - 0.4)); c.closePath(); c.fillStyle = R() < 0.55 ? '#ffffff66' : '#1c6fd055'; c.fill(); } cracks(c, R, w, h, 6, '#ffffffcc', s * 0.022, 4, 0.22); } },
  lightning: { edge: '#0d0b3a', rim: '#fff27a', glow: '#8f9dff', body(c, R, w, h, s) { c.fillStyle = grad(c, 0, h, [0, '#ffffff'], [0.45, '#fff69a'], [1, '#ffc21a']); c.fillRect(0, 0, w, h); cracks(c, R, w, h, 6, '#5a66ff', s * 0.05, 6, 0.2); cracks(c, R, w, h, 6, '#ffffff', s * 0.03, 6, 0.2); } },
  shadow: { edge: '#07020f', rim: '#ead2ff', glow: '#7a2cff', body(c, R, w, h, s) { c.fillStyle = grad(c, 0, h, [0, '#d9b8ff'], [0.4, '#8a3cf0'], [1, '#34107a']); c.fillRect(0, 0, w, h); blobs(c, R, w, h, 22, '#0b021a55', s * 0.16); blobs(c, R, w, h * 0.5, 10, '#e6ccff33', s * 0.09); } },
  holy: { edge: '#3d1d02', rim: '#fffbe0', glow: '#ffd45a', body(c, R, w, h, s) { c.fillStyle = grad(c, 0, h, [0, '#fffbe6'], [0.38, '#ffd65a'], [0.52, '#a8620c'], [0.6, '#ffe28a'], [1, '#d98a12']); c.fillRect(0, 0, w, h); c.save(); c.rotate(-0.5); c.fillStyle = '#ffffff8c'; c.fillRect(-h, h * 0.55, w * 3, s * 0.07); c.fillRect(-h, h * 0.72, w * 3, s * 0.03); c.restore(); } },
  wind: { edge: '#04281a', rim: '#eafff2', glow: '#4fe6a0', slant: -0.22, body(c, R, w, h, s) { c.fillStyle = grad(c, 0, h, [0, '#f2fff4'], [0.5, '#86f0b0'], [1, '#1c9a68']); c.fillRect(0, 0, w, h); c.strokeStyle = '#ffffffb0'; for (let i = 0; i < 7; i++) { const y = h * (0.1 + i * 0.14); c.lineWidth = s * (0.02 + R() * 0.035); c.beginPath(); c.moveTo(-5, y); c.bezierCurveTo(w * 0.3, y - s * 0.22, w * 0.6, y + s * 0.22, w + 5, y - s * 0.05); c.stroke(); } } },
  poison: { edge: '#0b2204', rim: '#d9ff7a', glow: '#7be02a', drip: true, body(c, R, w, h, s) { c.fillStyle = grad(c, 0, h, [0, '#eaff8a'], [0.5, '#7fd424'], [1, '#2a7a10']); c.fillRect(0, 0, w, h); blobs(c, R, w, h, 15, '#f4ffb066', s * 0.07); blobs(c, R, w, h, 12, '#1e5a0a66', s * 0.08); } },
  arcane: { edge: '#16063a', rim: '#ffd9ff', glow: '#b06aff', body(c, R, w, h, s) { const g = c.createLinearGradient(0, 0, w, h); [['0', '#8fe0ff'], ['.4', '#a884ff'], ['.7', '#ff8ae0'], ['1', '#ffd08a']].forEach(([o, k]) => g.addColorStop(+o, k)); c.fillStyle = g; c.fillRect(0, 0, w, h); for (let i = 0; i < 12; i++) { const x = R() * w, y = R() * h, q = s * (0.04 + R() * 0.07); c.fillStyle = '#ffffffd8'; c.beginPath(); c.moveTo(x, y - q * 2); c.lineTo(x + q * 0.4, y); c.lineTo(x, y + q * 2); c.lineTo(x - q * 0.4, y); c.fill(); } } },
  bullet: { edge: '#16100a', rim: '#ffe0a8', glow: '#ff9a3a', body(c, R, w, h, s) { c.fillStyle = grad(c, 0, h, [0, '#f0ddb8'], [0.4, '#c9994e'], [0.55, '#8a5a22'], [1, '#d8a85a']); c.fillRect(0, 0, w, h); for (let i = 0; i < 5; i++) { const x = w * (0.12 + R() * 0.76), y = h * (0.2 + R() * 0.6), q = s * 0.062; c.save(); c.translate(x, y); cracks(c, R, 1, s * 0.6, 4, '#2a1605', s * 0.02, 3, 0.2); c.fillStyle = '#fff0cc'; c.beginPath(); c.arc(0, 0, q * 1.45, 0, 6.3); c.fill(); c.fillStyle = '#120a04'; c.beginPath(); c.arc(0, 0, q, 0, 6.3); c.fill(); c.restore(); } } },
  steel: { edge: '#0a0d16', rim: '#ffffff', glow: '#ff3b3b', slant: -0.14, body(c, R, w, h, s) { c.fillStyle = grad(c, 0, h, [0, '#ffffff'], [0.42, '#d4deee'], [0.5, '#6f7f9c'], [0.56, '#eef4ff'], [1, '#9fb0cc']); c.fillRect(0, 0, w, h); c.strokeStyle = '#51607c55'; c.lineWidth = s * 0.012; for (let i = 0; i < 14; i++) { const y = R() * h; c.beginPath(); c.moveTo(0, y); c.lineTo(w, y - s * 0.1); c.stroke(); } } },
  stone: { edge: '#4a0707', rim: '#ffffff', glow: '#ff3a1c', body(c, R, w, h, s) { c.fillStyle = grad(c, 0, h, [0, '#ffffff'], [0.5, '#ddd6cd'], [1, '#a39488']); c.fillRect(0, 0, w, h); blobs(c, R, w, h, 24, '#6b5f5638', s * 0.07); blobs(c, R, w, h, 16, '#fffaf055', s * 0.05); cracks(c, R, w, h, 7, '#5a1008', s * 0.034, 4, 0.18); } }
};
const cache = new Map();
// the finished picture of a number: { cv, w, h } in stage units (the canvas itself is sharper)
export function numberArt(text, look, size, res = 2, doc = document) {
  const key = `${text}|${look}|${size}|${res.toFixed(2)}`, hit = cache.get(key); if (hit) return hit;
  const m = MAT[look] || MAT.stone, mk = (w, h) => { const c = doc.createElement('canvas'); c.width = Math.ceil(w * res); c.height = Math.ceil(h * res); const x = c.getContext('2d'); x.scale(res, res); return [c, x]; };
  const [, probe] = mk(4, 4), font = `900 ${size}px ${FONT}`; probe.font = font; const tw = probe.measureText(text).width, pad = size * 0.36, w = tw + pad * 2, h = size * 1.05 + pad * 2, bx = pad, by = h / 2 + size * 0.03, R = rng(text.length * 977 + text.charCodeAt(0) * 131 + look.length * 17 + 5);
  const put = (c, fn) => { c.save(); c.font = font; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.miterLimit = 2; if (m.slant) c.transform(1, 0, m.slant, 1, -m.slant * by, 0); fn(c); c.restore(); };
  const [body, b] = mk(w, h); put(b, (c) => { c.fillText(text, bx, by); }); if (m.drip) { for (let i = 0; i < 4; i++) { const x = bx + tw * (0.12 + i * 0.25), l = size * (0.10 + R() * 0.20); b.beginPath(); b.roundRect ? b.roundRect(x, by + size * 0.24, size * 0.085, l, size * 0.045) : b.rect(x, by + size * 0.24, size * 0.085, l); b.fill(); } }
  b.globalCompositeOperation = 'source-atop'; b.save(); b.translate(bx - pad * 0.3, by - size * 0.42); m.body(b, R, tw + pad * 0.6, size * 0.84, size); b.restore();
  put(b, (c) => { c.globalCompositeOperation = 'source-atop'; c.lineWidth = size * 0.055; c.strokeStyle = m.rim; c.strokeText(text, bx, by); }); // the lit edge, inside the figure
  const [cv, c] = mk(w, h); put(c, (x) => { x.shadowColor = m.glow; x.shadowBlur = size * 0.22 * res; x.lineWidth = size * 0.185; x.strokeStyle = m.edge; x.strokeText(text, bx, by); x.shadowBlur = 0; x.strokeText(text, bx, by + size * 0.045); });
  c.setTransform(1, 0, 0, 1, 0, 0); if (m.drip) { c.save(); c.shadowColor = m.edge; c.shadowBlur = size * 0.05 * res; c.drawImage(body, 0, 0); c.restore(); } c.drawImage(body, 0, 0);
  const art = { cv, w, h }; if (cache.size > 90) cache.delete(cache.keys().next().value); cache.set(key, art); return art;
}

// The pieces of a number, in parts of its width and height. They are drawn on ONE canvas (drawPieces): seven units hit at once are seven canvases, not forty-nine
const SHARDS = [[[0, 0], [.42, 0], [.33, .46], [0, .58]], [[.42, 0], [.74, 0], [.66, .38], [.33, .46]], [[.74, 0], [1, 0], [1, .44], [.66, .38]], [[0, .58], [.33, .46], [.45, 1], [0, 1]], [[.33, .46], [.66, .38], [.72, 1], [.45, 1]], [[.66, .38], [1, .44], [1, 1], [.72, 1]]];
const CUT = [[[0, 0], [1, 0], [1, .34], [0, .66]], [[0, .66], [1, .34], [1, 1], [0, 1]]];
const EASE = { in: (u) => u * u * u, out: (u) => 1 - (1 - u) * (1 - u), line: (u) => u };
/** Where a piece is at u (0 .. 1): keys = [[offset, x, y, degrees, opacity, ease to the next], ...] */
export function pieceAt(keys, u) { let k = 0; while (k < keys.length - 2 && u >= keys[k + 1][0]) k++; const a = keys[k], b = keys[k + 1], v = EASE[a[5] || 'line'](Math.min(1, Math.max(0, (u - a[0]) / (b[0] - a[0] || 1)))); return [1, 2, 3, 4].map((i) => a[i] + (b[i] - a[i]) * v); }
// at: where · opts: { amt, look, cut, speed, res, calm, slam(p, k) } . Returns the element (already playing); it removes itself
export function damageNumber(parent, at, text, { amt = 1, look = 'stone', cut = false, speed = 1, res = 2, calm = false, slam = null, tilt = null, k = 1, stay = 0 } = {}) { // stay: ms it can be read longer
  // k: bigger on a phone, where the whole board is small
  const W = weightOf(amt), size = Math.round(sizeOfNumber(amt) * (W === 3 ? Math.sqrt(k) : k)), art = numberArt(text, look, size, res), T = [1000, 1100, 1250, 1600][W] + stay, ms = (x) => x / speed, el = document.createElement('div'), box = document.createElement('div');
  el.className = `float dmg num-${look} w${W}`; el.setAttribute('aria-label', text); el.style.cssText = `left:${at.x}px;top:${at.y}px;width:${art.w}px;height:${art.h}px;margin:${-art.h / 2}px 0 0 ${-art.w / 2}px`; box.className = 'num'; el.appendChild(box); parent.appendChild(el);
  const layer = () => { const c = document.createElement('canvas'); c.width = art.cv.width; c.height = art.cv.height; c.getContext('2d').drawImage(art.cv, 0, 0); c.style.cssText = `position:absolute;inset:0;width:100%;height:100%`; box.appendChild(c); return c; };
  // whole until `from` ms, then the pieces fly: one canvas with room around the number, redrawn only while they move
  const pieces = (list, from, len) => {
    const PX = 70, PY = 96, R = art.cv.width / art.w, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = Math.ceil((art.w + PX * 2) * R); c.height = Math.ceil((art.h + PY * 2) * R); c.style.cssText = `position:absolute;left:${-PX}px;top:${-PY}px;width:${art.w + PX * 2}px;height:${art.h + PY * 2}px`; box.appendChild(c); x.drawImage(art.cv, PX * R, PY * R);
    const t0 = performance.now(); const step = () => { if (!el.isConnected) return; const u = (performance.now() - t0 - ms(from)) / ms(len); if (u < 0) { setTimeout(() => requestAnimationFrame(step), Math.max(0, -u * ms(len) - 20)); return; }
      x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); if (u >= 1) return;
      for (const p of list) { const [dx, dy, a, o] = pieceAt(p.keys, u); if (o <= 0.01) continue; x.setTransform(R, 0, 0, R, (PX + art.w / 2 + dx) * R, (PY + art.h / 2 + dy) * R); x.rotate((a * Math.PI) / 180); x.globalAlpha = o; x.save(); x.beginPath(); p.shape.forEach(([q, w], i) => x[i ? 'lineTo' : 'moveTo']((q - 0.5) * art.w, (w - 0.5) * art.h)); x.closePath(); x.clip(); x.drawImage(art.cv, -art.w / 2, -art.h / 2, art.w, art.h); x.restore(); }
      requestAnimationFrame(step); }; step();
  };
  const run = (n, kf, t, o = {}) => n.animate(kf, { duration: ms(t), fill: 'both', ...o, ...(o.delay ? { delay: ms(o.delay) } : {}) }), gone = () => { el.remove(); }; setTimeout(gone, ms(T) + 80);
  if (calm || !el.animate) { layer(); run(el, [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }], T); return el; }
  const tl = tilt === null ? (Math.random() - 0.5) * [10, 8, 9, 6][W] : tilt, r = (d) => `rotate(${(tl + d).toFixed(1)}deg)`, side = tl < 0 ? -1 : 1, OUT = 'cubic-bezier(.15,.8,.3,1)', IN = 'cubic-bezier(.6,0,.95,.5)';
  // ---- how it arrives: its weight ----
  if (W === 0) run(box, [{ transform: `translateY(6px) scale(.3) ${r(0)}`, opacity: 0 }, { transform: `translate(${side * 5}px,-26px) scale(1.12) ${r(0)}`, opacity: 1, offset: 0.36, easing: 'cubic-bezier(.4,0,.9,.6)' }, { transform: `translate(${side * 9}px,0) scale(1.1,.86) ${r(0)}`, offset: 0.66, easing: OUT }, { transform: `translate(${side * 12}px,-9px) scale(1) ${r(0)}`, offset: 0.84, easing: 'ease-in' }, { transform: `translate(${side * 14}px,0) scale(1) ${r(0)}`, opacity: 1 }], 430);
  else if (W === 1) run(box, [{ transform: `scale(2.3) ${r(-6 * side)}`, opacity: 0, easing: IN }, { transform: `scale(.84) ${r(0)}`, opacity: 1, offset: 0.38, easing: OUT }, { transform: `scale(1.08) ${r(0)}`, offset: 0.66 }, { transform: `scale(1) ${r(0)}`, opacity: 1 }], 300);
  else { // slammed down; the heaviest falls from above the board
    const H = W === 3 ? 260 : 90, S = W === 3 ? 3.1 : 2.4, D = W === 3 ? 210 : 150, hit = D / 430;
    run(box, [{ transform: `translateY(${-H}px) scale(${S}) ${r(-9 * side)}`, opacity: 0, easing: IN }, { transform: `translateY(${-H * 0.7}px) scale(${S * 0.92}) ${r(-8 * side)}`, opacity: 1, offset: hit * 0.35, easing: IN }, { transform: `translateY(7px) scale(1.24,.66) ${r(0)}`, opacity: 1, offset: hit, easing: OUT }, { transform: `translateY(-9px) scale(.95,1.10) ${r(0)}`, offset: hit + 0.19 }, { transform: `translateY(2px) scale(1.03,.97) ${r(0)}`, offset: hit + 0.34 }, { transform: `translateY(0) scale(1) ${r(0)}`, opacity: 1 }], 430);
    if (slam) setTimeout(() => slam(at, W), ms(D));
  }
  // ---- how it leaves: what it is made of ----
  const X = (T - stay) * 0.66 + stay, L = T - X, split = cut || look === 'steel';
  if (split) { // cut in two shortly after it lands, held together for a moment by nothing
    const D = [300, 260, 420, 460][W] + stay, line = document.createElement('i'); line.className = 'num-cut'; line.style.rotate = `${(-Math.atan2(art.h * 0.32, art.w) * 57.3).toFixed(1)}deg`; box.appendChild(line); run(line, [{ transform: 'scaleX(0)', opacity: 1 }, { transform: 'scaleX(1)', opacity: 1, offset: 0.35 }, { transform: 'scaleX(1) scaleY(.1)', opacity: 0 }], 260, { delay: D });
pieces(CUT.map((shape, i) => { const s = i ? 1 : -1; return { shape, keys: [[0, 0, 0, 0, 1, 'out'], [0.12, -s * 5, s * 2, 0, 1, 'out'], [0.55, -s * 8, s * 3, 0, 1, 'in'], [1, -s * 30, i ? 62 : 18, -s * 13, 0]] }; }), D + 60, T - D - 60); return el;
  }
  if (look === 'ice' || look === 'stone' || look === 'bullet') { // breaks into pieces that fall
    pieces(SHARDS.map((shape, i) => { const dx = ((i % 3) - 1) * (26 + (i * 7) % 11) + (i > 2 ? 6 : -4), up = i < 3 ? -16 : -5; return { shape, keys: [[0, 0, 0, 0, 1, 'out'], [0.3, dx * 0.45, up, dx * 0.4, 1, 'in'], [1, dx * 1.25, 78 + (i * 13) % 24, dx * 2, 0]] }; }), X, L); return el;
  }
  const c = layer();
  if (look === 'fire') { // burns up from below: flakes of it fly away
    c.style.clipPath = 'none'; run(c, [{ clipPath: 'inset(0 0 0 0)', opacity: 1, transform: 'none' }, { clipPath: 'inset(0 0 45% 0)', opacity: 1, transform: 'translateY(-10px)', offset: 0.6 }, { clipPath: 'inset(0 0 100% 0)', opacity: 0.2, transform: 'translateY(-22px)' }], L, { delay: X });
    const hot = document.createElement('i'); hot.className = 'num-ember'; box.appendChild(hot); run(hot, [{ transform: `translateY(${art.h * 0.86}px) scaleX(.5)`, opacity: 0 }, { transform: `translateY(${art.h * 0.7}px) scaleX(1)`, opacity: 1, offset: 0.2 }, { transform: `translateY(${art.h * 0.08}px) scaleX(.7)`, opacity: 0 }], L, { delay: X });
    for (let i = 0; i < 6; i++) { const f = document.createElement('i'); f.className = 'num-ash'; f.style.left = `${14 + i * 14}%`; f.style.top = `${66 - (i * 17) % 40}%`; box.appendChild(f); run(f, [{ transform: 'none', opacity: 0 }, { opacity: 1, offset: 0.2 }, { transform: `translate(${((i * 29) % 40) - 20}px,${-58 - (i * 23) % 40}px) rotate(${i * 80}deg) scale(.3)`, opacity: 0 }], L, { delay: X * 0.8 + i * 40 }); }
  } else if (look === 'lightning') run(c, [1, 0.15, 1, 1, 0.3, 1, 1, 0, 0.9, 0].map((o, i, a) => ({ opacity: o, offset: [0, 0.05, 0.1, 0.55, 0.58, 0.61, 0.84, 0.87, 0.92, 1][i], transform: i > 6 ? `translateX(${i % 2 ? 7 : -7}px) skewX(${i % 2 ? 9 : -9}deg)` : 'none', easing: 'steps(1)' })), T - 120, { delay: 120 });
  else if (look === 'shadow') { c.style.transformOrigin = '50% 90%'; run(c, [{ transform: 'none', opacity: 1 }, { transform: 'scale(1.06,1.18)', opacity: 0.85, offset: 0.35 }, { transform: 'scale(.55,2.1) skewX(-9deg)', opacity: 0 }], L, { delay: X, easing: 'ease-in' }); const g = layer(); g.style.transformOrigin = '50% 90%'; run(g, [{ transform: 'none', opacity: 0 }, { transform: 'translateX(-7px) scale(1.05,1.12)', opacity: 0.4, offset: 0.4 }, { transform: 'translateX(-20px) scale(.6,1.8) skewX(12deg)', opacity: 0 }], L, { delay: X * 0.9 }); }
  else if (look === 'holy') { const s = document.createElement('i'); s.className = 'num-shine'; box.appendChild(s); run(s, [{ transform: 'rotate(0) scale(.3)', opacity: 0 }, { transform: 'rotate(40deg) scale(1)', opacity: 0.9, offset: 0.25 }, { transform: 'rotate(110deg) scale(1.15)', opacity: 0 }], T); run(c, [{ transform: 'none', opacity: 1 }, { transform: 'translateY(-46px) scaleX(.08)', opacity: 0 }], L, { delay: X, easing: 'ease-in' }); }
  else if (look === 'wind') run(c, [{ transform: 'none', opacity: 1 }, { transform: 'translateX(-9px) skewX(6deg)', opacity: 1, offset: 0.25, easing: IN }, { transform: 'translateX(120px) skewX(-34deg) scaleX(1.35)', opacity: 0 }], L, { delay: X });
  else if (look === 'poison') { c.style.transformOrigin = '50% 85%'; run(c, [{ transform: 'none', opacity: 1 }, { transform: 'translateY(8px) scale(1.06,.9)', opacity: 1, offset: 0.35 }, { transform: 'translateY(34px) scale(1.42,.22)', opacity: 0 }], L, { delay: X, easing: 'ease-in' }); }
  else run(c, [{ transform: 'none', opacity: 1 }, { transform: 'scale(1.12) rotate(4deg)', opacity: 1, offset: 0.3 }, { transform: 'scale(.1) rotate(-90deg)', opacity: 0 }], L, { delay: X, easing: 'ease-in' }); // arcane: folds into a point
  return el;
}

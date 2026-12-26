// Windfury: torrents of wind that sweep across the portrait (a minion's also onto its frame), two at a time at most. Each is one straight, soft, see-through band along a line the
// user drew: it shoots from the left rim to the right one, stays a moment, then its tail follows. The picture behind it is bent a little and light breaks at its edges.
// (Not thin hard strokes, those looked like cat scratches; not curling ribbons, those looked like worms.)
// One loop draws every `.m-wind` canvas at 30 frames a second, from the clock alone: a redraw of the board never makes the wind jump.
import { arch } from '../heroSlot.js';
const PAD = 28, RES = 1.6, GO = .36, STAY = .46, NEXT = .72, OUT = 13;            // seconds: to cross, to stay, between two starts (GO + STAY + GO stays below 2 x NEXT: never a third one)
// x1 y1 x2 y2 in half widths of the portrait from its middle, then how thick
const LINES = [[-.93, -.27, .83, -.52, 1], [-.19, -.95, .94, .15, .8], [-.45, .87, .97, .13, .9], [-.89, .35, .69, .65, 1], [-.65, -.72, .96, -.21, .85], [-.97, .07, .75, -.69, 1],
  [-.95, -.02, .69, .73, .9], [-.97, .08, .59, -.77, .8], [-.81, -.55, .86, .46, 1], [-.64, .75, .99, -.01, .85], [-.62, -.73, .21, .93, .8]];
const seen = new WeakMap(), H = 34; let brush = null, layer = null;

// The band cut across: soft white, a breath of red on one side and of blue on the other, a faint shade outside so that it shows on pale pictures too
function brushOf() {
  if (brush) return brush; brush = document.createElement('canvas'); brush.width = 1; brush.height = 128; const c = brush.getContext('2d');
  const G = (y, m, d, p = 2) => Math.exp(-(Math.abs((y - m) / d) ** p));
  for (let i = 0; i < 128; i++) { const y = (i - 63.5) / 64, parts = [[252, 254, 255, .54 * G(y, 0, .42, 2.3)], [255, 120, 150, .13 * G(y, -.5, .16)], [90, 150, 255, .17 * G(y, .5, .16)], [30, 52, 70, .12 * (G(y, -.72, .18) + G(y, .72, .18))]], sum = parts.reduce((n, q) => n + q[3], 0) || 1, mix = (k) => Math.round(parts.reduce((n, q) => n + q[k] * q[3], 0) / sum);
    c.fillStyle = `rgba(${mix(0)},${mix(1)},${mix(2)},${Math.min(1, sum).toFixed(3)})`; c.fillRect(0, i, 1, 1); }
  return brush;
}
function band(ctx, line, k, t, A, B, art, at0, clip) {
  const W = A / 46, w = H * .62 * line[4] * W; let x1 = line[0] * A, y1 = line[1] * B, x2 = line[2] * A, y2 = line[3] * B; const a = Math.atan2(y2 - y1, x2 - x1), ca = Math.cos(a), sa = Math.sin(a), L = Math.hypot(x2 - x1, y2 - y1) + 2 * OUT * W; x1 -= ca * OUT * W; y1 -= sa * OUT * W;
  const total = 2 * GO + STAY, s = k * total, head = Math.min(1, s / GO) * (L + 26), tail = Math.max(0, (s - GO - STAY) / GO) * (L + 26) - 26;
  layer ||= document.createElement('canvas'); const lw = Math.ceil((L + 2) * RES), lh = Math.ceil(w * RES); if (layer.width < lw) layer.width = lw; if (layer.height < lh) layer.height = lh; const l = layer.getContext('2d');
  const g = l.createLinearGradient(0, 0, L, 0), at = (x) => { const e = Math.min(x, L - x) / (17 * W), f = Math.min(1, Math.max(0, Math.min((head - x) / 26, (x - tail) / 26))); return Math.max(0, Math.min(1, e)) * f * (.84 + .16 * Math.sin(x * .11 - t * 16) * Math.sin(x * .043 - t * 9 + 1)); };
  for (let i = 0; i <= 20; i++) g.addColorStop(i / 20, `rgba(0,0,0,${at(i / 20 * L).toFixed(3)})`);
  const mask = (paint) => { l.setTransform(1, 0, 0, 1, 0, 0); l.globalCompositeOperation = 'source-over'; l.clearRect(0, 0, layer.width, layer.height); l.setTransform(RES, 0, 0, RES, 0, 0); paint(); l.setTransform(RES, 0, 0, RES, 0, 0); l.globalCompositeOperation = 'destination-in'; l.fillStyle = g; l.fillRect(0, 0, L, w); };
  const lay = () => { ctx.save(); ctx.translate(x1, y1); ctx.rotate(a); ctx.drawImage(layer, 0, 0, lw, lh, 0, -w / 2, lw / RES, lh / RES); ctx.restore(); };
  if (art) { // refraction: through the band the portrait is seen a little to the side
    const [dx, dy, dw, dh] = at0 || (() => { const r = Math.max(2 * A / art.naturalWidth, 2 * B / art.naturalHeight) * 1.04, W2 = art.naturalWidth * r, H2 = art.naturalHeight * r; return [-W2 / 2, -H2 / 2, W2, H2]; })();
    mask(() => { l.save(); l.beginPath(); l.rect(0, w * .26, L, w * .48); l.clip(); l.translate(0, w / 2); l.rotate(-a); l.translate(-x1 - sa * 3 * W, -y1 + ca * 3 * W); l.drawImage(art, dx, dy, dw, dh); l.restore(); });
    ctx.save(); if (clip) ctx.clip(clip); else { ctx.beginPath(); ctx.ellipse(0, 0, A, B, 0, 0, 7); ctx.clip(); } lay(); ctx.restore();
  }
  mask(() => l.drawImage(brushOf(), 0, 0, L, w)); ctx.save(); if (clip) ctx.clip(clip); lay(); ctx.restore(); // a minion's wind may lie on its painted frame; a Hero has none: it ends at the stone of the arch
}
function draw(cv, now) {
  let s = seen.get(cv);
  if (!s) { const f = cv.classList.contains('hero-wind') && cv.parentElement?.querySelector('.hero-frame'), A = f ? f.clientWidth / 2 : 46, B = f ? f.clientHeight / 2 : 61, host = cv.closest('.minion'); // a Hero: the arch of this board (heroSlot.js)
    cv.width = Math.round(2 * (A + PAD) * RES); cv.height = Math.round(2 * (B + PAD) * RES);
    s = { ctx: cv.getContext('2d'), A, B, clip: null, at0: null, off: ((+(host?.dataset.uid) || 0) % 7) * 2.9, art: host?.classList.contains('stealth') ? null : cv.parentElement?.querySelector(f ? '.hero-frame img' : '.m-body img') };
    if (f) { s.clip = new Path2D(); s.clip.addPath(new Path2D(arch(2 * A, 2 * B)), new DOMMatrix([1, 0, 0, 1, -A, -B])); if (s.art) s.at0 = [s.art.offsetLeft - A, s.art.offsetTop - B, s.art.offsetWidth, s.art.offsetHeight]; } seen.set(cv, s); }
  const { ctx, A, B } = s, t = now / 1000 + s.off, art = s.art?.complete && s.art.naturalWidth ? s.art : null, total = 2 * GO + STAY, n = Math.floor(t / NEXT);
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.setTransform(RES, 0, 0, RES, cv.width / 2, cv.height / 2);
  for (const i of [n - 1, n]) { const k = (t - i * NEXT) / total; if (i >= 0 && k < 1) band(ctx, LINES[i % LINES.length], k, t, A, B, art, s.at0, s.clip); }
}
let on = false, last = 0;
const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
function tick() {
  const all = document.querySelectorAll('.m-wind'); if (!all.length) { on = false; return; }
  const now = performance.now(), calm = still(); if (now - last > 30 || now < last) { last = now; for (const c of all) draw(c, calm ? 1000 * (NEXT + GO + .02) : now); }
  if (calm) { on = false; return; } requestAnimationFrame(tick);
}
/** Call after the board was drawn: starts the loop if some minion or hero has Windfury. It ends by itself when none is left. */
export function windUp() { if (!on && document.querySelector('.m-wind')) { on = true; last = 0; requestAnimationFrame(tick); } }

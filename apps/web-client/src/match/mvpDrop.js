// The Overlord card drop: two joys, one after the other. 1) the boss falls, a pillar of lava light, the black stone Overlord card turns over: "Overlord CARD DROP!".
// 2) only when the second roll says golden: everything has gone quiet and the button is already there, then the card trembles, gold light cracks
// the stone frame, one beat of silence, and the frame bursts to show the golden card. A normal drop never teases: it simply ends at (1).
// Self-contained (no match needed), so the ?demo=mvp page plays the very same scene.
import { L, esc, asset } from './shared.js';
import { SFX, mvpDropSfx } from './sound.js';
import { RO_MVP_CARD_DROP_RATE, MVP_GOLDEN_RATE } from '@shared/economy.js';

const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), clamp = (v) => Math.max(0, Math.min(1, v)), ease = (u) => 1 - (1 - clamp(u)) ** 3;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const T = { beam: 260, drop: 420, land: 1500, button: 2350, hush: 3500, charge: 1750, still: 210 }; // ms
const LAVA = { core: '#ffe2b0', mid: '#ff7a2a', deep: '#c4260a' }, GOLD = { core: '#fffbe6', mid: '#ffd25a', deep: '#c98412' };
const pct = () => `${+(RO_MVP_CARD_DROP_RATE * 100).toFixed(4)}%`, oneIn = () => Math.round(1 / (RO_MVP_CARD_DROP_RATE * MVP_GOLDEN_RATE)).toLocaleString('en-US');
const buzz = (p) => { try { navigator.vibrate && navigator.vibrate(p); } catch {} };

const CSS = `
#mvpDrop{--h:min(59vh,112vw);--h:min(59dvh,112vw);--fs:clamp(11px,2.5vh,22px);position:fixed;inset:0;z-index:620;overflow:hidden;background:#050308;color:#fff;touch-action:manipulation;user-select:none;-webkit-user-select:none;animation:mdIn .3s ease-out both}
#mvpDrop.out{animation:mdOut .36s ease-in forwards}@keyframes mdIn{from{opacity:0}}@keyframes mdOut{to{opacity:0}}
#mvpDrop .md-scene{position:absolute;inset:0;will-change:transform}#mvpDrop canvas.md-fx{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
#mvpDrop .md-bg{position:absolute;inset:-4%;background:radial-gradient(ellipse 60% 70% at 50% 54%,#3a1408 0%,#16080a 48%,#050308 100%);transition:opacity .5s}
#mvpDrop .md-bg.g{background:radial-gradient(ellipse 70% 80% at 50% 54%,#7a4a0c 0%,#2c1705 50%,#0a0503 100%);opacity:0;transition:opacity .25s}#mvpDrop.gold .md-bg.g{opacity:1}
#mvpDrop .md-slot{position:absolute;left:50%;top:50.5%;height:var(--h);width:calc(var(--h)*138/194);margin:calc(var(--h)/-2) 0 0 calc(var(--h)*-69/194);perspective:1100px}
#mvpDrop .md-tilt,#mvpDrop .md-flip,#mvpDrop .md-face{position:absolute;inset:0}#mvpDrop .md-flip{transform-style:preserve-3d;opacity:0}
#mvpDrop .md-face{backface-visibility:hidden;-webkit-backface-visibility:hidden}#mvpDrop .md-face.back{transform:rotateY(180deg);border-radius:6%;background:center/cover;box-shadow:0 0 0 2px #6b2a12,0 0 40px #ff5a1f}
#mvpDrop .md-goldcard{position:absolute;inset:0;opacity:0}
#mvpDrop .md-title{position:absolute;left:0;right:0;top:max(2.2vh,env(safe-area-inset-top));text-align:center;font:900 calc(var(--fs)*2.3)/1.12 var(--ui-title,'RO Card',Georgia,'Noto Sans Thai',serif);opacity:0;pointer-events:none}
#mvpDrop .md-title b{display:inline-block;padding:.08em .3em 0;font-weight:900;-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-fill-color:transparent;background-image:linear-gradient(180deg,#fff4dc 12%,#ffb35c 46%,#e2451a 80%,#8c1c08);filter:drop-shadow(0 2px 0 #2a0803) drop-shadow(0 0 14px #ff5a1fb0)}
#mvpDrop .md-title.g{font-size:calc(var(--fs)*3)}#mvpDrop .md-title.g b{background-image:linear-gradient(180deg,#fffef2 10%,#ffe68a 42%,#e9a321 74%,#8a560c);filter:drop-shadow(0 3px 0 #3a1f02) drop-shadow(0 0 20px #ffc23cc0)}
#mvpDrop .md-title small{display:block;font:700 max(12.5px,calc(var(--fs)*.78))/1.3 var(--ui-font,system-ui,'Noto Sans Thai',sans-serif);color:#e9c9a4;text-shadow:0 0 5px #000,0 1px 3px #000}#mvpDrop .md-title.g small{color:#fff3d0;text-shadow:0 0 6px #2a1500,0 0 3px #2a1500,0 1px 3px #2a1500}
#mvpDrop .md-foot{position:absolute;left:0;right:0;bottom:max(2vh,env(safe-area-inset-bottom));display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:14px;padding:0 14px;opacity:0}
#mvpDrop .md-note{text-align:right;font:700 max(12.5px,calc(var(--fs)*.76))/1.25 var(--ui-font,system-ui,'Noto Sans Thai',sans-serif);color:#cdeed2;text-shadow:0 1px 3px #000}
#mvpDrop .md-collect{cursor:pointer;min-height:44px;padding:0 34px;border-radius:12px;border:1.5px solid #ffe9b0;background:linear-gradient(180deg,#ffe08a,#d9912a);color:#3a1a00;font:900 max(15px,var(--fs))/1 var(--ui-title,'RO Card',Georgia,'Noto Sans Thai',serif);box-shadow:0 6px 16px #000a}
#mvpDrop .md-collect:active{transform:translateY(1px)}`;

// how the stone breaks: spokes run outwards from a blow that comes from inside, crooked rings join them. The spokes and rings are the cracks,
// the pieces between them are what flies. Units: 0..1 of the card, both ways.
function shatterMesh(spokes, small) {
  const hit = [0.5 + rnd(-0.07, 0.07), 0.55 + rnd(-0.04, 0.04)], AS = 194 / 138, radii = small ? [0.2, 0.52] : [0.16, 0.4, 0.7], rot = rnd(0, TAU);
  const ang = Array.from({ length: spokes }, (_, i) => rot + ((i + rnd(-0.3, 0.3)) / spokes) * TAU).map((a) => ((a % TAU) + TAU) % TAU).sort((a, b) => a - b), dir = (a) => [Math.cos(a) * AS, Math.sin(a)];
  const wall = (a) => { const [x, y] = dir(a), k = Math.min(x > 0 ? (1 - hit[0]) / x : x < 0 ? -hit[0] / x : 9, y > 0 ? (1 - hit[1]) / y : y < 0 ? -hit[1] / y : 9); return [hit[0] + x * k, hit[1] + y * k]; };
  const V = ang.map((a) => { const e = wall(a), n = [-(e[1] - hit[1]), e[0] - hit[0]]; return [hit, ...radii.map((r) => { const q = clamp(r * rnd(0.72, 1.28)), b = rnd(-0.075, 0.075); return [hit[0] + (e[0] - hit[0]) * q + n[0] * b, hit[1] + (e[1] - hit[1]) * q + n[1] * b]; }), e]; });
  const cornerA = [[0, 0], [1, 0], [1, 1], [0, 1]].map((c) => ({ c, a: ((Math.atan2(c[1] - hit[1], (c[0] - hit[0]) / AS) % TAU) + TAU) % TAU })), pieces = [], lines = [], far = (p) => Math.hypot((p[0] - hit[0]) / AS, p[1] - hit[1]) / 0.62;
  const line = (a, b, w, late = 0) => { const m = [(a[0] + b[0]) / 2 + rnd(-0.022, 0.022), (a[1] + b[1]) / 2 + rnd(-0.016, 0.016)]; lines.push({ a, b, m, w, at: clamp(far(a) * 0.85 + late + rnd(-0.04, 0.04)) }); return m; };
  V.forEach((A, i) => { const B = V[(i + 1) % spokes], a0 = ang[i], a1 = ang[(i + 1) % spokes] + (i === spokes - 1 ? TAU : 0), main = i % 3 === 0;
    for (let k = 0; k < A.length - 1; k++) { if (k || main || Math.random() < 0.6) line(A[k], A[k + 1], main ? 1.5 : rnd(0.6, 1)); if (k && Math.random() < 0.62) line(A[k], B[k], rnd(0.45, 0.8), 0.14);
      const p = k ? [A[k], A[k + 1]] : [hit, A[1]]; if (k === A.length - 2) for (const q of cornerA.map((q) => ({ c: q.c, a: q.a < a0 ? q.a + TAU : q.a })).filter((q) => q.a < a1).sort((x, y) => x.a - y.a)) p.push(q.c); p.push(B[k + 1]); if (k) p.push(B[k]); pieces.push(p); }
    if (Math.random() < 0.55) { const k = 1 + Math.floor(Math.random() * (A.length - 2)), o = A[k], a = a0 + rnd(0.15, 0.5), l = rnd(0.07, 0.15); line(o, [o[0] + Math.cos(a) * l * AS, o[1] + Math.sin(a) * l], 0.4, 0.1); } }); // a hairline that leads nowhere
  return { pieces, lines, hit };
}
const loadImg = (src) => new Promise((r) => { const im = new Image(); im.onload = () => r(im); im.onerror = () => r(null); im.src = src; });

// host: where the layer goes · card / goldCard: markup of the two versions · resolves when the player collects the card
export function playMvpDrop(host, { card, goldCard, name, boss, golden = false, dust = 0, upgraded = false, button, demo = false }) {
  if (!document.getElementById('mvpDropCss')) { const st = document.createElement('style'); st.id = 'mvpDropCss'; st.textContent = CSS; document.head.appendChild(st); }
  const ov = document.createElement('div'); ov.id = 'mvpDrop'; const face = (html) => `<span class="rfx" style="--z:var(--mz)">${html}</span>`, $ = (s) => ov.querySelector(s);
  const note = demo ? '' : upgraded ? L(`Replaces your normal copy: +${dust} Arcane Dust`, `แทนใบธรรมดาที่มีอยู่: ได้ +${dust} Arcane Dust`) : dust ? L(`Already owned (max 1): +${dust} Arcane Dust`, `มีครบแล้ว (สูงสุด 1 ใบ): ได้ +${dust} Arcane Dust`) : L('Saved to your collection', 'บันทึกเข้าคอลเลกชันแล้ว');
  ov.innerHTML = `<div class="md-scene"><div class="md-bg"></div><div class="md-bg g"></div><canvas class="md-fx b"></canvas>
    <div class="md-slot"><div class="md-tilt"><div class="md-goldcard"></div><div class="md-flip"><div class="md-face back" style="background-image:url('${asset('/assets/cardback_stair.webp')}')"></div><div class="md-face front">${face(card)}</div></div></div></div><canvas class="md-fx f"></canvas>
    <div class="md-title l"><b>${L('Overlord CARD DROP!', 'ดรอปการ์ด Overlord!')}</b><small>${esc(name === boss || !boss ? name : `${name} · ${boss}`)} · ${pct()}</small></div>
    <div class="md-title g"><b>${L('IT’S GOLDEN!!', 'สีทองด้วย!!')}</b><small>${esc(name)} · ${L(`1 in ${oneIn()}`, `1 ใน ${oneIn()}`)}</small></div></div>
    <div class="md-foot"><div class="md-note">${demo ? '' : `&#10004; ${golden ? L('Saved to your collection', 'บันทึกเข้าคอลเลกชันแล้ว') : note}`}</div><button class="md-collect" type="button">${button || L('Collect', 'เก็บเข้าคอลเลกชัน')}</button></div>`;
  host.appendChild(ov); if (SFX.cue) SFX.cue('quake', { vol: 0.8, jitter: 0 });
  const slot = $('.md-slot'), tilt = $('.md-tilt'), flip = $('.md-flip'), scene = $('.md-scene'), foot = $('.md-foot'), still = calm();
  const small = Math.min(innerWidth, innerHeight) < 520, K = Math.min(small ? 1.25 : 1.5, devicePixelRatio || 1), ctx = [...ov.querySelectorAll('canvas')].map((c) => c.getContext('2d'));
  let W = 0, H = 0, R = null;
  const size = () => { W = innerWidth; H = innerHeight; for (const c of ctx) { c.canvas.width = W * K; c.canvas.height = H * K; c.setTransform(K, 0, 0, K, 0, 0); } const r = slot.getBoundingClientRect(), o = ov.getBoundingClientRect(); R = { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height, cx: r.left - o.left + r.width / 2, cy: r.top - o.top + r.height / 2 }; ov.style.setProperty('--mz', r.height / 194); };
  size(); addEventListener('resize', size);
  const spin = (el, kf, o) => el.animate(kf, { fill: 'forwards', ...o }), pop = (el, delay, from = 0.6) => spin(el, [{ opacity: 0, transform: `scale(${from})` }, { opacity: 1, transform: 'scale(1.06)', offset: 0.6 }, { opacity: 1, transform: 'none' }], { duration: 420, delay, easing: 'cubic-bezier(.2,.8,.3,1)' });
  const shake = (px, ms) => { if (!still) scene.animate([0, -1, 0.85, -0.65, 0.45, -0.25, 0.1, 0].map((d, i) => ({ transform: `translate(${d * px * (i % 2 ? 1 : 0.7)}px,${d * px * (i % 2 ? -0.8 : 1)}px)` })), { duration: ms, easing: 'ease-out' }); };
  // ---------- light, embers, cracks, pieces ----------
  const glow = (hex) => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#ffffff'); g.addColorStop(0.22, hex); g.addColorStop(1, `${hex}00`); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return c; };
  const SPR = { lava: glow('#ff6a22'), gold: glow('#ffc640') }, parts = [], rings = [], mesh = shatterMesh(small ? 13 : 16, small); let frame = null, pieces = null;
  loadImg(asset('/assets/frames/frame_mvp.webp')).then((im) => { frame = im; });
  const t0 = performance.now(); let last = t0, raf = 0, dead = false, gold = false, charge = 0, burst = 0, land = 0, tremble = [0, 0, 0];
  const ember = (n, spr, o = {}) => { for (let i = 0; i < n; i++) parts.push({ x: rnd(0.12, 0.88) * W, y: H + rnd(0, 30), vx: rnd(-14, 14), vy: -rnd(0.12, 0.4) * H, z: rnd(3, 9), life: rnd(1.6, 3.4), t: 0, spr, w: rnd(0, TAU), g: 0, drag: 0, ...(o.at ? o.at(i) : {}) }); };
  const spray = (n, spr, v, up = 0.2) => ember(Math.round(n * (small ? 0.6 : 1)), spr, { at: () => { const a = rnd(0, TAU), s = rnd(0.15, 1) * v * R.h; return { x: R.cx, y: R.cy, vx: Math.cos(a) * s, vy: Math.sin(a) * s - up * R.h, z: rnd(3, 11), life: rnd(0.5, 1.5), g: 0.55 * R.h, drag: 1.9 }; } });
  const ring = (hex, v, w) => rings.push({ t: 0, hex, v, w });
  function wedges(c, r, a, rot, hex, n) { c.save(); c.translate(R.cx, R.cy); c.globalCompositeOperation = 'lighter'; const g = c.createRadialGradient(0, 0, R.h * 0.2, 0, 0, r); g.addColorStop(0, `${hex}cc`); g.addColorStop(1, `${hex}00`); c.fillStyle = g; c.globalAlpha = a; c.beginPath(); for (let i = 0; i < n; i++) { const an = rot + (i / n) * TAU, w = i % 2 ? 0.05 : 0.1; c.moveTo(0, 0); c.arc(0, 0, r, an - w, an + w); c.closePath(); } c.fill(); c.restore(); }
  const XY = (p) => [R.x + p[0] * R.w, R.y + p[1] * R.h];
  function draw(now) {
    if (dead) return; if (!ov.isConnected) return stop(); const t = now - t0, dt = Math.min(0.05, (now - last) / 1000); last = now; const [b, f] = ctx; b.clearRect(0, 0, W, H); f.clearRect(0, 0, W, H);
    const C = gold ? GOLD : LAVA, q = charge && !gold ? clamp((now - charge) / T.charge) : 0, after = gold ? (now - burst) / 1000 : 0, hush = q ? 1 - 0.75 * ease(q * 3) : 1;
    // the pillar
    const pu = ease((t - T.beam) / 500), pw = R.w * (gold ? 0.9 + 1.5 * Math.exp(-after * 3) : 0.34 + 0.5 * Math.exp(-Math.max(0, t - T.beam) / 420) + (land ? 0.35 * Math.exp(-(now - land) / 300) : 0)) * (1 + 0.04 * Math.sin(t / 90));
    if (pu > 0) { b.globalCompositeOperation = 'lighter'; b.globalAlpha = (gold ? 0.3 + 0.5 * Math.exp(-after * 2.2) : 0.62) * pu * hush; const g = b.createLinearGradient(R.cx - pw, 0, R.cx + pw, 0); g.addColorStop(0, `${C.deep}00`); g.addColorStop(0.3, `${C.deep}70`); g.addColorStop(0.44, `${C.mid}c0`); g.addColorStop(0.5, C.core); g.addColorStop(0.56, `${C.mid}c0`); g.addColorStop(0.7, `${C.deep}70`); g.addColorStop(1, `${C.deep}00`); b.fillStyle = g; b.fillRect(R.cx - pw, H * (1 - pu), pw * 2, H * pu); }
    if (land) wedges(b, R.h * (gold ? 1.7 : 1.15), gold ? 0.34 + 0.6 * Math.exp(-after * 2) : 0.2 * hush * ease((now - land) / 600), t / (gold ? 5200 : 9000), C.mid, gold ? 18 : 12);
    if (q) { const s = R.h * (1.05 + 0.35 * q); b.globalCompositeOperation = 'lighter'; b.globalAlpha = q * 0.95; b.drawImage(SPR.gold, R.cx - s, R.cy - s, s * 2, s * 2); }
    for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.t += dt; const u = r.t / 0.75; if (u >= 1) { rings.splice(i, 1); continue; } b.globalCompositeOperation = 'lighter'; b.globalAlpha = (1 - u) ** 1.6; b.strokeStyle = r.hex; b.lineWidth = r.w * (1 - u) + 1; b.beginPath(); b.ellipse(R.cx, R.cy, R.h * (0.35 + ease(u) * r.v), R.h * (0.35 + ease(u) * r.v), 0, 0, TAU); b.stroke(); }
    // embers: they rise; while the card charges they are drawn into it
    if (!still && Math.random() < dt * (small ? 16 : 30) * (gold ? 1.6 : 1)) ember(1, gold ? SPR.gold : SPR.lava);
    if (q > 0.05 && q < 0.85 && !still) ember(small ? 1 : 2, SPR.gold, { at: () => { const a = rnd(0, TAU), d = R.h * rnd(0.9, 1.5), v = rnd(1.5, 2.4); return { x: R.cx + Math.cos(a) * d, y: R.cy + Math.sin(a) * d, vx: -Math.cos(a) * d * v, vy: -Math.sin(a) * d * v, z: rnd(2, 5), life: 0.85 / v, g: 0 }; } });
    for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.t += dt; if (p.t > p.life) { parts.splice(i, 1); continue; } p.vx *= 1 - p.drag * dt; p.vy = p.vy * (1 - p.drag * dt) + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; const u = p.t / p.life, c = p.drag && i % 3 === 0 ? f : b, z = p.z * (0.8 + 0.4 * Math.sin(p.w + t / 70)); c.globalCompositeOperation = 'lighter'; c.globalAlpha = Math.min(1, u * 8) * (1 - u) ** 0.7; c.drawImage(p.spr, p.x - z, p.y - z, z * 2, z * 2); }
    // the card trembles, harder and harder; then one beat of stillness
    if (q) { const a = q < 0.86 ? (0.15 + q * q * 1.7) * R.h * 0.011 : 0; tremble = still ? [0, 0, 0] : [rnd(-a, a), rnd(-a, a), rnd(-a, a) * 0.25]; tilt.style.transform = `translate(${tremble[0]}px,${tremble[1]}px) rotate(${tremble[2]}deg) scale(${1 + 0.07 * ease(q)})`;
      const u = clamp(q / 0.86), z = 1 + 0.07 * ease(q); f.save(); f.translate(R.cx + tremble[0], R.cy + tremble[1]); f.rotate((tremble[2] * Math.PI) / 180); f.scale(z, z); f.translate(-R.cx, -R.cy); f.lineCap = 'round'; f.lineJoin = 'round'; f.globalCompositeOperation = 'lighter';
      for (const [wide, hex, al] of [[0.034, '#ff9d1e', 0.3], [0.014, '#ffd25a', 0.65], [0.0052, '#fffbe6', 1]]) { f.strokeStyle = hex; f.globalAlpha = al * (0.55 + 0.45 * u); for (const l of mesh.lines) { const v = clamp((u - l.at * 0.9) / 0.16); if (v <= 0) continue; const A = XY(l.a), M = XY(l.m), B = XY(l.b); f.lineWidth = R.h * wide * l.w * (0.35 + 0.75 * u); f.beginPath(); f.moveTo(...A); if (v < 0.5) f.lineTo(A[0] + (M[0] - A[0]) * v * 2, A[1] + (M[1] - A[1]) * v * 2); else { f.lineTo(...M); f.lineTo(M[0] + (B[0] - M[0]) * (v * 2 - 1), M[1] + (B[1] - M[1]) * (v * 2 - 1)); } f.stroke(); } } f.restore(); }
    // the stone frame in pieces: a held breath, then they fly
    if (pieces) { const FR = { x: R.x - (2 / 138) * R.w, y: R.y - (11 / 194) * R.h, w: (142 / 138) * R.w, h: (217 / 194) * R.h }; let live = false; const slow = after < 0.13 ? 0.16 : 1;
      for (const s of pieces) { s.t += dt * slow; const u = s.t / s.life; if (u >= 1) continue; live = true; s.vy += R.h * 2.1 * dt * slow; s.x += s.vx * dt * slow; s.y += s.vy * dt * slow; s.r += s.vr * dt * slow; s.f += s.vf * dt * slow; const z = 1 + s.near * u;
        f.save(); f.globalCompositeOperation = 'source-over'; f.globalAlpha = Math.min(1, (1 - u) * 3); f.translate(FR.x + s.c[0] * FR.w + s.x, FR.y + s.c[1] * FR.h + s.y); f.rotate(s.r); f.scale(z * (0.25 + 0.75 * Math.abs(Math.cos(s.f))), z); f.beginPath(); s.p.forEach((p, i) => f[i ? 'lineTo' : 'moveTo']((p[0] - s.c[0]) * FR.w, (p[1] - s.c[1]) * FR.h)); f.closePath();
        f.save(); f.clip(); f.fillStyle = '#1b1512'; f.fill(); if (frame) f.drawImage(frame, -s.c[0] * FR.w, -s.c[1] * FR.h, FR.w, FR.h); f.restore(); f.globalCompositeOperation = 'lighter'; f.strokeStyle = u < 0.35 ? '#ffd25a' : '#ff7a2a'; f.lineWidth = R.h * 0.006; f.globalAlpha *= 1 - u; f.stroke(); f.restore(); }
      if (!live) pieces = null; }
    if (land && !charge && now - land < 260) { f.globalCompositeOperation = 'lighter'; f.globalAlpha = (still ? 0.15 : 0.42) * (1 - (now - land) / 260); f.fillStyle = '#ff8a3c'; f.fillRect(0, 0, W, H); }
    if (gold && after < 0.42) { f.globalCompositeOperation = 'source-over'; f.globalAlpha = (still ? 0.4 : 0.96) * (1 - ease(after / 0.42)); f.fillStyle = '#fff6d6'; f.fillRect(0, 0, W, H); }
    raf = requestAnimationFrame(draw);
  }
  const timers = [], at = (ms, fn) => timers.push(setTimeout(() => { if (!dead) fn(); }, ms));
  const stop = () => { dead = true; cancelAnimationFrame(raf); timers.forEach(clearTimeout); removeEventListener('resize', size); };
  raf = requestAnimationFrame(draw);
  // ---------- joy one ----------
  spin(flip, still ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'translateY(-95%) rotateY(900deg) scale(.5)' }, { opacity: 1, offset: 0.2 }, { opacity: 1, transform: 'translateY(0) rotateY(0deg) scale(1.16)', offset: 0.86, easing: 'cubic-bezier(.6,0,1,1)' }, { opacity: 1, transform: 'none' }], { duration: T.land - T.drop, delay: T.drop, easing: 'cubic-bezier(.2,.7,.3,1)' });
  at(T.beam, () => mvpDropSfx());
  at(T.land, () => { land = performance.now(); shake(R.h * 0.03, 420); buzz(45); ring('#ff9a4a', 1.2, 16); spray(70, SPR.lava, 2.4); if (SFX.cue) { SFX.cue('slam', { jitter: 0 }); SFX.cue('shock', { vol: 0.7 }); } pop($('.md-title.l'), 60); });
  at(T.button, () => spin(foot, [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 320 }));
  // ---------- joy two ----------
  function startCharge() {
    if (charge || dead) return; charge = performance.now(); spin($('.md-title.l'), [{ opacity: 1 }, { opacity: 0 }], { duration: 260 }); spin(foot, [{ opacity: getComputedStyle(foot).opacity }, { opacity: 0 }], { duration: 200 }); foot.style.pointerEvents = 'none';
    $('.md-goldcard').innerHTML = face(goldCard); // in the page from now on, so that its animation is already playing when the frame breaks
    if (SFX.cue) { SFX.cue('charge_up', { rate: 0.95 / ((T.charge * 0.86) / 1000), vol: 1.2, jitter: 0 }); [0.02, 0.3, 0.5, 0.64, 0.75, 0.82].forEach((u, i) => SFX.cue(i % 2 ? 'cut_spark' : 'glass', { delay: (u * T.charge) / 1000, rate: 0.8 + i * 0.11, vol: 0.6 + i * 0.12 })); }
    [0.02, 0.3, 0.5, 0.64, 0.75].forEach((u, i) => at(u * T.charge, () => buzz(8 + i * 5))); at(T.charge, burstGold);
  }
  function burstGold() {
    gold = true; burst = performance.now(); ov.classList.add('gold'); tilt.style.transform = ''; flip.style.visibility = 'hidden';
    if (!still) pieces = mesh.pieces.map((p) => { const c = [0, 1].map((k) => p.reduce((n, q) => n + q[k], 0) / p.length), dx = (c[0] - mesh.hit[0]) * 0.72 + rnd(-0.05, 0.05), dy = c[1] - mesh.hit[1] + rnd(-0.05, 0.05), d = Math.hypot(dx, dy) || 1, v = rnd(1.1, 2.6) * R.h; return { p, c, x: 0, y: 0, vx: (dx / d) * v, vy: (dy / d) * v - R.h * 0.55, r: 0, vr: rnd(-8, 8), f: 0, vf: rnd(-10, 10), t: 0, life: rnd(0.8, 1.5), near: Math.random() < 0.18 ? rnd(1.4, 2.6) : rnd(-0.2, 0.5) }; });
    ring('#fff3bd', 2.2, 26); at(110, () => ring('#ffd25a', 1.7, 16)); at(240, () => ring('#ffb02e', 1.3, 9)); spray(170, SPR.gold, 3.6, 0.5); shake(R.h * 0.065, 620); buzz([0, 90, 40, 60]);
    if (SFX.cue) { SFX.cue('boom', { jitter: 0 }); SFX.cue('shock', { vol: 0.9, jitter: 0 }); SFX.cue('burst', { vol: 0.9, jitter: 0 }); SFX.cue('sparkle', { delay: 0.5 }); SFX.cue('choir', { delay: 0.12, vol: 0.9, jitter: 0 }); } if (SFX.fanfare) setTimeout(() => { if (!dead) SFX.fanfare(); }, 180);
    spin($('.md-goldcard'), still ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1, transform: 'scale(1.34)' }, { opacity: 1, transform: 'scale(.96)', offset: 0.45 }, { opacity: 1, transform: 'scale(1.02)', offset: 0.72 }, { opacity: 1, transform: 'none' }], { duration: 700, delay: still ? 0 : 60, easing: 'ease-out' });
    spin($('.md-title.g'), [{ opacity: 0, transform: 'scale(2.6)' }, { opacity: 1, transform: 'scale(.94)', offset: 0.6 }, { opacity: 1, transform: 'none' }], { duration: 460, delay: 520, easing: 'cubic-bezier(.5,0,.6,1)' }); at(800, () => { shake(R.h * 0.022, 260); buzz(30); if (SFX.cue) SFX.cue('thud', { vol: 0.7 }); });
    at(1000, () => spray(60, SPR.gold, 2.2, 0.8)); at(1700, () => { if (!demo) $('.md-note').innerHTML = `&#10004; ${note}`; foot.style.pointerEvents = ''; spin(foot, [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 320 }); done = true; });
  }
  let done = !golden; if (golden) at(T.hush, startCharge);
  return new Promise((resolve) => { $('.md-collect').onclick = () => {
    if (performance.now() - t0 < T.button) return; if (!done) return startCharge(); // the player reaches for the card: that is when it starts to crack
    ov.classList.add('out'); setTimeout(() => { stop(); ov.remove(); }, 360); resolve();
  }; });
}

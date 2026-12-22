// The moment a big card turns over in a pack: light gathers at its back, then rays, a shock ring, confetti and glitter burst out behind it.
// One canvas over the pack screen, removed when it is done. kind: 'legend' (rainbow) | 'golden' (gold) | 'legendgold' (both).
const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), GOLD = ['#fff6cf', '#ffd35c', '#ffab1f', '#fff'], RAIN = ['#ff5d6c', '#ffb03a', '#fff06a', '#5cf08a', '#4cc9ff', '#a67bff', '#ff7ad9'];
export const calmFx = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const CHARGE = { legend: 640, legendgold: 640, golden: 360 };

export function packBurst(host, slot, kind) {
  if (calmFx()) return; const box = host.getBoundingClientRect(), q = { left: 0, top: 0, width: innerWidth, height: innerHeight }, // the light fills the whole screen, not just the arena
    k = Math.min(1.5, devicePixelRatio || 1), small = Math.min(innerWidth, innerHeight) < 500, big = kind !== 'golden';
  const mk = (z) => { const cv = document.createElement('canvas'); cv.className = 'pk-fx'; cv.style.cssText = `z-index:${z};left:${-box.left - host.clientLeft}px;top:${-box.top - host.clientTop}px;width:${q.width}px;height:${q.height}px`; cv.width = q.width * k; cv.height = q.height * k; host.appendChild(cv); const c = cv.getContext('2d'); c.scale(k, k); return { cv, c }; };
  const back = mk(28), front = mk(40), all = [back, front], pos = () => { const r = slot.getBoundingClientRect(); return { x: r.left - q.left + r.width / 2, y: r.top - q.top + r.height / 2, h: r.height }; };
  host.classList.add('fxon'); const T0 = CHARGE[kind], T = T0 + (big ? 2300 : 1500), start = performance.now(), n = (v) => Math.round(v * (small ? 0.55 : 1) * (big ? 1 : 0.55)), cols = kind === 'golden' ? GOLD : kind === 'legend' ? RAIN : [...RAIN, ...GOLD];
  const pull = Array.from({ length: n(70) }, () => ({ a: rnd(0, TAU), d: rnd(1.1, 2.2), w: rnd(0, 0.55), z: rnd(1.2, 3), c: cols[Math.floor(rnd(0, cols.length))] }));
  let bits = null, last = start, dead = false;
  const rays = (c, x, y, R, a, spin) => { const m = big ? 14 : 10; c.save(); c.translate(x, y); c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < m * 2; i++) { const dir = i < m ? 1 : -0.7, an = (i / m) * TAU + spin * dir + (i < m ? 0 : 0.2), w = (i % 3 ? 0.07 : 0.13) * (i < m ? 1 : 0.7), col = kind === 'golden' ? GOLD[1] : RAIN[i % RAIN.length], g = c.createLinearGradient(0, 0, Math.cos(an) * R, Math.sin(an) * R);
      g.addColorStop(0, '#fff6d8'); g.addColorStop(0.3, col); g.addColorStop(1, `${col}00`); c.globalAlpha = a * (i % 2 ? 0.5 : 0.32); c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(an - w) * R, Math.sin(an - w) * R); c.lineTo(Math.cos(an + w) * R, Math.sin(an + w) * R); c.fill(); } c.restore(); };
  const orb = (c, x, y, r, a, col) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(0.35, `${col}${Math.round(a * 190).toString(16).padStart(2, '0')}`); g.addColorStop(1, `${col}00`); c.globalCompositeOperation = 'lighter'; c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); };
  const end = () => { if (dead) return; dead = true; for (const a of all) a.cv.remove(); if (!host.querySelector('.pk-fx')) host.classList.remove('fxon'); };
  const step = (now) => {
    if (dead || !host.isConnected || !slot.isConnected) return end(); const t = Math.max(0, now - start), dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now; const p = pos(), b = back.c, f = front.c;
    for (const a of all) { a.c.globalAlpha = 1; a.c.clearRect(0, 0, q.width, q.height); }
    if (t < T0) { const u = t / T0; orb(b, p.x, p.y, p.h * (0.55 + u * 0.75), 0.25 + u * 0.6, kind === 'golden' ? '#ffb52e' : RAIN[Math.floor(t / 70) % RAIN.length]); rays(b, p.x, p.y, p.h * (0.5 + u * 0.9), u * u * 0.8, u * 1.4);
      f.globalCompositeOperation = 'lighter'; for (const s of pull) { const v = (u - s.w) / 0.45; if (v <= 0 || v >= 1) continue; const d = s.d * p.h * (1 - v * v), a = s.a + v * 1.3; f.globalAlpha = v; f.fillStyle = s.c; f.beginPath(); f.arc(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, s.z, 0, TAU); f.fill(); } }
    else { const u = (t - T0) / (T - T0), e = 1 - (1 - Math.min(1, u * 3.2)) ** 3;
      if (!bits) bits = Array.from({ length: n(150) }, (_, i) => { const a = rnd(0, TAU), v = rnd(0.7, 3.4) * p.h, star = i % 3 === 0; return { x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - p.h * 0.7, z: star ? rnd(3, 8) : rnd(3, 6.5), r: rnd(0, TAU), vr: rnd(-9, 9), f: rnd(0, TAU), star, c: cols[i % cols.length], life: rnd(0.55, 1) }; });
      rays(b, p.x, p.y, p.h * (1.2 + e * (big ? 2.4 : 1.3)), Math.max(0, 1 - u) ** 1.3, 1.4 + u * 1.5); orb(b, p.x, p.y, p.h * (1.1 + e * 0.9), Math.max(0, 0.95 - u * 1.4), '#ffc447');
      for (let i = 0; i < (big ? 3 : 1); i++) { const v = u * 3.4 - i * 0.22; if (v > 0 && v < 1) { b.globalCompositeOperation = 'lighter'; b.globalAlpha = (1 - v) ** 1.5; b.lineWidth = 16 * (1 - v) + 1; b.strokeStyle = kind === 'golden' ? '#ffd35c' : ['#fff3bd', '#7fd8ff', '#ff9be4'][i]; b.beginPath(); b.arc(p.x, p.y, p.h * (0.4 + (1 - (1 - v) ** 2) * (big ? 2.5 : 1.6)), 0, TAU); b.stroke(); } }
      if (u < 0.1) { f.globalCompositeOperation = 'lighter'; f.globalAlpha = (1 - u * 10) * (big ? 0.85 : 0.45); f.fillStyle = '#fff7dc'; f.fillRect(0, 0, q.width, q.height); }
      for (const s of bits) { if (u > s.life) continue; s.vx *= 1 - 1.9 * dt; s.vy = s.vy * (1 - 1.9 * dt) + p.h * 1.7 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.r += s.vr * dt; const a = Math.min(1, (s.life - u) * 5); if (Math.abs(s.x - p.x) < p.h * 0.34 && Math.abs(s.y - p.y) < p.h * 0.48 && u > 0.1) continue; // never over the card's face
        f.save(); f.translate(s.x, s.y); f.rotate(s.r); f.fillStyle = s.c; f.globalAlpha = a;
        if (s.star) { f.globalCompositeOperation = 'lighter'; const z = s.z * (0.7 + 0.5 * Math.sin(t / 60 + s.f)); f.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? z * 0.24 : z * 1.5; f.lineTo(Math.cos((i * TAU) / 8) * r, Math.sin((i * TAU) / 8) * r); } f.fill(); }
        else { f.globalCompositeOperation = 'source-over'; f.scale(1, Math.cos(t / 90 + s.f)); f.fillRect(-s.z, -s.z * 0.6, s.z * 2, s.z * 1.2); } f.restore(); } }
    if (t < T) requestAnimationFrame(step); else end();
  };
  requestAnimationFrame(step); setTimeout(end, T + 900);
}
// the whole screen jolts when it lands
export function packShake(el, px) { if (!calmFx()) el.animate([0, -1, 0.85, -0.6, 0.4, -0.2, 0].map((d, i) => ({ translate: `${d * px}px ${(i % 2 ? 0.6 : -0.45) * d * px}px` })), { duration: 460, easing: 'ease-out' }); }

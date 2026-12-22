// Arcane Dust in the crafting window: it spirals into a card that is made, and streams out of one that is broken up to the Dust counter.
export function dustFx(kind, cardEl, counterEl) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !cardEl) return Promise.resolve();
  const cv = document.createElement('canvas'), k = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight; cv.className = 'dust-cv'; cv.width = W * k; cv.height = H * k; document.body.appendChild(cv);
  const c = cv.getContext('2d'); c.scale(k, k); c.globalCompositeOperation = 'lighter';
  const r = cardEl.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, t = counterEl ? counterEl.getBoundingClientRect() : r, tx = t.left + t.width / 2, ty = t.top + t.height / 2, rnd = (a, b) => a + Math.random() * (b - a), make = kind === 'create';
  const ps = Array.from({ length: 130 }, () => (make ? { a: rnd(0, 6.283), d: rnd(170, 420), s: rnd(5, 9) * (Math.random() < 0.5 ? 1 : 1), z: rnd(1.4, 3.8), w: rnd(0, 0.28) } : { x: r.left + Math.random() * r.width, y: r.top + Math.random() * r.height, bx: rnd(-150, 150), by: rnd(-190, 40), z: rnd(1.3, 3.8), w: rnd(0, 0.32) }));
  const dot = (x, y, z, al) => { const g = c.createRadialGradient(x, y, 0, x, y, z * 3.4); g.addColorStop(0, `rgba(235,252,255,${al})`); g.addColorStop(0.3, `rgba(90,205,255,${al * 0.75})`); g.addColorStop(1, 'rgba(30,110,220,0)'); c.fillStyle = g; c.fillRect(x - z * 3.4, y - z * 3.4, z * 6.8, z * 6.8); };
  const T = make ? 620 : 860, t0 = performance.now();
  return new Promise((done) => { let told = false; const tell = () => { if (!told) { told = true; if (!make && counterEl) { counterEl.classList.remove('pulse'); void counterEl.offsetWidth; counterEl.classList.add('pulse'); } done(); } };
    const step = (now) => { const u = (now - t0) / T; c.clearRect(0, 0, W, H);
      for (const p of ps) { const v = Math.max(0, Math.min(1, (u - p.w) / 0.68)); if (v <= 0 || v >= 1) { if (!make && v <= 0) dot(p.x, p.y, p.z * u * 2, Math.min(1, u * 3)); continue; }
        if (make) { const e = v * v, d = p.d * (1 - e), a = p.a + p.s * 0.55 * e; dot(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.82, p.z, 0.25 + 0.75 * v); } else { const m = 1 - v, x = m * m * p.x + 2 * m * v * (p.x + p.bx) + v * v * tx, y = m * m * p.y + 2 * m * v * (p.y + p.by) + v * v * ty; dot(x, y, p.z * (1 - v * 0.45), 0.95); } }
      if (make && u > 0.82) { const q = (u - 0.82) / 0.5, g = c.createRadialGradient(cx, cy, 0, cx, cy, r.height * (0.4 + q)); g.addColorStop(0, `rgba(255,246,205,${Math.max(0, 0.95 - q)})`); g.addColorStop(0.5, `rgba(255,196,84,${Math.max(0, 0.6 - q * 0.6)})`); g.addColorStop(1, 'rgba(255,150,30,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H); }
      if (u >= (make ? 0.92 : 0.7)) tell(); if (u < 1.35) requestAnimationFrame(step); else cv.remove(); };
    requestAnimationFrame(step); setTimeout(() => { tell(); cv.remove(); }, T * 1.35 + 400); });
}

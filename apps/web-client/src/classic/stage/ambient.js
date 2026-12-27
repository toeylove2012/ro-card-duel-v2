// Air over the board: a few soft particles per battlefield on one small canvas behind the units.
//   aldermere: sunlit dust · candlewick_court: petals and twilight embers · the_long_stair: arcane sparks and slow mist
// Cheap by design: 2/5 resolution, pre-drawn sprites, 30 fps at most. It stops by itself when nobody touches the game for a while,
// when the tab is hidden, when the device cannot keep up, and it never starts with reduced motion.
const X0 = -250, W = 2100, H = 900, K = 0.4, IDLE = 45000, STEP = 1000 / 31;
const rnd = (a, b) => a + Math.random() * (b - a), TAU = Math.PI * 2;

function dot(core, halo, size = 32) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), r = size / 2, q = g.createRadialGradient(r, r, 0, r, r, r);
  q.addColorStop(0, core); q.addColorStop(0.28, halo); q.addColorStop(1, halo.replace(/[\d.]+\)$/, '0)')); g.fillStyle = q; g.fillRect(0, 0, size, size); return c;
}
function petal(a, b) {
  const c = document.createElement('canvas'); c.width = 28; c.height = 20; const g = c.getContext('2d'), q = g.createLinearGradient(2, 2, 26, 18); q.addColorStop(0, a); q.addColorStop(1, b);
  g.fillStyle = q; g.beginPath(); g.moveTo(2, 11); g.bezierCurveTo(6, 0, 20, 0, 26, 8); g.bezierCurveTo(23, 11, 25, 13, 22, 16); g.bezierCurveTo(14, 21, 6, 18, 2, 11); g.fill(); return c;
}
// kinds: n = share of the budget; make() places one particle (fresh = somewhere on the board, else at its edge of entry)
const AIR = {
  aldermere: () => { const s = dot('rgba(255,252,226,.95)', 'rgba(255,221,140,.42)'); return [{ n: 1, s, make: (fresh) => ({ x: rnd(X0, X0 + W), y: fresh ? rnd(0, H) : rnd(-20, H * 0.7), vx: rnd(7, 20), vy: rnd(4, 13), z: rnd(7, 16), a: rnd(0.55, 1), w: rnd(0.25, 0.6), life: rnd(7, 13) }) }]; },
  candlewick_court: () => { const pink = petal('#ffe6ef', '#f29abb'), white = petal('#ffffff', '#e8d3f2'), em = dot('rgba(255,236,196,1)', 'rgba(255,138,52,.5)');
    return [{ n: 0.62, s: pink, alt: white, make: (fresh) => ({ x: fresh ? rnd(X0, X0 + W) : rnd(X0, X0 + W * 0.8), y: fresh ? rnd(0, H) : -20, vx: rnd(18, 44), vy: rnd(22, 46), z: rnd(13, 21), a: rnd(0.55, 0.9), w: rnd(0.5, 1), rot: rnd(0, TAU), vr: rnd(-1.1, 1.1), life: rnd(14, 22) }) },
      { n: 0.38, s: em, glow: true, make: (fresh) => ({ x: Math.random() < 0.6 ? rnd(X0, 260) : rnd(1340, X0 + W), y: fresh ? rnd(200, H) : rnd(600, H + 10), vx: rnd(-8, 12), vy: rnd(-34, -14), z: rnd(6, 11), a: rnd(0.5, 0.95), w: rnd(0.8, 1.6), life: rnd(5, 9) }) }]; },
  the_long_stair: () => { const teal = dot('rgba(236,255,252,1)', 'rgba(66,226,206,.5)'), vio = dot('rgba(250,238,255,1)', 'rgba(170,92,255,.5)'), fog = dot('rgba(150,190,205,.5)', 'rgba(110,150,176,.3)', 96);
    return [{ n: 0.88, s: teal, alt: vio, glow: true, make: (fresh) => ({ x: rnd(X0, X0 + W), y: fresh ? rnd(0, H) : rnd(H * 0.4, H + 10), vx: rnd(-9, 9), vy: rnd(-30, -10), z: rnd(5, 12), a: rnd(0.4, 0.95), w: rnd(0.6, 1.3), life: rnd(6, 11) }) },
      { n: 0.12, s: fog, make: () => { const l = Math.random() < 0.5; return { x: l ? rnd(X0, 120) : rnd(1480, X0 + W), y: rnd(520, H), vx: l ? rnd(6, 13) : rnd(-13, -6), vy: rnd(-3, 1), z: rnd(300, 460), a: rnd(0.4, 0.6), w: 0.1, life: rnd(14, 20) }; } }]; }
};

export function mountAmbient(X) {
  const { $, V } = X, cv = document.createElement('canvas'); cv.id = 'airCv'; cv.width = W * K; cv.height = H * K; cv.setAttribute('aria-hidden', 'true'); $('#stageShade').after(cv);
  const c = cv.getContext('2d'), calm = matchMedia('(prefers-reduced-motion: reduce)');
  let board = 'aldermere', ps = [], raf = 0, last = 0, drawn = 0, mean = 16.7, slow = 0, load = 1, offUntil = 0, touched = performance.now(), dead = false, why = 'off';
  const budget = () => Math.round((V.COMPACT_ON ? 15 : 30) * load);
  const fill = (fresh) => { const kinds = AIR[board](); ps = []; const n = budget(); for (const k of kinds) for (let i = 0; i < Math.max(1, Math.round(n * k.n)); i++) ps.push({ k, s: k.alt && i % 2 ? k.alt : k.s, p: k.make(fresh), t: fresh ? rnd(0, 6) : 0, f: rnd(0, TAU) }); };
  const stop = (reason) => { cancelAnimationFrame(raf); raf = 0; why = reason; cv.classList.remove('on'); };
  const start = () => { if (raf || dead || calm.matches || document.hidden || performance.now() < offUntil) return; if (!ps.length) fill(true); last = drawn = 0; mean = 16.7; slow = 0; why = 'on'; cv.classList.add('on'); raf = requestAnimationFrame(frame); };
  function frame(now) {
    raf = requestAnimationFrame(frame); const gap = last ? now - last : 16.7; last = now;
    if (gap < 250) mean += (gap - mean) * 0.05; slow = mean > 27 ? slow + 1 : 0;
    if (slow > 45) { slow = 0; mean = 16.7; if (load > 0.5) { load = 0.5; fill(true); } else { offUntil = now + 60000; return stop('slow'); } } // half the particles first, then none for a minute
    if (now - touched > IDLE) return stop('idle');
    if (drawn && now - drawn < STEP - 4) return; const dt = drawn ? Math.min(0.1, (now - drawn) / 1000) : 0; drawn = now;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); const wind = 1 + Math.sin(now / 4100) * 0.5;
    for (const q of ps) {
      const p = q.p; q.t += dt; if (q.t > p.life || p.y > H + 40 || p.x > X0 + W + 60) { q.p = q.k.make(false); q.t = 0; continue; }
      p.x += (p.vx * wind + Math.sin(q.t * p.w * 2 + q.f) * 9) * dt; p.y += (p.vy + Math.cos(q.t * p.w * 1.7 + q.f) * 6) * dt;
      const u = q.t / p.life, mid = p.x > 210 && p.x < 1390 && p.y > 240 && p.y < 700 ? 0.55 : 1; // thinner where the minions stand
      c.globalAlpha = p.a * Math.min(1, u * 6, (1 - u) * 4) * mid * (p.rot == null ? 0.72 + 0.28 * Math.sin(q.t * p.w * 5 + q.f) : 1); c.globalCompositeOperation = q.k.glow ? 'lighter' : 'source-over';
      const x = (p.x - X0) * K, y = p.y * K, z = p.z * K;
      if (p.rot == null) c.drawImage(q.s, x - z, y - z, z * 2, z * 2);
      else { const a = p.rot + q.t * p.vr, turn = 0.35 + 0.65 * Math.abs(Math.sin(q.t * 1.3 + q.f)); c.setTransform(Math.cos(a), Math.sin(a), -Math.sin(a) * turn, Math.cos(a) * turn, x, y); c.drawImage(q.s, -z, -z * 0.7, z * 2, z * 1.4); c.setTransform(1, 0, 0, 1, 0, 0); }
    }
  }
  const wake = () => { touched = performance.now(); if (!raf) start(); }, vis = () => (document.hidden ? stop('hidden') : wake());
  const EV = ['pointermove', 'pointerdown', 'keydown']; for (const e of EV) window.addEventListener(e, wake, { passive: true }); document.addEventListener('visibilitychange', vis);
  setTimeout(() => { if (!dead) wake(); }, 1200); // after the board has been painted
  return { setAir(b) { board = AIR[b] ? b : 'aldermere'; ps = []; if (raf) fill(true); }, airState: () => ({ why, n: ps.length, load, mean: Math.round(mean * 10) / 10 }), stopAir() { dead = true; stop('gone'); for (const e of EV) window.removeEventListener(e, wake); document.removeEventListener('visibilitychange', vis); } };
}

// The burning rope: the last seconds of a timed turn burn along the line between the two rows. One small canvas, drawn only while lit.
const W = 1184, H = 64, Y = 34;
export function mountRope(X, warn = 15) {
  const { $, sfx } = X, f = $('#turnFuse'), pill = $('#turnTimerPill'), cv = document.createElement('canvas'); cv.width = W; cv.height = H; cv.id = 'ropeCv'; f.innerHTML = ''; f.appendChild(cv);
  const c = cv.getContext('2d'), sparks = []; let left = null, at = 0, raf = 0, last = 0, held = false;
  const wave = (x) => Y + Math.sin(x * 0.012) * 3 + Math.sin(x * 0.037) * 1.4;
  // the rope itself is drawn once: two twisted strands
  const rope = document.createElement('canvas'); rope.width = W; rope.height = H; { const r = rope.getContext('2d'); r.lineCap = 'round';
    for (const [w, col, dy] of [[11, '#1c0f05', 1.5], [8, '#8a5b2a', 0], [3, '#c08a4a', -2]]) { r.strokeStyle = col; r.lineWidth = w; r.beginPath(); for (let x = 4; x < W; x += 6) r.lineTo(x, wave(x) + dy); r.stroke(); }
    r.strokeStyle = '#4a2c10'; r.lineWidth = 1.7; for (let x = 6; x < W; x += 9) { const y = wave(x); r.beginPath(); r.moveTo(x - 4, y + 4); r.lineTo(x + 4, y - 4); r.stroke(); } r.strokeStyle = '#e8bd7c'; r.lineWidth = 0.8; for (let x = 10; x < W; x += 9) { const y = wave(x); r.beginPath(); r.moveTo(x - 3, y + 2); r.lineTo(x + 3, y - 4); r.stroke(); } }
  function frame(now) {
    raf = 0; if (left === null || !cv.isConnected) return stop(); raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now; const rest = Math.max(0, held ? left : left - (performance.now() - at) / 1000), x = Math.max(6, (rest / warn) * (W - 14)), y = wave(x), hot = rest <= 5;
    c.clearRect(0, 0, W, H); c.save(); c.beginPath(); c.rect(0, 0, x, H); c.clip(); c.drawImage(rope, 0, 0); c.restore();
    if (held) { const h = c.createRadialGradient(x, y, 0, x, y, 13); h.addColorStop(0, '#ffb060'); h.addColorStop(1, '#ff400000'); c.fillStyle = h; c.fillRect(x - 13, y - 13, 26, 26); sparks.length = 0; cancelAnimationFrame(raf); raf = 0; return; } // a glowing end that waits: one picture, no loop
    const g = c.createLinearGradient(x - 70, 0, x, 0); g.addColorStop(0, '#ff5a1400'); g.addColorStop(1, '#ffb44a'); c.globalCompositeOperation = 'source-atop'; c.fillStyle = g; c.fillRect(x - 70, 0, 70, H); c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < (hot ? 4 : 2); i++) if (Math.random() < 0.8) { const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6, v = 40 + Math.random() * 150; sparks.push({ x, y, vx: Math.cos(a) * v + 30, vy: Math.sin(a) * v, t: 0, l: 0.25 + Math.random() * 0.45 }); }
    const R = (hot ? 30 : 23) + Math.random() * 6, h = c.createRadialGradient(x, y, 0, x, y, R); h.addColorStop(0, '#fffbe0'); h.addColorStop(0.25, '#ffd45a'); h.addColorStop(0.6, hot ? '#ff3a1480' : '#ff7a1466'); h.addColorStop(1, '#ff400000'); c.fillStyle = h; c.fillRect(x - R, y - R, R * 2, R * 2);
    for (let i = sparks.length - 1; i >= 0; i--) { const s = sparks[i]; s.t += dt; if (s.t > s.l) { sparks.splice(i, 1); continue; } s.vy += 260 * dt; s.x += s.vx * dt; s.y += s.vy * dt; const k = 1 - s.t / s.l; c.strokeStyle = `rgba(255,${120 + 120 * k | 0},${60 * k | 0},${k})`; c.lineWidth = 1.8 * k + 0.4; c.beginPath(); c.moveTo(s.x, s.y); c.lineTo(s.x - s.vx * 0.035, s.y - s.vy * 0.035); c.stroke(); }
    c.globalCompositeOperation = 'source-over';
  }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; sparks.length = 0; sfx.sizzle && sfx.sizzle(false); c.clearRect(0, 0, W, H); }
  // paused: an action is playing; the rope keeps its place and only glows
  return function fuse(sec, paused = false) {
    if (sec === null || sec > warn) { if (left !== null) { left = null; f.className = ''; pill.className = ''; stop(); } return; }
    if (left === null || paused !== held) sfx.sizzle && sfx.sizzle(!paused); held = paused; left = sec; at = performance.now(); const urgent = sec <= 5; f.className = pill.className = urgent ? 'on urgent' : 'on'; pill.textContent = `${Math.ceil(sec)}`;
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
  };
}

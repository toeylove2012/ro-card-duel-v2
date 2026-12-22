// All game sound goes through ONE AudioContext (browsers cap how many a page may open, and phones pay for each one).
let AC = null;
export function audioCtx() {
  try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); return AC; } catch { return null; }
}
const flag = (key) => { try { return localStorage.getItem(key) === '1'; } catch { return false; } };
const keep = (key, on) => { try { localStorage.setItem(key, on ? '1' : '0'); } catch {} };
let MUTED = flag('ro_duel_mute_v2'), BGM_ON = flag('ro_duel_bgm_v2');
export const isMuted = () => MUTED;
export function toggleMuted() { MUTED = !MUTED; keep('ro_duel_mute_v2', MUTED); return MUTED; }
export const isBgmOn = () => BGM_ON;
export function toggleBgm() { BGM_ON = !BGM_ON; keep('ro_duel_bgm_v2', BGM_ON); bgmPlay(BGM_ON); return BGM_ON; }

// Procedural fantasy BGM (WebAudio): slow pad + arpeggio loop.
let BGM = null;
export function bgmPlay(on) {
  if (!on) { if (BGM) { clearInterval(BGM.t); BGM.g.gain.linearRampToValueAtTime(0, BGM.ac.currentTime + 0.4); const b = BGM; setTimeout(() => { try { b.g.disconnect(); } catch {} }, 600); BGM = null; } return false; }
  if (BGM) return true;
  try {
    const ac = audioCtx(); if (!ac) return false; const g = ac.createGain(); g.gain.value = 0.05; g.connect(ac.destination);
    const chords = [[220, 261.6, 329.6], [174.6, 220, 261.6], [196, 246.9, 293.7], [164.8, 207.7, 246.9]];
    let step = 0;
    const note = (f, d, type, vol) => { const o = ac.createOscillator(), e = ac.createGain(); o.type = type; o.frequency.value = f; e.gain.setValueAtTime(0.0001, ac.currentTime); e.gain.linearRampToValueAtTime(vol, ac.currentTime + 0.05); e.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + d); o.connect(e); e.connect(g); o.start(); o.stop(ac.currentTime + d + 0.05); };
    const tick = () => { const ch = chords[Math.floor(step / 8) % 4], i = step % 8; if (i === 0) ch.forEach((f) => note(f / 2, 3.6, 'sine', 0.6)); note(ch[[0, 1, 2, 1, 2, 1, 0, 1][i]] * 2, 0.9, 'triangle', 0.35); step++; };
    tick(); BGM = { ac, g, t: setInterval(tick, 450) };
    return true;
  } catch { return false; }
}

function tone(f, d = 0.12, type = 'sine', vol = 0.06, slide = 0) {
  if (MUTED) return;
  const AC = audioCtx(); if (!AC) return;
  try {
    const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.value = f;
    if (slide) o.frequency.linearRampToValueAtTime(f + slide, AC.currentTime + d);
    g.gain.value = vol; g.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + d);
    o.connect(g); g.connect(AC.destination); o.start(); o.stop(AC.currentTime + d);
  } catch {}
}
// ---- RO-style refine sounds (WebAudio synth; silent when muted) ----
const acx = () => (MUTED ? null : audioCtx());
function noiseHit(ac, t, dur, freq, q, vol, type = 'bandpass') {
  const n = Math.max(1, Math.floor(ac.sampleRate * dur)), buf = ac.createBuffer(1, n, ac.sampleRate), ch = buf.getChannelData(0);
  for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(), gn = ac.createGain();
  src.buffer = buf; f.type = type; f.frequency.value = freq; f.Q.value = q; gn.gain.value = vol;
  src.connect(f); f.connect(gn); gn.connect(ac.destination); src.start(t);
}
function partial(ac, t, freq, dur, vol, type = 'sine', slide = 0) {
  const o = ac.createOscillator(), gn = ac.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(vol, t + 0.004); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(gn); gn.connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
}
// hammer on anvil: bright noise crack + inharmonic metal partials + low thump
function anvilClang(ac, t) {
  noiseHit(ac, t, 0.07, 3200, 1.2, 0.35);
  [1180, 1735, 2610, 3480].forEach((f, i) => partial(ac, t, f, 0.55 - i * 0.09, 0.05 / (i + 1), 'triangle'));
  partial(ac, t, 130, 0.16, 0.18, 'sine', -60);
}
function refineSfx(ok) {
  const ac = acx(); if (!ac) return;
  const t = ac.currentTime + 0.02;
  anvilClang(ac, t + 0.18); anvilClang(ac, t + 0.6); // synced to the two hammer strikes of rfHammerDouble (18% / 58% of 1.02s)
  const r = t + 1.06;
  if (ok) { // clear bell + rising fanfare
    [[1318.5, 0], [1568, 0.09], [2093, 0.18], [2637, 0.3]].forEach(([f, d]) => { partial(ac, r + d, f, 0.9, 0.06, 'sine'); partial(ac, r + d, f * 2.01, 0.5, 0.015, 'sine'); });
    partial(ac, r, 523.25, 0.9, 0.04, 'triangle'); partial(ac, r + 0.3, 784, 1.0, 0.035, 'triangle');
  } else { // dull crack + shatter + heavy drop
    noiseHit(ac, r, 0.32, 900, 0.6, 0.45, 'lowpass'); noiseHit(ac, r + 0.03, 0.4, 4200, 0.8, 0.18);
    partial(ac, r, 92, 0.5, 0.22, 'sine', -50); partial(ac, r, 220, 0.45, 0.05, 'sawtooth', -150);
  }
}
export function mvpDropSfx() {
  const ac = acx(); if (!ac) return;
  const t = ac.currentTime + 0.05;
  noiseHit(ac, t, 0.5, 6000, 0.7, 0.06, 'highpass'); // rising shimmer of the light pillar
  [[2093, 0.35], [2637, 0.55]].forEach(([f, d]) => { partial(ac, t + d, f, 1.6, 0.06, 'sine'); partial(ac, t + d, f * 2.76, 0.9, 0.012, 'sine'); partial(ac, t + d, f * 5.4, 0.5, 0.006, 'sine'); }); // bell
  [[523.25, 0.95], [659.25, 1.07], [783.99, 1.19], [1046.5, 1.33]].forEach(([f, d]) => partial(ac, t + d, f, 0.42, 0.07, 'triangle')); // fanfare
  [523.25, 659.25, 783.99, 1046.5].forEach((f) => partial(ac, t + 1.55, f, 1.4, 0.045, 'triangle'));
  partial(ac, t + 1.55, 261.63, 1.4, 0.05, 'sawtooth');
}
export const SFX = {
  play: () => tone(440, 0.12, 'triangle'), hit: () => tone(140, 0.14, 'sawtooth', 0.07, -60), heal: () => tone(660, 0.18, 'sine', 0.05, 220),
  die: () => tone(180, 0.25, 'square', 0.04, -120), win: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.25, 'triangle', 0.07), i * 130)),
  lose: () => [330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'sawtooth', 0.05), i * 160)), turn: () => tone(520, 0.1, 'sine', 0.04), pop: () => tone(900, 0.08, 'square', 0.03),
  ultInhale: () => { tone(140, 0.6, 'sine', 0.06, 340); [293.7, 440, 587.3].forEach((f, i) => setTimeout(() => tone(f, 1.2, 'triangle', 0.03), 350 + i * 70)); }, ultBoom: () => { tone(132, 0.9, 'sine', 0.12, -96); tone(66, 1.0, 'triangle', 0.1, -32); [523.3, 659.3, 784, 1046.5, 1568].forEach((f, i) => setTimeout(() => tone(f, 0.8, 'triangle', 0.04), 40 + i * 45)); }, trapTrigger: () => { tone(190, 0.12, 'sawtooth', 0.07, 480); tone(1180, 0.4, 'triangle', 0.06); },
  refine: (ok) => refineSfx(ok),
  coin: () => tone(1200, 0.1, 'square', 0.04), fire: () => tone(220, 0.25, 'sawtooth', 0.05, 200), ice: () => tone(1000, 0.2, 'triangle', 0.05, -500), lightning: () => tone(300, 0.15, 'square', 0.05, 600), silence: () => tone(200, 0.2, 'sine', 0.04, -100), quest: () => tone(784, 0.2, 'triangle', 0.05, 200)
};

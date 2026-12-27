// All game sound goes through ONE AudioContext (browsers cap how many a page may open, and phones pay for each one).
import { meleeOf, MELEE_SOUND } from '../classic/melee.js';
import { themeOf, partOf, playTheme } from './theme.js';
import { play as playSample, playLayers, listenSounds, loadSamples, weaponOf, spellOf, hitOf, speak } from './samples.js';
let AC = null;
export function audioCtx() {
  try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended' || AC.state === 'interrupted') AC.resume()?.catch?.(() => {}); return AC; /* 'interrupted': iPhone, after a call or Siri */ } catch { return null; }
}
// everything meets in one limiter: a sweep that hits seven units plus a Legendary landing must not clip
const OUT = new WeakMap();
export function out(ac) {
  let n = OUT.get(ac); if (n) return n;
  n = ac.createDynamicsCompressor(); n.threshold.value = -7; n.knee.value = 5; n.ratio.value = 12; n.attack.value = 0.002; n.release.value = 0.16;
  // the limiter needs 2 ms to react, and a layered blow is over the top before that: a soft clipper rounds those peaks off (straight up to 0.8, never past 1)
  const pre = ac.createGain(), clip = ac.createWaveShaper(), N = 2049, c = new Float32Array(N); pre.gain.value = 0.5; // the curve covers -2 .. 2
  for (let i = 0; i < N; i++) { const x = (i / (N - 1)) * 4 - 2, a = Math.abs(x); c[i] = a < 0.8 ? x : Math.sign(x) * (0.8 + 0.19 * Math.tanh((a - 0.8) / 0.19)); }
  clip.curve = c; n.connect(pre); pre.connect(clip); clip.connect(ac.destination); n.music = ac.createGain(); n.music.gain.value = MUTED ? 0 : 1; n.music.connect(pre); OUT.set(ac, n); return n; // music joins behind the limiter: a loud song must not press the blows down, nor they the song
}
export const primeAudio = () => loadSamples(audioCtx()); // starts loading the recorded sounds (match, pack opening)
const flag = (key) => { try { return localStorage.getItem(key) === '1'; } catch { return false; } };
const keep = (key, on) => { try { localStorage.setItem(key, on ? '1' : '0'); } catch {} };
let MUTED = flag('ro_duel_mute_v2'), BGM_ON = flag('ro_duel_bgm_v2');
export const isMuted = () => MUTED;
export function toggleMuted() { MUTED = !MUTED; keep('ro_duel_mute_v2', MUTED); hush(); return MUTED; }
// Sound off = nothing is heard, the music included; it waits where it is and goes on from there
function hush() {
  if (AC && OUT.has(AC)) { const g = out(AC).music.gain; g.cancelScheduledValues(AC.currentTime); g.setTargetAtTime(MUTED ? 0 : 1, AC.currentTime, 0.015); }
  if (BGM && BGM.theme) BGM.theme.hold(MUTED); else if (BGM) { clearTimeout(BGM.t); if (!MUTED) BGM.play(); } else if (WANT && !MUTED) bgmPlay(true);
}
export const isBgmOn = () => BGM_ON;
export function toggleBgm() { BGM_ON = !BGM_ON; keep('ro_duel_bgm_v2', BGM_ON); bgmPlay(BGM_ON); return BGM_ON; }

// Procedural fantasy BGM (WebAudio): slow pad + arpeggio loop.
let BGM = null, THEME = null, WANT = false; // WANT: a match asked for music (it may be muted right now)
// before bgmPlay; [] = none. heroIds: the 1st jobs of both, jobs: which job each has now (1, 2, 3)
export const setTheme = (heroIds, url, jobs = []) => { const t = themeOf(heroIds), side = heroIds.findIndex((id) => t && themeOf([id]) === t); THEME = t && { ...partOf(t, jobs[side] || 1), url: url(t.src), song: t, side, job: jobs[side] || 1 }; };
export const themeJob = (side, job) => { if (!THEME || !THEME.jobs || side !== THEME.side || job === THEME.job) return; THEME = { ...THEME, ...partOf(THEME.song, job), job }; if (BGM && BGM.theme) BGM.theme.turn(THEME); }; // a job change
export const bgmNow = () => BGM && BGM.theme;
const BEAT = 0.45, AHEAD = 0.7; // seconds
export function bgmPlay(on) {
  WANT = !!on;
  if (!on) { if (BGM && BGM.theme) { BGM.theme.stop(); listenSounds(null); BGM = null; } else if (BGM) { clearTimeout(BGM.t); BGM.g.gain.linearRampToValueAtTime(0, BGM.ac.currentTime + 0.4); const b = BGM; setTimeout(() => { try { b.g.disconnect(); } catch {} }, 600); BGM = null; } return false; }
  if (BGM) return true; if (MUTED) return false; // nothing is streamed that nobody hears; hush() starts it
  try {
    const ac = audioCtx(); if (!ac) return false; if (THEME) { BGM = { ac, theme: playTheme(THEME, ac, out(ac).music, THEME.url, THEME.job > 1) }; listenSounds(BGM.theme.duck); return true; }
    const g = ac.createGain(); g.gain.value = 0.05; g.connect(out(ac).music);
    const chords = [[220, 261.6, 329.6], [174.6, 220, 261.6], [196, 246.9, 293.7], [164.8, 207.7, 246.9]];
    let step = 0, at = 0;
    const note = (t, f, d, type, vol) => { const o = ac.createOscillator(), e = ac.createGain(); o.type = type; o.frequency.value = f; e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(vol, t + 0.05); e.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(e); e.connect(g); o.start(t); o.stop(t + d + 0.05); };
    const beat = (t) => { const ch = chords[Math.floor(step / 8) % 4], i = step % 8; if (i === 0) ch.forEach((f) => note(t, f / 2, 3.6, 'sine', 0.6)); note(t, ch[[0, 1, 2, 1, 2, 1, 0, 1][i]] * 2, 0.9, 'triangle', 0.35); step++; };
    // written into the audio clock a little ahead of time: a busy frame cannot make it stumble
    const me = BGM = { ac, g, t: 0, play() { at = Math.max(at, ac.currentTime + 0.05); const look = () => { if (BGM !== me || MUTED) return; if (at < ac.currentTime) at = ac.currentTime + 0.05; while (at < ac.currentTime + AHEAD) { beat(at); at += BEAT; } me.t = setTimeout(look, 200); }; look(); } }; me.play();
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
    o.connect(g); g.connect(out(AC)); o.start(); o.stop(AC.currentTime + d);
  } catch {}
}
// ---- RO-style refine sounds (WebAudio synth; silent when muted) ----
const acx = () => (MUTED ? null : audioCtx());
function noiseHit(ac, t, dur, freq, q, vol, type = 'bandpass') {
  const n = Math.max(1, Math.floor(ac.sampleRate * dur)), buf = ac.createBuffer(1, n, ac.sampleRate), ch = buf.getChannelData(0);
  for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(), gn = ac.createGain();
  src.buffer = buf; f.type = type; f.frequency.value = freq; f.Q.value = q; gn.gain.value = vol;
  src.connect(f); f.connect(gn); gn.connect(out(ac)); src.start(t);
}
function partial(ac, t, freq, dur, vol, type = 'sine', slide = 0) {
  const o = ac.createOscillator(), gn = ac.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(vol, t + 0.004); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(gn); gn.connect(out(ac)); o.start(t); o.stop(t + dur + 0.02);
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
// ---- spell and combat sounds: every element has its own material (synthesised; silent when muted) ----
let noiseBuf = null;
function noise(ac, t, dur, { f = 1000, to = f, q = 0.8, vol = 0.2, type = 'lowpass', attack = 0.005 } = {}) { // one shared noise buffer, shaped by a moving filter
  if (!noiseBuf || noiseBuf.sampleRate !== ac.sampleRate) { noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const c = noiseBuf.getChannelData(0); for (let i = 0; i < c.length; i++) c[i] = Math.random() * 2 - 1; }
  const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf; s.loop = true; b.type = type; b.Q.value = q;
  b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(Math.max(40, to), t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(b); b.connect(g); g.connect(out(ac)); s.start(t, Math.random()); s.stop(t + dur + 0.02);
}
const thump = (ac, t, vol, f = 120, dur = 0.28) => partial(ac, t, f, dur, vol, 'sine', -f * 0.65);
const chime = (ac, t, fs, vol, gap = 0.04, dur = 0.7) => fs.forEach((f, i) => { partial(ac, t + i * gap, f, dur, vol, 'sine'); partial(ac, t + i * gap, f * 2.76, dur * 0.4, vol * 0.25, 'sine'); });
const VOICE = {
  cast: { fire: (a, t) => noise(a, t, 0.42, { f: 240, to: 1500, vol: 0.13, attack: 0.3 }), ice: (a, t) => { noise(a, t, 0.4, { f: 2600, to: 7000, vol: 0.05, type: 'highpass', attack: 0.3 }); chime(a, t + 0.08, [1568, 2093], 0.02); }, lightning: (a, t) => { for (let i = 0; i < 5; i++) noise(a, t + i * 0.075, 0.05, { f: 3800, vol: 0.05, type: 'bandpass', q: 2 }); },
    holy: (a, t) => chime(a, t, [523, 659, 784], 0.03, 0.09), heal: (a, t) => chime(a, t, [587, 740, 880], 0.03, 0.08), poison: (a, t) => { for (let i = 0; i < 4; i++) partial(a, t + i * 0.09, 210 + i * 55, 0.1, 0.05, 'sine', 160); }, shadow: (a, t) => { partial(a, t, 82, 0.5, 0.09, 'sawtooth', 50); noise(a, t, 0.45, { f: 900, to: 200, vol: 0.09, attack: 0.25 }); },
    other: (a, t) => { partial(a, t, 330, 0.4, 0.035, 'triangle', 330); noise(a, t, 0.36, { f: 700, to: 2400, vol: 0.04, type: 'bandpass', attack: 0.24 }); } },
  throw: { fire: (a, t) => noise(a, t, 0.36, { f: 1900, to: 420, vol: 0.2, attack: 0.08 }), lightning: (a, t) => { noise(a, t, 0.22, { f: 6200, to: 900, vol: 0.24, type: 'bandpass', q: 0.6, attack: 0.002 }); partial(a, t, 1300, 0.12, 0.05, 'sawtooth', -1100); }, bullet: (a, t) => { noise(a, t, 0.12, { f: 3400, to: 500, vol: 0.3, attack: 0.001 }); thump(a, t, 0.16, 180, 0.1); }, arrow: (a, t) => { noise(a, t, 0.16, { f: 4200, to: 1500, vol: 0.09, type: 'bandpass', q: 1.6, attack: 0.02 }); partial(a, t, 420, 0.08, 0.05, 'triangle', -200); }, other: (a, t) => noise(a, t, 0.3, { f: 2600, to: 700, vol: 0.09, type: 'bandpass', attack: 0.06 }) },
  impact: { fire: (a, t, k) => { noise(a, t, 0.6, { f: 1500, to: 90, vol: 0.34 * k }); thump(a, t, 0.24 * k, 105, 0.4); noise(a, t + 0.08, 0.7, { f: 3000, to: 900, vol: 0.05, type: 'highpass', attack: 0.05 }); }, ice: (a, t, k) => { noise(a, t, 0.26, { f: 5200, vol: 0.13 * k, type: 'highpass' }); chime(a, t, [2093, 2637, 3136, 3951], 0.028 * k, 0.028, 0.5); thump(a, t, 0.09 * k, 170, 0.14); },
    lightning: (a, t, k) => { noise(a, t, 0.4, { f: 4600, to: 160, vol: 0.32 * k, attack: 0.001 }); thump(a, t, 0.18 * k, 90, 0.34); }, holy: (a, t, k) => { chime(a, t, [784, 1047, 1319, 1568], 0.05 * k, 0.035, 1); thump(a, t, 0.11 * k, 130, 0.3); }, heal: (a, t, k) => chime(a, t, [659, 880, 1109, 1319], 0.04 * k, 0.06, 0.9), poison: (a, t, k) => { noise(a, t, 0.3, { f: 900, to: 240, vol: 0.2 * k }); for (let i = 0; i < 5; i++) partial(a, t + 0.05 + i * 0.06, 180 + Math.random() * 240, 0.08, 0.05, 'sine', 190); },
    shadow: (a, t, k) => { noise(a, t, 0.45, { f: 2400, to: 130, vol: 0.22 * k, type: 'bandpass', q: 0.8 }); partial(a, t, 98, 0.5, 0.13 * k, 'sawtooth', -50); }, arrow: (a, t, k) => { noise(a, t, 0.09, { f: 2200, vol: 0.2 * k }); thump(a, t, 0.13 * k, 200, 0.1); }, bullet: (a, t, k) => { noise(a, t, 0.16, { f: 3800, to: 500, vol: 0.2 * k }); partial(a, t, 2300, 0.14, 0.03, 'triangle', -900); }, other: (a, t, k) => { noise(a, t, 0.24, { f: 1700, to: 200, vol: 0.22 * k }); thump(a, t, 0.17 * k, 120, 0.24); } }
};
let lastVoice = 0, voices = 0;
function voice(fn) { // at most a handful of sounds in the same instant (a sweep hits seven units at once)
  const ac = acx(); if (!ac) return; const now = ac.currentTime; if (now - lastVoice > 0.06) { voices = 0; lastVoice = now; } if (++voices > 5) return; try { fn(ac, now + 0.005); } catch {}
}
const spoken = (kind) => (style, k = 1) => voice((ac, t) => (VOICE[kind][style] || VOICE[kind].other)(ac, t, Math.min(1.5, k)));
const COMBAT = {
  cast: spoken('cast'), throw: spoken('throw'), impact: spoken('impact'),
  aoe: (style, p = 1) => { VOICE_AOE(style, p); },
  blow: (k = 1) => voice((a, t) => { noise(a, t, 0.13, { f: 2600, to: 320, vol: 0.24 * Math.min(1.5, k) }); thump(a, t, 0.24 * Math.min(1.4, k), 150, 0.2); partial(a, t, 1500, 0.1, 0.025, 'triangle', -700); }),
  land: (k = 1) => voice((a, t) => { thump(a, t, Math.min(0.34, 0.13 * k), 105, 0.24 + 0.05 * k); noise(a, t, 0.22 + 0.06 * k, { f: 620, to: 130, vol: Math.min(0.3, 0.12 * k) }); }),
  charge: () => voice((a, t) => { partial(a, t, 260, 0.4, 0.03, 'triangle', 640); noise(a, t, 0.38, { f: 900, to: 5200, vol: 0.035, type: 'bandpass', attack: 0.3 }); }),
  shatter: () => voice((a, t) => { noise(a, t, 0.34, { f: 4200, vol: 0.16, type: 'highpass' }); chime(a, t, [2349, 3136, 3729, 2794], 0.03, 0.03, 0.4); thump(a, t, 0.1, 190, 0.12); }),
  crumble: () => voice((a, t) => { noise(a, t, 0.5, { f: 1100, to: 120, vol: 0.2 }); for (let i = 0; i < 5; i++) noise(a, t + 0.05 + i * 0.05, 0.05, { f: 700 + Math.random() * 900, vol: 0.09, type: 'bandpass', q: 2 }); }),
  mend: () => voice((a, t) => chime(a, t, [659, 880, 1319], 0.035, 0.07, 0.8)), buff: () => voice((a, t) => chime(a, t, [523, 784, 1047], 0.03, 0.05, 0.5))
};
function VOICE_AOE(style, p) { voice((a, t) => { noise(a, t, 0.8, { f: 500, to: 1700, vol: 0.12, attack: 0.35 }); (VOICE.impact[style] || VOICE.impact.other)(a, t + 0.42, 0.7 + 0.5 * p); thump(a, t + 0.42, 0.2 + 0.1 * p, 80, 0.55); }); }
// the Colossus film: long quiet, short steel. Each has its own beat in stage/film.js
const direct = (fn) => (...x) => { const ac = acx(); if (ac) try { fn(ac, ac.currentTime + 0.005, ...x); } catch {} };
const steel = (a, t, f, vol, dur) => [1, 1.47, 2.09, 2.56, 3.38].forEach((k, i) => partial(a, t, f * k, dur / (1 + i * 0.45), vol / (1 + i * 0.7), 'sine', -f * k * 0.02));
const FILM = {
  filmDrain: direct((a, t) => { noise(a, t, 0.5, { f: 5200, to: 140, vol: 0.16 }); partial(a, t, 150, 0.6, 0.14, 'sine', -95); }),
  // ARISE: a ring in the ears while the air is gone, then the floor drops out
  loom: direct((a, t) => { partial(a, t, 47, 1.7, 0.16, 'sine', -7); partial(a, t, 70.5, 1.5, 0.05, 'triangle', -8); [0.05, 0.3, 0.95, 1.2].forEach((d, i) => thump(a, t + d, 0.2, 62, i % 2 ? 0.16 : 0.24)); }), // stage/aura.js: this aim ends the match
  stamp: direct((a, t, i = 0) => { thump(a, t, 0.16, 150 - i * 8, 0.42); noise(a, t, 0.05, { f: 2400, to: 700, vol: 0.12 }); }), // the result screen: a stamp comes down
  kneel: direct((a, t) => { thump(a, t + 0.08, 0.2, 90, 0.22); noise(a, t, 0.16, { f: 700, to: 260, vol: 0.04, attack: 0.04 }); }),
  arisePing: direct((a, t) => { [3520, 5274, 7040].forEach((f, i) => partial(a, t, f, 0.5 - i * 0.1, 0.030 - i * 0.008, 'sine')); thump(a, t, 0.42, 120, 0.12); }),
  ariseDrop: direct((a, t) => { thump(a, t, 0.62, 150, 0.9); thump(a, t + 0.12, 0.5, 64, 0.8); for (let i = 0; i < 6; i++) partial(a, t + 0.06 + i * 0.075, 46 - i * 2, 0.16, 0.13 - i * 0.015, 'sawtooth', 6); noise(a, t, 0.7, { f: 1400, to: 70, vol: 0.2 }); }),
  filmEyes: direct((a, t) => { thump(a, t, 0.5, 58, 0.5); thump(a, t + 0.3, 0.36, 52, 0.5); partial(a, t, 41, 1.0, 0.10, 'sawtooth', 6); noise(a, t + 0.1, 0.62, { f: 900, to: 7200, vol: 0.045, type: 'bandpass', attack: 0.5 }); }),
  filmInk: direct((a, t) => { noise(a, t, 0.32, { f: 3600, to: 300, vol: 0.26, attack: 0.01 }); thump(a, t + 0.12, 0.55, 72, 0.7); noise(a, t + 0.12, 0.10, { f: 1900, vol: 0.3 }); thump(a, t + 0.62, 0.3, 64, 0.5); }),
  filmCut: direct((a, t, i) => { noise(a, t, 0.10, { f: 7800, to: 2400, vol: 0.26, type: 'highpass', attack: 0.002 }); noise(a, t, 0.16, { f: 1400, to: 260, vol: 0.20 }); steel(a, t, 1480 + (i % 4) * 210, 0.035, 0.34); thump(a, t, 0.24, 130, 0.12); }),
  filmSheath: direct((a, t) => { noise(a, t + 0.05, 0.66, { f: 2600, to: 6400, vol: 0.035, type: 'bandpass', q: 5, attack: 0.3 }); steel(a, t + 0.02, 2350, 0.022, 0.8); }),
  filmClick: direct((a, t) => { noise(a, t, 0.03, { f: 5200, vol: 0.34, type: 'bandpass', q: 1.5, attack: 0.001 }); steel(a, t, 2940, 0.05, 0.5); }),
  filmSun: direct((a, t) => { noise(a, t, 0.32, { f: 180, to: 3400, vol: 0.22, attack: 0.28 }); partial(a, t, 82, 0.32, 0.16, 'sawtooth', 170); }),
  filmBlast: direct((a, t) => { noise(a, t, 1.9, { f: 3400, to: 60, vol: 0.42, attack: 0.002 }); thump(a, t, 0.46, 92, 1.3); thump(a, t + 0.05, 0.45, 48, 1.8); noise(a, t + 0.2, 1.6, { f: 1200, to: 200, vol: 0.12, type: 'bandpass', attack: 0.2 }); for (let i = 0; i < 9; i++) noise(a, t + 0.3 + i * 0.11, 0.05, { f: 900 + Math.random() * 2600, vol: 0.05, type: 'bandpass', q: 3 }); })
};
// board toys, the opening and the burning rope
const TOY = {
  pop: (a, t, n = 1) => { partial(a, t, 300 + n * 60, 0.16, 0.12, 'sine', 420); partial(a, t + 0.02, 620 + n * 90, 0.08, 0.05, 'sine', 300); }, burst: (a, t) => { for (let i = 0; i < 6; i++) partial(a, t + i * 0.045, 500 + i * 150, 0.09, 0.07, 'sine', 380); noise(a, t, 0.12, { f: 2400, vol: 0.08, type: 'bandpass' }); },
  lantern: (a, t, on) => { noise(a, t, on ? 0.35 : 0.14, { f: on ? 500 : 900, to: on ? 1900 : 200, vol: 0.09, attack: 0.02 }); if (on) chime(a, t + 0.05, [880, 1175], 0.015, 0.08, 0.6); }, stone: (a, t) => { thump(a, t, 0.26, 62, 0.8); partial(a, t, 74, 1.1, 0.09, 'triangle', -14); noise(a, t, 0.5, { f: 420, to: 120, vol: 0.1 }); },
  crystal: (a, t) => chime(a, t, [1568, 2093, 2637, 3136], 0.035, 0.06, 1.2), gems: (a, t, n) => { if (typeof n === 'number') { const f = [523, 587, 659, 784, 880, 1047][Math.max(0, n - 1) % 6]; chime(a, t, [f, f * 2, f * 3], 0.02, 0.09, 1.2); return; } chime(a, t, [1175, 1568, 1976, 2637], 0.035, 0.05, 1.3); thump(a, t, 0.08, 210, 0.16); }, // tapped again and again it climbs a pentatonic scale
  chord: (a, t) => chime(a, t, [523, 659, 784, 1047, 1319, 1568], 0.05, 0.07, 1.8), offkey: (a, t) => chime(a, t, [1245, 1319, 1109, 1760], 0.06, 0.05, 0.5), love: (a, t) => chime(a, t, [784, 988, 1175, 1568], 0.07, 0.07, 0.8), munch: (a, t) => { for (let i = 0; i < 3; i++) noise(a, t + i * 0.13, 0.06, { f: 2200, to: 900, vol: 0.09, type: 'bandpass' }); },
  coin: (a, t) => { chime(a, t, [1976, 2637], 0.07, 0.055, 0.4); partial(a, t, 3950, 0.05, 0.03, 'sine', 0); }, rustle: (a, t) => { for (let i = 0; i < 3; i++) noise(a, t + i * 0.06, 0.12, { f: 3000, to: 1500, vol: 0.05, type: 'bandpass', attack: 0.03 }); chime(a, t + 0.08, [1319, 1568, 1976], 0.06, 0.035, 0.7); }, runes: (a, t, n = 0) => { const f = [523, 659, 784, 1047][n % 4]; chime(a, t, [f, f * 1.5, f * 2], 0.06, 0.06, 1.1); }, // the bottom right corner
  squeak: (a, t, n = 0) => { partial(a, t, 900 + (n % 3) * 140, 0.09, 0.06, 'sine', 520); partial(a, t + 0.1, 1300 + (n % 3) * 160, 0.1, 0.05, 'sine', -260); }, puff: (a, t) => noise(a, t, 0.32, { f: 1500, to: 300, vol: 0.08, attack: 0.02 }), splutter: (a, t) => { for (let i = 0; i < 4; i++) noise(a, t + i * 0.1, 0.07, { f: 900 + i * 260, to: 420, vol: 0.09, type: 'bandpass' }); },
  clatter: (a, t) => { for (let i = 0; i < 5; i++) thump(a, t + i * 0.07 + Math.random() * 0.02, 0.09, 260 + Math.random() * 180, 0.07); }, pages: (a, t) => { for (let i = 0; i < 4; i++) noise(a, t + i * 0.08, 0.1, { f: 3400, to: 1600, vol: 0.05, type: 'bandpass', attack: 0.03 }); }, boing: (a, t) => { partial(a, t, 220, 0.3, 0.12, 'sine', 160); partial(a, t + 0.14, 300, 0.22, 0.07, 'sine', -120); }, wisp: (a, t) => chime(a, t, [1760, 2093, 2349], 0.07, 0.035, 0.7),
  water: (a, t) => { noise(a, t, 0.5, { f: 1500, to: 520, vol: 0.13, attack: 0.02 }); for (let i = 0; i < 7; i++) partial(a, t + 0.08 + i * 0.06, 620 + Math.random() * 900, 0.08, 0.035, 'sine', 420); },
  bell: (a, t, n = 0) => { const f = [392, 440, 494][n % 3]; [[1, 0.07, 2.2], [2.02, 0.035, 1.5], [2.98, 0.022, 1], [4.2, 0.012, 0.6]].forEach(([k, v, d]) => chime(a, t, [f * k], v, 0.01, d)); }, gate: (a, t) => { thump(a, t, 0.2, 150, 0.12); thump(a, t + 0.17, 0.2, 140, 0.14); chime(a, t + 0.34, [784, 1175], 0.02, 0.08, 0.6); }, book: (a, t) => { noise(a, t, 0.2, { f: 3200, to: 1300, vol: 0.07, type: 'bandpass', attack: 0.04 }); chime(a, t + 0.1, [880, 1319, 1760], 0.02, 0.07, 0.8); },
  apple: (a, t) => { for (let i = 0; i < 4; i++) thump(a, t + i * 0.08, 0.14 - i * 0.025, 230 + i * 30, 0.09); }, rose: (a, t) => { noise(a, t, 0.45, { f: 2600, to: 5200, vol: 0.035, type: 'bandpass', attack: 0.12 }); chime(a, t + 0.05, [1319, 1760], 0.016, 0.09, 0.8); },
  candle: (a, t) => { noise(a, t, 0.4, { f: 600, to: 2100, vol: 0.1, attack: 0.05 }); }, brazier: (a, t) => { noise(a, t, 0.7, { f: 420, to: 2400, vol: 0.18, attack: 0.05 }); thump(a, t, 0.13, 88, 0.4); }, rubble: (a, t) => { partial(a, t, 180, 0.7, 0.05, 'sawtooth', -90); noise(a, t, 0.6, { f: 700, to: 200, vol: 0.09, attack: 0.15 }); }
};
let fire = null; // the rope's crackle: one looped noise with random gusts
function sizzle(on) {
  const ac = acx(); if (fire) { try { fire.g.gain.linearRampToValueAtTime(0.0001, fire.ac.currentTime + 0.15); fire.s.stop(fire.ac.currentTime + 0.2); } catch {} fire = null; } if (!on || !ac) return;
  try { const n = ac.sampleRate * 2, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); let v = 0.3; for (let i = 0; i < n; i++) { if (i % 900 === 0) v = Math.random() < 0.18 ? 1 : 0.16 + Math.random() * 0.2; d[i] = (Math.random() * 2 - 1) * v; }
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; s.loop = true; f.type = 'bandpass'; f.frequency.value = 4200; f.Q.value = 0.7; g.gain.value = 0.0001; g.gain.linearRampToValueAtTime(0.05, ac.currentTime + 0.4); s.connect(f); f.connect(g); g.connect(out(ac)); s.start(); fire = { s, g, ac }; } catch {}
}
const SYNTH = {
  ...COMBAT, ...FILM, sizzle, toy: (k, x) => voice((a, t) => TOY[k](a, t, x)),
  vsSlam: () => voice((a, t) => { thump(a, t, 0.5, 70, 0.9); noise(a, t, 0.4, { f: 2600, to: 160, vol: 0.3 }); steel(a, t, 1180, 0.05, 1.1); }), coinFlip: () => voice((a, t) => { steel(a, t, 2600, 0.035, 0.5); for (let i = 0; i < 7; i++) partial(a, t + 0.05 + i * 0.075, 3100, 0.04, 0.012, 'sine'); }),
  play: () => voice((a, t) => noise(a, t, 0.16, { f: 1500, to: 4200, vol: 0.07, type: 'bandpass', attack: 0.05 })), hit: () => tone(140, 0.14, 'sawtooth', 0.07, -60), heal: () => tone(660, 0.18, 'sine', 0.05, 220),
  die: () => COMBAT.crumble(), cutin: () => voice((a, t) => { noise(a, t, 0.3, { f: 700, to: 6500, vol: 0.14, type: 'bandpass', attack: 0.12 }); thump(a, t + 0.12, 0.26, 85, 0.5); chime(a, t + 0.14, [1175, 1760, 2349], 0.03, 0.02, 0.9); }), win: () => voice((a, t) => { thump(a, t, 0.34, 90, 0.7); noise(a, t, 0.7, { f: 900, to: 6000, vol: 0.12, type: 'bandpass', attack: 0.25 });
    [[392, 0.1], [523.25, 0.28], [659.25, 0.46], [783.99, 0.64]].forEach(([f, d]) => { partial(a, t + d, f, 0.5, 0.07, 'triangle'); partial(a, t + d, f / 2, 0.5, 0.04, 'sawtooth'); }); thump(a, t + 0.86, 0.3, 80, 0.8);
    [523.25, 659.25, 783.99, 1046.5].forEach((f) => { partial(a, t + 0.86, f, 1.9, 0.05, 'triangle'); partial(a, t + 0.86, f * 2, 1.2, 0.014, 'sine'); }); chime(a, t + 1.0, [2093, 2637, 3136], 0.02, 0.09, 1.2); }),
  lose: () => voice((a, t) => { thump(a, t, 0.36, 74, 1.1); noise(a, t, 1.4, { f: 700, to: 90, vol: 0.2 }); [[311.1, 0.15], [261.6, 0.5], [207.7, 0.85], [130.8, 1.2]].forEach(([f, d]) => { partial(a, t + d, f, 1.1, 0.06, 'triangle'); partial(a, t + d, f / 2, 1.2, 0.05, 'sine'); }); for (let i = 0; i < 6; i++) noise(a, t + 0.2 + i * 0.07, 0.08, { f: 2200 + Math.random() * 2500, vol: 0.06, type: 'bandpass', q: 3 }); }), turn: () => tone(520, 0.1, 'sine', 0.04), pop: () => tone(900, 0.08, 'square', 0.03),
  ultInhale: () => { tone(140, 0.6, 'sine', 0.06, 340); [293.7, 440, 587.3].forEach((f, i) => setTimeout(() => tone(f, 1.2, 'triangle', 0.03), 350 + i * 70)); }, ultBoom: () => { tone(132, 0.9, 'sine', 0.12, -96); tone(66, 1.0, 'triangle', 0.1, -32); [523.3, 659.3, 784, 1046.5, 1568].forEach((f, i) => setTimeout(() => tone(f, 0.8, 'triangle', 0.04), 40 + i * 45)); }, trapTrigger: () => { tone(190, 0.12, 'sawtooth', 0.07, 480); tone(1180, 0.4, 'triangle', 0.06); },
  refine: (ok) => refineSfx(ok),
  // light stand-ins, so that nothing is silent while the recordings are still on their way
  slide: () => voice((a, t) => noise(a, t, 0.17, { f: 1100, to: 3600, vol: 0.055, type: 'bandpass', attack: 0.05 })), brush: () => voice((a, t) => noise(a, t, 0.05, { f: 3200, vol: 0.022, type: 'bandpass', q: 1.4 })), knock: () => voice((a, t) => { thump(a, t, 0.16, 170, 0.12); noise(a, t, 0.05, { f: 1500, vol: 0.06, type: 'bandpass' }); }),
  shieldUp: () => voice((a, t) => chime(a, t, [880, 1319, 1760], 0.022, 0.05, 0.6)), plate: () => voice((a, t) => { steel(a, t, 620, 0.04, 0.35); thump(a, t, 0.08, 160, 0.12); }), clank: () => voice((a, t) => { steel(a, t, 880, 0.05, 0.28); noise(a, t, 0.05, { f: 3000, vol: 0.1, type: 'bandpass' }); }), rip: () => voice((a, t) => { for (let i = 0; i < 7; i++) noise(a, t + i * 0.035, 0.05, { f: 2400 + i * 260, vol: 0.09, type: 'bandpass', q: 1.2 }); }),
  pick: () => voice((a, t) => noise(a, t, 0.13, { f: 700, to: 2600, vol: 0.045, type: 'bandpass', attack: 0.04 })), lock: () => voice((a, t) => { partial(a, t, 1250, 0.05, 0.03, 'triangle'); partial(a, t + 0.03, 1870, 0.05, 0.022, 'triangle'); }),
  coin: () => tone(1200, 0.1, 'square', 0.04), fire: () => tone(220, 0.25, 'sawtooth', 0.05, 200), ice: () => tone(1000, 0.2, 'triangle', 0.05, -500), lightning: () => tone(300, 0.15, 'square', 0.05, 600), silence: () => tone(200, 0.2, 'sine', 0.04, -100), quest: () => tone(784, 0.2, 'triangle', 0.05, 200)
};

// ---- what the game calls: the recorded sound when it is loaded, else the synth above ----
const rec = (name, opt) => { const ac = acx(); return !ac || playSample(ac, out(ac), name, opt); }; // true: handled (or muted)
const or = (name, synth, opt) => (...a) => { if (!rec(name, opt)) synth && synth(...a); };
const MELEE = ['sword', 'hammer', 'dagger', 'chain', 'lance', 'windblade', 'martial', 'claw', 'cut_quick', 'cut_ring', 'cut_snap', 'cut_heavy', 'cut_multi', 'cut_wind'], SHOT = ['bow', 'gun', 'shuriken'];
const ELEMENT = { fire: 'fire', ice: 'ice', lightning: 'lightning', holy: 'holy', heal: 'heal', poison: 'poison', shadow: 'shadow', wind: 'windblade' };
const CAST = { ice: 'frost_gust', holy: 'bell', heal: 'bell', shadow: 'dark_surge', arcane: 'spell_cast', other: 'spell_cast' };
// a layered recipe (recipes.js). true: it plays (or the game is muted); false: not loaded yet, so the caller uses the single sound
export const playRecipe = (id, opt) => { const ac = acx(); return !ac || playLayers(ac, out(ac), id, opt); };
export const playLayer = (id, only) => { const ac = acx(); return !ac || playLayers(ac, out(ac), id, { only, gap: 0 }); }; // one clip of a recipe alone (?demo=sfx)
let theme = null, actor = null; // the weapon of whoever is acting now, and the card itself: set by playback before each action
let swing = null, heavyAt = 0; // the attack in the air: its recipe is picked when it starts, its blow is heard on contact
const GUN = () => theme === 'gun', FIST = () => theme === 'martial', EDGE = () => ['sword', 'dagger'].includes(theme); // the cut_* themes are a card's own voice: they stay
const swingOf = (pow, fatal) => (fatal ? 'fatal' : GUN() ? 'gunshot' : FIST() ? (pow > 3 ? 'fist' : 'fist_light') : EDGE() ? (pow >= 9 ? 'great_slash' : pow >= 6 ? 'heavy_slash' : 'slash') : pow >= 6 ? 'heavy_trade' : null);
let enteringUntil = 0;
// the recipe a spell or skill of its own lands with; not while that card is still arriving
const ownHit = () => (actor && Date.now() > enteringUntil ? hitOf(actor.id) : null);
const DARK = ['mvp_card_dark_lord', 'mvp_card_baphomet', 'mvp_card_beelzebub'], entry = () => (!actor ? 'legend_entry' : DARK.includes(actor.id) ? 'dark_boss_entry' : actor.mvpDrop || actor.titan ? 'boss_entry' : 'legend_entry');
const CLASS_WEAPON = { swordsman: 'sword', thief: 'dagger', archer: 'bow', merchant: 'hammer', taekwon: 'martial', ninja: 'dagger', gunslinger: 'gun', limitless: 'martial', curseking: 'claw', shadowmonarch: 'dagger' };
const hitBy = (k) => rec(k >= 1.1 ? 'hit_heavy' : 'hit_light', { vol: Math.min(1.25, 0.6 + 0.4 * k) });
export const SFX = {
  ...SYNTH, playRecipe, jobSong: themeJob,
  // d: the card that acts (a minion, a spell, the hero's weapon). attack: a body blow, so a minion without its own weapon uses claws or its class weapon
  theme(d, attack = false, aim = null) { // aim: the style of a shot; it is heard instead of a blow
    theme = null; actor = d || null; if (!d) return; if (attack && aim) { theme = { bullet: 'gun', arrow: 'bow' }[aim] || null; return; } theme = weaponOf(d.id) || weaponOf(d.artKey); if (theme) return;
    if (/shuriken|kunai|huuma/i.test(d.name || '')) theme = 'shuriken';
    else if (attack && meleeOf(d.id)) theme = MELEE_SOUND[meleeOf(d.id)]; // the way it fights is also what is heard
    else if (attack) theme = ['Brute', 'Insect', 'Dragon', 'Demon'].includes(d.tribe) ? 'claw' : ['Demi-Human', 'Undead'].includes(d.tribe) || (!d.tribe && ['swordsman', 'archer', 'taekwon', 'ninja', 'gunslinger'].includes(d.cardClass)) ? CLASS_WEAPON[d.cardClass] || null : null; // no tribe in these classes = a person of that class
  },
  blade: () => ['sword', 'dagger', 'windblade'].includes(theme) || /^cut_/.test(theme || ''), // does whoever acts now hold an edge?
  // one named sound of a technique; `back` ([name, ...args]) is what plays while the recording is not loaded
  cue(name, opt, back) { if (rec(name, opt)) return true; if (back && SFX[back[0]]) SFX[back[0]](...back.slice(1)); return false; },
  cast(style) { const own = actor && spellOf(actor.id); if (own ? playRecipe(own, { gap: 0.7 }) : (GUN() || style === 'bullet') && playRecipe('gun_ready', { gap: 0.7 })) return; const n = CAST[style]; if (!n || !rec(n, { gap: 0.7 })) SYNTH.cast(style); }, // the wind-up of a spell (it is called twice for one card: heard once)
  charge(hit = 0.6) { enteringUntil = Date.now() + hit * 1000 + 300; playRecipe(entry(), { part: 'lead', hitIn: hit }); if (!rec('epic_rise', { rate: 0.6 / hit, jitter: 0 })) SYNTH.charge(); }, // swells until a Legendary lands, `hit` seconds from now
  toy(k, x) { if (k === 'pop' ? !rec('pop', { rate: 0.95 + 0.06 * (x || 1), gap: 0.03 }) : k !== 'crystal' || !rec('ping')) SYNTH.toy(k, x); },
  error: () => voice((a, t) => { thump(a, t, 0.13, 118, 0.13); thump(a, t + 0.09, 0.1, 96, 0.13); }), // that cannot be done
  quest: or('quest_done', SYNTH.quest, { jitter: 0 }),
  crit() { if (Date.now() - heavyAt < 400) return; rec(SFX.blade() ? 'cut_ring' : 'thud', { vol: 0.5, gap: 0.2 }); }, // under the big number
  // t: seconds until contact, pow: its damage, fatal: it kills the Hero
  lunge(t = 0, pow = 2, fatal = false) { const id = swingOf(pow, fatal); swing = { id, pow, until: Date.now() + t * 1000 + 600 }; if (!id || !playRecipe(id, { part: 'lead', hitIn: t })) rec('cut_whoosh', { delay: Math.max(0, t - 0.17), rate: 1.15, gap: 0.12 }); },
  throw(style) { if ((GUN() || (!theme && style === 'bullet')) ? playRecipe('gunshot', { part: 'hit', vol: 0.9 }) : style === 'lightning' && playRecipe('thunder', { part: 'lead', hitIn: 0.2 })) return; const n = SHOT.includes(theme) ? theme : style === 'arrow' ? 'bow' : style === 'bullet' ? 'gun' : style === 'wind' ? 'swish' : null; if (!n || !rec(n)) SYNTH.throw(style); },
  impact(style, k = 1) {
    const mine = ownHit(); if (mine && playRecipe(mine, { part: 'hit', vol: Math.min(1.1, 0.75 + 0.3 * k), gap: 0.5 })) { heavyAt = Date.now(); return; }
    const vol = Math.min(1.3, 0.55 + 0.45 * k), own = FIST() ? (k >= 1 ? 'fist' : 'fist_light') : EDGE() ? (k >= 1.2 ? 'heavy_slash' : 'slash') : !MELEE.includes(theme) && style === 'lightning' && k >= 0.8 ? 'thunder' : !theme && style === 'ice' && k >= 1.15 ? 'ice_shatter' : null;
    if (own && playRecipe(own, { hitIn: 0, part: own === 'thunder' ? 'hit' : 'all', vol: Math.min(1.1, vol) })) { heavyAt = Date.now(); return; }
    if (MELEE.includes(theme) && rec(theme, { vol })) { if (!hitBy(k)) SYNTH.impact('physical', k); return; }
    if (style === 'ice' && k >= 1.15 && rec('frost_hit', { vol })) return;
    if (ELEMENT[style] ? !rec(ELEMENT[style], { vol }) : !['arrow', 'bullet', 'physical'].includes(style) || !hitBy(k)) SYNTH.impact(style, k);
  },
  aoe(style, p = 1) { // the wave arrives 0.42 s after the call; the sweep's own crest is at 0.28 s
    if (!rec('aoe_sweep', { delay: 0.14 })) return SYNTH.aoe(style, p);
    const mine = ownHit(); if (mine && playRecipe(mine, { part: 'hit', hitIn: 0.42, gap: 0.5 })) return;
    if (GUN() || style === 'bullet') { let ok = true; for (const t of [0.2, 0.31, 0.42]) ok = playRecipe('gunshot', { part: 'hit', hitIn: t, vol: 0.75, low: t > 0.4 ? 1 : 0 }) && ok; if (ok) return; }
    if (style === 'lightning' && playRecipe('thunder', { part: 'hit', hitIn: 0.42, vol: 0.8 + 0.25 * p })) return;
    if (p >= 1) rec('shock', { delay: 0.4, vol: 0.8 });
    if (style === 'wind') rec('cut_wind', { delay: 0.3, vol: 1.1 }); else if (style === 'ice') rec('frost_aoe', { vol: 0.8 + 0.4 * p, jitter: 0 }); else if (style === 'shadow') rec('dark_portal', { delay: 0.38, vol: 0.8 + 0.3 * p }); else if (ELEMENT[style]) rec(ELEMENT[style], { delay: 0.34, vol: 0.8 + 0.4 * p, gap: 0 }); else rec('hit_heavy', { delay: 0.36, gap: 0 });
  },
  blow(k = 1) {
    const s = swing && Date.now() < swing.until ? swing : null; swing = null;
    if (s && s.id && playRecipe(s.id, { part: 'hit', vol: Math.min(1.1, 0.72 + 0.045 * s.pow), low: Math.min(1, 0.35 + 0.13 * s.pow) })) { heavyAt = Date.now(); return; }
    if (theme) rec(theme, { vol: Math.min(1.2, 0.6 + 0.4 * k) }); if (!hitBy(k)) SYNTH.blow(k);
  },
  land(k = 1) { if (!(k >= 2 ? playRecipe(entry(), { part: 'hit' }) || rec('legendary_slam') : rec('minion_slam', { vol: Math.min(1.25, 0.6 + 0.35 * k), rate: 1.12 - 0.1 * k }))) SYNTH.land(k); },
  hit: or('hit_light', SYNTH.hit), die: or('minion_die', SYNTH.die, { gap: 0.09 }), play: or('card_play', SYNTH.play), draw: or('card_draw', SYNTH.slide), hover: or('card_hover', SYNTH.brush, { gap: 0.07, jitter: 0.1 }), shuffle: or('card_shuffle', SYNTH.play, { gap: 0.1 }),
  mend: or('heal', SYNTH.mend, { gap: 0.12 }), heal: or('heal', SYNTH.heal, { gap: 0.12 }), buff: or('buff', SYNTH.buff, { gap: 0.12 }), silence: () => { if (!playRecipe('curse', { gap: 0.12 }) && !rec('silence', { gap: 0.09 })) SYNTH.silence(); }, freeze: or('freeze', () => SYNTH.impact('ice', 0.8), { gap: 0.09 }),
  shatter: () => { if (playRecipe('shatter')) return; if (!rec('shield_break')) SYNTH.shatter(); rec('glass', { gap: 0.15 }); }, weaponBreak: () => { if (!rec('weapon_break')) SYNTH.shatter(); rec('glass', { vol: 0.7, rate: 0.85 }); }, equip: () => { if (GUN() ? playRecipe('mech_lock') || playRecipe('gun_ready') : SFX.blade() && playRecipe('weapon_ready')) return; if (!rec('weapon_equip')) SYNTH.play(); if (SFX.blade()) rec('cut_sheath', { delay: 0.06 }); }, shieldUp: or('shield_up', SYNTH.shieldUp, { gap: 0.2 }), armorGain: or('armor_gain', SYNTH.plate, { gap: 0.2 }), armorHit: or('armor_hit', SYNTH.clank),
  coin: or('coin', SYNTH.coin, { gap: 0.09 }), turn: (mine) => { if (!mine || !rec('mana_tick', { jitter: 0 })) SYNTH.turn(); }, endTurn: or('end_turn', SYNTH.knock), secretArm: or('secret_arm', SYNTH.play), trapTrigger: () => { if (!playRecipe('secret') && !rec('secret_trigger')) SYNTH.trapTrigger(); },
  cutin: (legend) => { if (!legend || !rec('legendary_fanfare', { jitter: 0 })) SYNTH.cutin(); }, win: () => { if (!rec('victory_fanfare', { jitter: 0 })) SYNTH.win(); rec('victory_harp', { delay: 1.85, jitter: 0 }); }, lose: or('defeat_stinger', SYNTH.lose, { jitter: 0 }),
  packRip: or('pack_rip', SYNTH.rip), powerFlip: () => { if (!rec('weapon_equip', { vol: 0.35, rate: 1.5 })) SYNTH.play(); }, vsSlam: () => { SYNTH.vsSlam(); if (!rec('slam', { jitter: 0 })) rec('legendary_slam', { vol: 0.9 }); }, page: or('card_draw', SYNTH.play, { gap: 0.05 }), fanfare: or('legendary_fanfare', SYNTH.cutin, { jitter: 0, gap: 0.3 }),
  filmCut: (i) => { SYNTH.filmCut(i); if (!rec(['cut_quick', 'cut_snap', 'cut_heavy', 'cut_ring'][i % 4], { gap: 0.03 })) rec('sword', { vol: 0.8, rate: 0.9 + (i % 4) * 0.09, gap: 0.03 }); }, filmSheath: () => { SYNTH.filmSheath(); rec('cut_sheath', { vol: 0.8, rate: 0.9 }); }, filmBlast: () => { SYNTH.filmBlast(); if (playRecipe('furnace')) return; if (!rec('boom', { rate: 0.95 })) rec('legendary_slam', { rate: 0.8, vol: 0.9 }); rec('fire', { rate: 0.7, vol: 1.1, delay: 0.05 }); },
  // voice lines, when the manifest lists one: id = hero or card id, hook = play | attack | death | emote
  voice(id, hook) { const ac = acx(); if (ac && id) speak(ac, out(ac), id, hook, (on) => { if (BGM && BGM.theme) BGM.theme.voice(on); else if (BGM) { const g = BGM.g.gain; g.cancelScheduledValues(ac.currentTime); g.linearRampToValueAtTime(on ? 0.014 : 0.05, ac.currentTime + 0.25); } }); }
};

// A recorded theme for a match (streamed: a decoded song would take 50 MB on a phone). It has an intro and a loop: two players take turns,
// the second one waits at the loop point and starts just before the first one ends.
// jobs: a song that grows with the Hero. Each job (1st, 2nd, 3rd) loops its own part; `enter` is where the song jumps to at the job change,
// moved so that the bar goes on (`bar` seconds long, the same all through the song): the beat never stumbles.
export const THEMES = {
  shadowmonarch: { src: 'assets/audio/bgm/bgm_sl_jinwoo_full.mp3', from: 13.43, to: 157.43, vol: 0.4 },
  archer: { src: 'assets/audio/bgm/bgm_ro_ranger_full.mp3', from: 16.88, to: 48.88, vol: 0.4, bar: 2, jobs: { 1: { from: 16.88, to: 48.88, enter: 16.88 }, 2: { from: 66.56, to: 130.56, enter: 64 }, 3: { from: 125.86, to: 157.86, enter: 126 } } } // a lone violin, the orchestra, the climax
};
export const themeOf = (heroIds) => heroIds.map((id) => THEMES[id]).find(Boolean) || null; // yours first; heroIds: the 1st jobs
export const partOf = (t, job) => (t.jobs ? { ...t, ...(t.jobs[job] || t.jobs[1]) } : t);
export const enterAt = (part, now) => { const d = (now - part.enter) % part.bar; return part.enter + (d < 0 ? d + part.bar : d); }; // the same place in the bar
const FADE = 0.05;
// Song and blows live in the same place (deep bass 20-120 Hz, and the crack around 3 kHz). So the song gives up some of both for good (ROOM),
// and steps back for a moment under every recorded sound: the louder the sound, the further, then it swells back.
export const ROOM = [['lowshelf', 120, -6, 0.7], ['peaking', 2800, -3.5, 0.8]];
export const duckDepth = (vol) => (vol < 0.12 ? 1 : Math.max(0.38, 1 - 0.85 * Math.min(1, vol))); // clicks do not move it; a full blow takes about 8 dB off
export function makeDuck(param) {
  let end = 0, floor = 1;
  return (at, vol) => {
    const d = duckDepth(vol); if (d === 1) return; floor = at < end ? Math.min(floor, d) : d; end = Math.max(end, at + 0.14 + 0.16 * (1 - d));
    param.cancelScheduledValues(at); param.setTargetAtTime(floor, at, 0.012); param.setTargetAtTime(1, end, 0.22);
  };
}
// cold: the match goes on in a later job (a reload, Music switched on again): no intro, straight into its part
export function playTheme(song, ac, dest, url, cold = false) {
  let t = song;
  const g = ac.createGain(); g.gain.setValueAtTime(0.0001, ac.currentTime); g.gain.linearRampToValueAtTime(t.vol, ac.currentTime + 0.8);
  const dip = ac.createGain(), talk = ac.createGain(), room = ROOM.map(([type, f, gain, q]) => { const n = ac.createBiquadFilter(); n.type = type; n.frequency.value = f; n.gain.value = gain; n.Q.value = q; return n; }), duck = makeDuck(dip.gain);
  [g, ...room, dip, talk, dest].reduce((a, b) => (a.connect(b), b));
  const make = () => { const el = new Audio(); el.preload = 'auto'; el.src = url; const v = ac.createGain(); ac.createMediaElementSource(el).connect(v); v.connect(g); return { el, v }; };
  let a = make(), b = null, timer = 0, gone = false, turning = 0; if (cold && t.enter) a.el.currentTime = t.enter;
  let held = false; const start = (p) => { if (held) return; const r = p.el.play(); if (r && r.catch) r.catch(() => {}); };
  const swap = (fade = FADE) => { const old = a, now = ac.currentTime; a = b; b = old; a.v.gain.cancelScheduledValues(now); if (fade > FADE) { a.v.gain.setValueAtTime(0.0001, now); a.v.gain.linearRampToValueAtTime(1, now + fade * 0.6); } else a.v.gain.setValueAtTime(1, now); start(a); b.v.gain.setValueAtTime(1, now); b.v.gain.linearRampToValueAtTime(0, now + fade); setTimeout(() => { if (gone) return; b.el.pause(); b.el.currentTime = t.from; }, fade * 1000 + 40); };
  // the next job: the other player gets ready at the new part, then they cross over a third of a second, on the beat
  const turn = (part) => {
    if (gone || part.from === t.from) return; t = part; const mine = ++turning; if (!b) b = make(); clearTimeout(timer); const lead = 0.5, due = performance.now() + lead * 1000;
    b.el.currentTime = enterAt(part, a.el.currentTime + (a.el.paused ? 0 : lead));
    const go = () => { if (gone || mine !== turning) return; if (b.el.readyState < 3 && performance.now() < due + 4000) { setTimeout(go, 60); return; } if (performance.now() > due + 80) b.el.currentTime = enterAt(part, a.el.currentTime); if (a.el.paused) { const x = a; a = b; b = x; a.v.gain.setValueAtTime(1, ac.currentTime); b.el.currentTime = t.from; } else swap(0.35); watch(); };
    setTimeout(go, lead * 1000);
  };
  const watch = () => { // looks every 200 ms, and exactly at the end
    if (gone) return; const left = t.to - FADE - a.el.currentTime;
    if (!b && left < 20) { b = make(); b.el.currentTime = t.from; }
    if (b && left <= 0.012) swap(); else if (left < -1) a.el.currentTime = t.from;
    timer = setTimeout(watch, Math.max(8, Math.min(200, left * 1000)));
  };
  const wake = () => { if (!gone && !held && !document.hidden && a.el.paused) start(a); }; // the browser may refuse the first play() before a tap
  const hide = () => { if (document.hidden) a.el.pause(); else wake(); }; // no music from a page nobody looks at
  document.addEventListener('visibilitychange', hide); document.addEventListener('pointerdown', wake, true);
  start(a); watch();
  return { duck, turn, hold(on) { if (gone || held === on) return; held = on; if (on) { a.el.pause(); if (b) b.el.pause(); } else wake(); }, voice: (on) => { talk.gain.cancelScheduledValues(ac.currentTime); talk.gain.setTargetAtTime(on ? 0.4 : 1, ac.currentTime, 0.1); }, stop() { if (gone) return; gone = true; clearTimeout(timer); document.removeEventListener('visibilitychange', hide); document.removeEventListener('pointerdown', wake, true); const now = ac.currentTime; g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(g.gain.value, now); g.gain.linearRampToValueAtTime(0, now + 0.4); setTimeout(() => { for (const p of [a, b]) if (p) { p.el.pause(); p.el.removeAttribute('src'); p.el.load(); } g.disconnect(); talk.disconnect(); }, 600); }, get at() { return a.el.currentTime; }, get playing() { return !a.el.paused; }, seek: (s) => { a.el.currentTime = s; } };
}

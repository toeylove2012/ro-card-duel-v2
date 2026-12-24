// A recorded theme for a match (streamed: a decoded song would take 50 MB on a phone). It has an intro and a loop: two players take turns,
// the second one waits at the loop point and starts just before the first one ends.
export const THEMES = { shadowmonarch: { src: 'assets/audio/bgm/bgm_sl_jinwoo_full.mp3', from: 13.43, to: 157.43, vol: 0.34 } };
export const themeOf = (heroIds) => heroIds.map((id) => THEMES[id]).find(Boolean) || null; // yours first
const FADE = 0.05;
export function playTheme(t, ac, dest, url) {
  const g = ac.createGain(); g.gain.setValueAtTime(0.0001, ac.currentTime); g.gain.linearRampToValueAtTime(t.vol, ac.currentTime + 0.8); g.connect(dest);
  const make = () => { const el = new Audio(); el.preload = 'auto'; el.src = url; const v = ac.createGain(); ac.createMediaElementSource(el).connect(v); v.connect(g); return { el, v }; };
  let a = make(), b = null, timer = 0, gone = false;
  const start = (p) => { const r = p.el.play(); if (r && r.catch) r.catch(() => {}); };
  const swap = () => { const old = a, now = ac.currentTime; a = b; b = old; a.v.gain.cancelScheduledValues(now); a.v.gain.setValueAtTime(1, now); start(a); b.v.gain.setValueAtTime(1, now); b.v.gain.linearRampToValueAtTime(0, now + FADE); setTimeout(() => { if (gone) return; b.el.pause(); b.el.currentTime = t.from; }, FADE * 1000 + 40); };
  const watch = () => { // looks every 200 ms, and exactly at the end
    if (gone) return; const left = t.to - FADE - a.el.currentTime;
    if (!b && left < 20) { b = make(); b.el.currentTime = t.from; }
    if (b && left <= 0.012) swap(); else if (left < -1) a.el.currentTime = t.from;
    timer = setTimeout(watch, Math.max(8, Math.min(200, left * 1000)));
  };
  const wake = () => { if (!gone && !document.hidden && a.el.paused) start(a); }; // the browser may refuse the first play() before a tap
  const hide = () => { if (document.hidden) a.el.pause(); else wake(); }; // no music from a page nobody looks at
  document.addEventListener('visibilitychange', hide); document.addEventListener('pointerdown', wake, true);
  start(a); watch();
  return { stop() { if (gone) return; gone = true; clearTimeout(timer); document.removeEventListener('visibilitychange', hide); document.removeEventListener('pointerdown', wake, true); const now = ac.currentTime; g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(g.gain.value, now); g.gain.linearRampToValueAtTime(0, now + 0.4); setTimeout(() => { for (const p of [a, b]) if (p) { p.el.pause(); p.el.removeAttribute('src'); p.el.load(); } g.disconnect(); }, 600); }, get at() { return a.el.currentTime; }, get playing() { return !a.el.paused; }, seek: (s) => { a.el.currentTime = s; } };
}

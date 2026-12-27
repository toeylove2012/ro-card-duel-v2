// Work that would otherwise fall on the very frame of an effect, done a moment before it. A phone that decodes a card frame or uploads a portrait
// while a card turns over drops 100-170 ms (measured on a real phone, 26 Dec 2026).
//   warmEvents(evs): the pictures of every card the engine has just used or made (a random spell of another class is in nobody's deck)
//   warmPortraits(): the portraits on the board, small, on the GPU, one at a time while nothing happens; they are needed when their minion breaks
import { preloadImages, wake } from '../../match/images.js';
import { frameUrl, skinOf } from '../cardSkin.js';

const idle = (fn) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 80));
export function mountWarm(X) {
  const { V, S, VFX, cards, asset, cardSrc, stage } = X, done = new Set(); let queued = false;
  const face = (d) => [cardSrc(d), skinOf(d) && frameUrl(asset, skinOf(d)), asset('/assets/frames/badge_mana.webp')].filter(Boolean); // all a card is made of
  function warmEvents(evs) {
    const jobs = evs.filter((e) => e.type === 'jobchange' && e.to).map((e) => X.portraitOf(e.to)); if (jobs.length) preloadImages(jobs, 8000, true).then(() => wake(jobs)); // the cut-in shows it large
    const l = [...new Set(evs.flatMap((e) => [e.id, ...(e.ids || [])]))].map((id) => cards[id]).filter(Boolean); if (!l.length) return;
    preloadImages(l.map(cardSrc), 8000, true).then(() => wake(l.slice(0, 6).flatMap(face)));
  }
  function warmPortraits() {
    if (queued) return; queued = true;
    idle(async () => {
      queued = false; const G = VFX.gl; if (S.animating || !G || !G.ok()) return;
      const im = [...stage.querySelectorAll('.minion .m-body img')].find((i) => i.complete && i.naturalWidth && !done.has(i.currentSrc || i.src)); if (!im) return;
      const url = im.currentSrc || im.src; try { await im.decode(); } catch { /* it is drawn anyway */ }
      if (done.size > 14) done.clear(); done.add(url); if (!S.animating) G.preparePortrait(im); else done.delete(url); warmPortraits();
    });
  }
  return { face, warmEvents, warmPortraits };
}

// Clickable props in the outer corners of the board: something to play with while the other side thinks. Never in the way: they sit
// outside the hand, decks and heroes, take only their own clicks, and disappear on phones.
import { U } from './common.js';

const BY_BOARD = { prontera: 'poring', endless_tower: 'skull', lugunica: 'crystal' };
const TOYS = {
  lantern: { img: 'toy_lantern', x: 100, y: 236, w: 118, en: 'Lantern', th: 'โคมไฟ' }, poring: { img: 'toy_poring', x: 118, y: 652, w: 132, en: 'Poring', th: 'โพริ่ง' },
  skull: { img: 'toy_rune_skull', x: 118, y: 646, w: 132, en: 'Rune skull', th: 'กะโหลกรูน' }, crystal: { img: 'toy_ice_crystal', x: 118, y: 640, w: 128, en: 'Ice crystal', th: 'ผลึกน้ำแข็ง' }
};
// parts of the painting that answer a click: an unseen button over them, a burst and a sound
const SPOTS = {
  prontera: [{ k: 'water', x: 1394, y: 160, w: 200, h: 150, en: 'Fountain', th: 'น้ำพุ' }, { k: 'gate', x: 212, y: 208, w: 74, h: 84, en: 'Castle gate', th: 'ประตูปราสาท' }, { k: 'book', x: 432, y: 796, w: 130, h: 74, en: 'Books', th: 'กองหนังสือ' }],
  lugunica: [{ k: 'apple', x: 318, y: 124, w: 190, h: 104, en: 'Apple stall', th: 'แผงแอปเปิล' }, { k: 'rose', x: 1132, y: 178, w: 116, h: 104, en: 'White roses', th: 'กุหลาบขาว' }, { k: 'candle', x: 142, y: 822, w: 130, h: 110, en: 'Candles', th: 'เทียน' }],
  endless_tower: [{ k: 'brazier', x: 384, y: 118, w: 92, h: 110, en: 'Brazier', th: 'กระถางไฟ' }, { k: 'gems', x: 1262, y: 122, w: 170, h: 120, en: 'Crystals', th: 'หมู่คริสตัล' }, { k: 'rubble', x: 264, y: 104, w: 104, h: 90, en: 'Dark doorway', th: 'ประตูมืด' }]
};
export function mountBoardToys(X) {
  const { $, asset, sfx, VFX, V } = X, box = document.createElement('div'); box.id = 'boardToys'; $('#shaker').insertBefore(box, $('#enemyHand'));
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), dur = (ms) => (calm.matches ? 1 : ms / V.SPEED); // reduced motion: sound and light only
  let hits = 0, hitT = 0, shown = '';
  const make = (k) => {
    const t = TOYS[k], b = document.createElement('button'); b.type = 'button'; b.className = `toy toy-${k}`; b.dataset.toy = k; b.style.cssText = `left:${t.x - t.w / 2}px;top:${t.y - t.w / 2}px;width:${t.w}px;height:${t.w}px`;
    b.title = U(t.en, t.th); b.setAttribute('aria-label', b.title); b.tabIndex = -1; b.innerHTML = `<img src="${asset(`/assets/toys/${t.img}.webp`)}" alt="" draggable="false">`; box.appendChild(b); return b;
  };
  const at = (k) => ({ x: TOYS[k].x, y: TOYS[k].y }), burst = (kind, k) => !calm.matches && VFX.toy && VFX.toy(kind, at(k));
  const play = {
    lantern(b, im) { if (b.classList.contains('broken')) { sfx.toy && sfx.toy('stone'); im.animate([0, 2, -2, 1, 0].map((d) => ({ rotate: `${d}deg` })), { duration: dur(420) }); return; } const on = b.classList.toggle('lit'); sfx.toy && sfx.toy('lantern', on); im.animate([{ rotate: '0deg' }, { rotate: '7deg' }, { rotate: '-5deg' }, { rotate: '2deg' }, { rotate: '0deg' }], { duration: dur(900), easing: 'ease-in-out' }); if (on) burst('firefly', 'lantern'); },
    poring(b, im) {
      if (b.classList.contains('gone')) return; clearTimeout(hitT); hitT = setTimeout(() => { hits = 0; }, 1600);
      if (++hits >= 5) { hits = 0; b.classList.add('gone'); sfx.toy && sfx.toy('burst'); burst('bubble', 'poring'); setTimeout(() => { if (!b.isConnected) return; b.classList.remove('gone'); sfx.toy && sfx.toy('pop'); im.animate([{ transform: 'translateY(-150px) scale(.5,.7)', opacity: 0 }, { transform: 'translateY(0) scale(1.3,.65)', opacity: 1, offset: 0.45 }, { transform: 'translateY(-26px) scale(.88,1.14)', offset: 0.65 }, { transform: 'translateY(0) scale(1.1,.9)', offset: 0.84 }, { transform: 'none', opacity: 1 }], { duration: dur(820), easing: 'ease-out' }); }, 2500); return; }
      sfx.toy && sfx.toy('pop', hits); im.animate([{ transform: 'none' }, { transform: 'scale(1.26,.66)', offset: 0.16 }, { transform: `translateY(${-18 - hits * 7}px) scale(.84,1.2)`, offset: 0.42 }, { transform: 'scale(1.16,.84)', offset: 0.66 }, { transform: 'scale(.96,1.05)', offset: 0.83 }, { transform: 'none' }], { duration: dur(620), easing: 'ease-out' });
    },
    skull(b, im) { b.classList.remove('lit'); void b.offsetWidth; b.classList.add('lit'); sfx.toy && sfx.toy('stone'); burst('ember', 'skull'); im.animate([0, 3, -3, 2.5, -2, 1, 0].map((d) => ({ transform: `translateX(${d}px) rotate(${d * 0.7}deg)` })), { duration: dur(520) }); },
    crystal(b, im) { b.classList.remove('lit'); void b.offsetWidth; b.classList.add('lit'); sfx.toy && sfx.toy('crystal'); burst('frost', 'crystal'); im.animate([{ transform: 'none' }, { transform: 'scale(1.09)', offset: 0.2 }, { transform: 'none' }], { duration: dur(520), easing: 'ease-out' }); }
  };
  const spot = (h) => { const b = document.createElement('button'); b.type = 'button'; b.className = `hotspot s-${h.k}`; b.tabIndex = -1; b.title = U(h.en, h.th); b.setAttribute('aria-label', b.title); b.style.cssText = `left:${h.x - h.w / 2}px;top:${h.y - h.h / 2}px;width:${h.w}px;height:${h.h}px`; b.spot = h; box.appendChild(b); };
  // ---------- the places in the painting ----------
  // Each answers three ways: a tap, a run of quick taps (COMBO, forgotten after 2.2 s), and a tap while it lies in ruins (wreck.js)
  const run = { k: '', n: 0, t: 0 }; let spotT = 0, hue = 0, face = 0, busy = null; // busy: the visitor who is out right now
  const later = (f, ms) => setTimeout(() => { if (box.isConnected) f(); }, dur(ms)), fx = (kind, x, y, n) => !calm.matches && VFX.toy && VFX.toy(kind, { x, y }, n), hear = (k, x) => sfx.toy && sfx.toy(k, x);
  // something small that shows itself over the painting and leaves again
  const put = (cls, x, y, w, h, html, frames, ms, easing = 'ease-in-out') => { const e = document.createElement('div'); e.className = `toy-fx ${cls}`; e.style.cssText = `left:${x - w / 2}px;top:${y - h / 2}px;width:${w}px;height:${h}px`; e.innerHTML = html; box.appendChild(e); const a = e.animate(frames, { duration: Math.max(400, ms / V.SPEED), easing, fill: 'both' }); a.finished.catch(() => {}).then(() => e.remove()); return e; };
  const FADE = [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.65 }, { opacity: 0 }], hearts = (x, y, n = 3) => { if (!calm.matches) for (let i = 0; i < n; i++) later(() => put('t-heart', x + (i - (n - 1) / 2) * 26, y, 26, 26, '♥', [{ transform: 'translateY(0) scale(.3)', opacity: 0 }, { transform: 'translateY(-16px) scale(1.15)', opacity: 1, offset: 0.25 }, { transform: `translate(${(i - 1) * 8}px,-62px) scale(.9)`, opacity: 0 }], 1100, 'ease-out'), i * 130); };
  // a Poring looks out from behind something (y: the edge it hides behind), says a word and ducks again
  function visit(x, y, w, say, cls = '') {
    if (busy) return; const M = Math.max(400, 1700 / V.SPEED), e = put(`t-peek ${cls}`, x, y - w / 2, w, w, `<img src="${asset('/assets/toys/crew_poring.webp')}" alt="" draggable="false">`, [{ opacity: 1 }, { opacity: 1 }], 1700); busy = e; setTimeout(() => { busy = null; }, M);
    e.firstChild.animate(calm.matches ? [{ transform: 'none' }, { transform: 'none' }] : [{ transform: 'translateY(104%)' }, { transform: 'translateY(6%) scale(.94,1.08)', offset: 0.16 }, { transform: 'translateY(14%) rotate(-7deg)', offset: 0.32 }, { transform: 'translateY(12%) rotate(8deg)', offset: 0.5 }, { transform: 'translateY(12%) rotate(-6deg)', offset: 0.68 }, { transform: 'translateY(4%) scale(1.06,.94)', offset: 0.8 }, { transform: 'translateY(104%)' }], { duration: M, easing: 'ease-in-out', fill: 'both' });
    later(() => put('t-say', x + w * 0.52, y - w * 0.98, 40, 34, say, [{ transform: 'scale(0)' }, { transform: 'scale(1.15)', offset: 0.2 }, { transform: 'scale(1)', offset: 0.8 }, { transform: 'scale(0)' }], 1000), 320);
  }
  const eyes = (x, y, kind) => put(`t-eyes e-${kind}`, x, y, 78, 34, kind === 'star' ? '<i>★</i><i>★</i>' : kind === 'wow' ? '<i>●</i><i>●</i>' : kind === 'shy' ? '<i>◕</i><i>◕</i>' : '<i>◠</i><i>◠</i>', [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)', offset: 0.12 }, { transform: 'scaleY(1)', offset: 0.42 }, { transform: 'scaleY(.05)', offset: 0.47 }, { transform: 'scaleY(1)', offset: 0.52 }, { transform: 'scaleY(1)', offset: 0.86 }, { transform: 'scaleY(0)' }], 1500);
  const flyer = (x, y, way, color) => { const e = put('t-fly', x, y, 34, 28, `<svg viewBox="0 0 34 28"><g fill="${color}" stroke="#fff" stroke-width="1.2"><path d="M17 14C8-2-2 4 2 13c1 3 6 5 15 1Z"/><path d="M17 14C26-2 36 4 32 13c-1 3-6 5-15 1Z"/><path d="M17 14C10 16 5 22 9 26c4 2 8-5 8-12Z"/><path d="M17 14C24 16 29 22 25 26c-4 2-8-5-8-12Z"/></g><path d="M17 8v14" stroke="#4a3560" stroke-width="2" stroke-linecap="round"/></svg>`, [{ transform: 'scale(.2)', opacity: 0 }, { transform: `translate(${way * 26}px,-46px) rotate(${way * 14}deg)`, opacity: 1, offset: 0.25 }, { transform: `translate(${way * 4}px,-92px) rotate(${way * -12}deg)`, opacity: 1, offset: 0.5 }, { transform: `translate(${way * 70}px,-128px) rotate(${way * 18}deg)`, opacity: 1, offset: 0.78 }, { transform: `translate(${way * 120}px,-190px)`, opacity: 0 }], 2600); e.firstChild.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(.25)' }], { duration: 130, direction: 'alternate', iterations: 22 }); };
  // a piece of the painting laid over the painting: from `shift` px beside it (wood over a flame: blown out), or in other colours (a dyed flame). It stays until settle(k)
  const patch = (k, x, y, w, h, shift, filter = '') => { const e = document.createElement('div'), l = x - w / 2, t = y - h / 2; e.className = `toy-patch p-${k}`; e.style.cssText = `left:${l}px;top:${t}px;width:${w}px;height:${h}px`; const i = document.createElement('i'); i.style.cssText = `left:${-l - shift - 250}px;top:${-t}px`; i.style.backgroundImage = $('#bg').style.backgroundImage; if (filter) i.style.filter = filter; e.appendChild(i); box.prepend(e); return e; };
  const settle = (k) => { box.querySelectorAll(`.toy-patch.p-${k}`).forEach((e) => e.remove()); const b = box.querySelector(`.hotspot.s-${k}`); if (b) b.classList.remove('out'); if (k === 'brazier') hue = 0; };
  const FLAMES = [[139, 797, 34, 48, 26], [181, 834, 34, 46, 32], [314, 731, 32, 50, -24]]; // the candles: middle of each flame, how much to cover, where clean wood or stone is
  const HUES = [[0, 'ice'], [150, 'blood'], [-138, 'gold'], [-28, 'heal'], [84, 'arcane']]; // how far the painted cyan is turned, and the sparks
  const COMBO = { water: 3, gate: 3, book: 3, apple: 3, rose: 3, candle: 3, brazier: 0, gems: 5, rubble: 4 };
  const EASTER = {
    water(h) { hear('love'); if (!calm.matches) { const e = put('t-hop', h.x - 6, h.y + 6, 62, 62, `<img src="${asset('/assets/toys/crew_poring.webp')}" alt="" draggable="false">`, [{ transform: 'translateY(26px) scale(.3)', opacity: 0 }, { transform: 'translate(20px,-74px) scale(.9,1.12)', opacity: 1, offset: 0.28 }, { transform: 'translate(46px,16px) scale(1.18,.8)', offset: 0.5 }, { transform: 'translate(62px,-26px) scale(.95,1.06)', offset: 0.68 }, { transform: 'translate(76px,20px) scale(1.14,.84)', opacity: 1, offset: 0.86 }, { transform: 'translate(76px,34px) scale(.3)', opacity: 0 }], 1500, 'ease-in-out'); void e; later(() => fx('water', h.x + 56, h.y + 30), 700); } hearts(h.x + 30, h.y - 50); fx('water', h.x, h.y); },
    gate(h) { hear('gate'); visit(h.x + 2, h.y + 34, 58, run.n % 2 ? '♥' : '!'); }, apple(h) { hear('love'); visit(h.x - 6, h.y + 8, 72, '♥'); later(() => { hear('munch'); fx('apple', h.x - 6, h.y - 10); }, 560); hearts(h.x - 6, h.y - 72); },
    book(h) { hear('love'); fx('book_c', h.x, h.y); }, rose(h) { hear('rose'); fx('rose', h.x, h.y); if (!calm.matches) { flyer(h.x - 18, h.y - 20, -1, '#ffc4e6'); later(() => flyer(h.x + 18, h.y - 10, 1, '#bfe4ff'), 180); } },
    candle(h) { hear('love'); fx('candle_c', h.x, h.y); }, gems(h) { hear('chord'); fx('gems', h.x, h.y); put('t-aurora', h.x, h.y - 6, 300, 210, '', FADE, 1900); }, rubble(h) { hear('squeak', 3); visit(h.x - 14, h.y + 38, 60, '…', 'shade'); }
  };
  const INTACT = {
    water(h) { hear('water'); fx('water', h.x, h.y); if (!calm.matches) put('t-bow', h.x, h.y - 34, 190, 96, '', FADE, 1300); },
    candle(h, b) { const out = b.classList.toggle('out'); hear(out ? 'puff' : 'candle'); settle('candle'); b.classList.toggle('out', out); if (out) FLAMES.forEach(([x, y, w, g, s]) => { patch('candle', x, y, w, g, s); fx('smoke', x, y); }); else FLAMES.forEach(([x, y]) => fx('candle', x, y)); },
    brazier(h) { const n = (hue + 1) % HUES.length; settle('brazier'); hue = n; if (n) patch('brazier', 384, 124, 130, 116, 0, `hue-rotate(${HUES[n][0]}deg) saturate(1.25) brightness(1.06)`); hear('brazier'); hear('pop', 1 + hue); fx('brazier', h.x, h.y, HUES[hue][1]); },
    gems(h) { hear('gems', run.n); fx('gems', h.x, h.y); }, rubble(h) { hear('squeak', face); eyes(h.x - 14, h.y - 4, ['joy', 'wow', 'star'][face++ % 3]); },
    apple(h) { hear('apple'); hear('pop', 3); fx('apple', h.x, h.y); }, gate(h) { hear('gate'); fx('gate', h.x, h.y); }, book(h) { hear('book'); fx('book', h.x, h.y); }, rose(h) { hear('rose'); fx('rose', h.x, h.y); }
  };
  const BROKEN = { water: 'splutter', gate: 'clatter', book: 'pages', apple: 'boing', rose: 'rose', candle: 'puff', brazier: 'wisp', gems: 'offkey', rubble: 'clatter' }; // what is heard; what is seen is `<place>_b` in recipes.js toy()
  const tap = (b) => {
    const now = performance.now(), h = b.spot, k = h.k; if (now - spotT < 160) return; spotT = now; if (run.k !== k || now - run.t > 2200) run.n = 0; run.k = k; run.t = now; run.n++;
    if (X.wreck && X.wreck.isSpotBroken(k)) { run.n = 0; X.wreck.rattleSpot(k); hear(BROKEN[k]); fx(`${k}_b`, h.x, h.y); if (k === 'rubble') eyes(h.x - 6, h.y - 14, 'shy'); }
    else if (COMBO[k] && run.n >= COMBO[k] && !(k === 'candle' && b.classList.contains('out'))) { run.n = 0; EASTER[k](h); }
    else INTACT[k](h, b);
    b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit');
  };
  box.addEventListener('click', (e) => { const h = e.target.closest('.hotspot'); if (h) { e.stopPropagation(); return tap(h); } const b = e.target.closest('.toy'); if (!b) return; e.stopPropagation(); play[b.dataset.toy](b, b.firstChild); });
  return { settle, setToys(board) { if (shown === board) return; shown = board; box.innerHTML = ''; hits = 0; run.n = 0; busy = null; hue = 0; make('lantern'); make(BY_BOARD[board] || 'poring'); (SPOTS[board] || SPOTS.prontera).forEach(spot); } };
}

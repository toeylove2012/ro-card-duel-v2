// Clickable props in the outer corners of the board: something to play with while the other side thinks. Never in the way: they sit
// outside the hand, decks and heroes, take only their own clicks, and disappear on phones.
import { U } from './common.js';

const BY_BOARD = { prontera: 'poring', endless_tower: 'skull', lugunica: 'crystal' };
const TOYS = {
  lantern: { img: 'toy_lantern', x: 100, y: 236, w: 118, en: 'Lantern', th: 'โคมไฟ' }, poring: { img: 'toy_poring', x: 118, y: 652, w: 132, en: 'Poring', th: 'โพริ่ง' },
  skull: { img: 'toy_rune_skull', x: 118, y: 646, w: 132, en: 'Rune skull', th: 'กะโหลกรูน' }, crystal: { img: 'toy_ice_crystal', x: 118, y: 640, w: 128, en: 'Ice crystal', th: 'ผลึกน้ำแข็ง' }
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
    lantern(b, im) { const on = b.classList.toggle('lit'); sfx.toy && sfx.toy('lantern', on); im.animate([{ rotate: '0deg' }, { rotate: '7deg' }, { rotate: '-5deg' }, { rotate: '2deg' }, { rotate: '0deg' }], { duration: dur(900), easing: 'ease-in-out' }); if (on) burst('firefly', 'lantern'); },
    poring(b, im) {
      if (b.classList.contains('gone')) return; clearTimeout(hitT); hitT = setTimeout(() => { hits = 0; }, 1600);
      if (++hits >= 5) { hits = 0; b.classList.add('gone'); sfx.toy && sfx.toy('burst'); burst('bubble', 'poring'); setTimeout(() => { if (!b.isConnected) return; b.classList.remove('gone'); sfx.toy && sfx.toy('pop'); im.animate([{ transform: 'translateY(-150px) scale(.5,.7)', opacity: 0 }, { transform: 'translateY(0) scale(1.3,.65)', opacity: 1, offset: 0.45 }, { transform: 'translateY(-26px) scale(.88,1.14)', offset: 0.65 }, { transform: 'translateY(0) scale(1.1,.9)', offset: 0.84 }, { transform: 'none', opacity: 1 }], { duration: dur(820), easing: 'ease-out' }); }, 2500); return; }
      sfx.toy && sfx.toy('pop', hits); im.animate([{ transform: 'none' }, { transform: 'scale(1.26,.66)', offset: 0.16 }, { transform: `translateY(${-18 - hits * 7}px) scale(.84,1.2)`, offset: 0.42 }, { transform: 'scale(1.16,.84)', offset: 0.66 }, { transform: 'scale(.96,1.05)', offset: 0.83 }, { transform: 'none' }], { duration: dur(620), easing: 'ease-out' });
    },
    skull(b, im) { b.classList.remove('lit'); void b.offsetWidth; b.classList.add('lit'); sfx.toy && sfx.toy('stone'); burst('ember', 'skull'); im.animate([0, 3, -3, 2.5, -2, 1, 0].map((d) => ({ transform: `translateX(${d}px) rotate(${d * 0.7}deg)` })), { duration: dur(520) }); },
    crystal(b, im) { b.classList.remove('lit'); void b.offsetWidth; b.classList.add('lit'); sfx.toy && sfx.toy('crystal'); burst('frost', 'crystal'); im.animate([{ transform: 'none' }, { transform: 'scale(1.09)', offset: 0.2 }, { transform: 'none' }], { duration: dur(520), easing: 'ease-out' }); }
  };
  box.addEventListener('click', (e) => { const b = e.target.closest('.toy'); if (!b) return; e.stopPropagation(); play[b.dataset.toy](b, b.firstChild); });
  return { setToys(board) { if (shown === board) return; shown = board; box.innerHTML = ''; hits = 0; make('lantern'); make(BY_BOARD[board] || 'poring'); } };
}

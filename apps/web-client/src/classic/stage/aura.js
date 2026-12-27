// Presence, not power: the screen darkens when your aim would end the match, the enemy answers a blow, a light blow does not move a healthy Hero,
// your army bows. Pictures and sounds only: nothing here is awaited, so no turn is a moment longer for it.
import { U } from './common.js';

export const LIGHT = 2, HEALTHY = 0.6, HARD = 6, LOW = 8; // a blow (all of a turn together) that is shrugged off · share of Health that counts as healthy · a blow worth a word · Health at which it is said once
export const shrugs = (sum, hp, max) => sum > 0 && sum <= LIGHT && hp >= max * HEALTHY;
const LINES = {
  hard: [['Tch... not bad.', 'ชิ... ไม่เลวนี่'], ['That one hurt!', 'อันนี้เจ็บจริง!'], ['You will pay for that!', 'แกต้องชดใช้!']],
  low: [['Not yet... I can still stand!', 'ยังก่อน... ข้ายังยืนไหว!'], ['Impossible...!', 'เป็นไปไม่ได้...!']],
  legend: [['What is that thing?!', 'นั่นมันตัวอะไร?!'], ['That presence...!', 'พลังกดดันนี่มัน...!']]
};
const BEAST = { hard: 'Grrr!', low: '!!!', legend: '?!' }; // a beast has no words
// the Tower bosses that are Brutes or Insects (their cards say so: client.test.mjs compares). The others are kings, bishops, ghosts and demons, and those speak
export const BEASTS = new Set(['boss_eddga', 'boss_gtb', 'boss_mistress', 'boss_maya', 'boss_turtle_gen', 'boss_snake_lord', 'boss_atroce']);

export function mountAura(X) {
  const { $, V, sfx, VFX, centerOf } = X, calm = matchMedia('(prefers-reduced-motion: reduce)'), T = (ms) => ms / V.SPEED;
  const vig = document.createElement('div'); vig.id = 'auraVig'; X.rootEl.appendChild(vig);
  let on = false, heardAt = -9e9, spoke = false, wasLow = false, sum = [0, 0], dots = [false, false], bows = 0;
  const st = { said: 0, shrugs: 0, bows: 0, last: '' }; // for the QA

  function aim(yes) { // your aim would end the match
    if (yes === on) return; on = yes; X.rootEl.classList.toggle('aura-lethal', on); if (X.wreck && X.wreck.stare) X.wreck.stare(on);
    if (on && performance.now() - heardAt > 2600) { heardAt = performance.now(); if (sfx.loom) sfx.loom(); }
  }
  function bubble(side, text, ms = 1500) {
    if (V.closeUp || document.querySelector('#coach.on')) return false; const h = $(`#hero-${side} .hero-frame`); if (!h) return false; const p = centerOf(h);
    const b = document.createElement('div'); b.className = 'aura-say'; b.textContent = text; b.style.right = `${1600 - (p.x - 98)}px`; b.style.top = `${p.y - 34}px`; $('#fx').appendChild(b);
    const a = b.animate(calm.matches ? [{ opacity: 1 }, { opacity: 1 }] : [{ transform: 'scale(0)', opacity: 0 }, { transform: 'scale(1.1)', opacity: 1, offset: 0.1 }, { transform: 'scale(1)', offset: 0.18 }, { transform: 'scale(1)', opacity: 1, offset: 0.86 }, { transform: 'scale(.9)', opacity: 0 }], { duration: Math.max(700, T(ms)), fill: 'both' });
    a.finished.catch(() => {}).then(() => b.remove()); st.last = text; return true;
  }
  function word(kind) { // the enemy's Hero, once a turn
    if (spoke) return false; const beast = BEASTS.has(V.lastG && V.lastG.players[1].heroId), l = LINES[kind], [en, th] = l[Math.floor(Math.random() * l.length)];
    if (bubble(1, beast ? BEAST[kind] : U(en, th))) { spoke = true; st.said++; return true; }
    return false;
  }
  // a Hero was struck. true: it does not even flinch (the caller leaves out the knock-back)
  function hit(e, last) {
    if (e.ref.kind !== 'hero' || last) return false; const s = e.ref.side, P = V.lastG && V.lastG.players[s]; sum[s] += e.amt; if (!P) return false;
    if (!e.weak && shrugs(sum[s], e.hp, P.maxHp)) {
      st.shrugs++; const h = $(`#hero-${s} .hero-frame`); if (h && !calm.matches && VFX.toy) { const p = centerOf(h); VFX.toy('shrug', { x: p.x, y: p.y + 62 }); }
      if (!dots[s]) { dots[s] = true; bubble(s, '…', 900); } return true;
    }
    if (s === 1) { if (e.hp0 > LOW + 4) wasLow = false; /* it was healed since */ if (e.hp > 0 && e.hp <= LOW && !wasLow) wasLow = word('low'); /* not heard: the next blow tries again */
      else if (e.amt >= HARD) word('hard'); }
    return false;
  }
  // the whole army bows to its Hero, 0.4 s, one after another by a breath
  function bow(side, wait = 0) {
    if (calm.matches || side !== 0) return; const me = ++bows;
    setTimeout(() => { if (me !== bows || !X.rootEl.isConnected || V.closeUp) return; const all = [...document.querySelectorAll(`#board-${side} .minion`)]; if (!all.length) return; st.bows++;
      all.forEach((m, i) => m.animate([{ translate: '0 0', scale: '1 1' }, { translate: '0 14px', scale: '1.03 .78', offset: 0.35, easing: 'linear' }, { translate: '0 14px', scale: '1.03 .78', offset: 0.62, easing: 'ease-in-out' }, { translate: '0 0', scale: '1 1' }], { duration: T(400), delay: T(i * 22), easing: 'cubic-bezier(.2,.8,.3,1)' })); if (sfx.kneel) sfx.kneel(); }, T(wait));
  }
  return { aim, hit, bow, seen: (d, side) => { if (side === 0) word('legend'); }, turn() { spoke = false; sum = [0, 0]; dots = [false, false]; }, state: () => ({ on, ...st }) };
}

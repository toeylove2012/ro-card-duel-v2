// Cards moving between deck, hand and nowhere: draw, shuffle, burn, Fatigue; plus the defeated-hero burst.
import { U } from './common.js';

// X: the stage context (see classic/stage.js); X.V holds the view state every part shares (scale, speed, compact mode, last render...)
export function mountDrawFx(X) {
  const { cards, sfx, $, CARD_H, CARD_W, VFX, cardArtImg, cardBox, centerOf, heroPt, pace, pendingDraws, pushHistory, stagePt, triggerShake, V } = X;

  // ---------- draw / shuffle / burn / fatigue on #drawLayer (stage units; durations follow the 1x/2x speed) ----------
  const DLAY = () => $('#drawLayer');
  const dlT = (p, k, ry = 0) => `translate(${p.x - CARD_W / 2}px,${p.y - CARD_H / 2}px) perspective(1100px) scale(${k}) ${ry === STAND ? 'rotateX(24deg) rotateY(180deg) rotateZ(7deg)' : `rotateX(0deg) rotateY(${ry}deg) rotateZ(0deg)`}`;
  // cards in a deck lie face down on its landing (same angle and size as .deck-pile): a drawn card first slides off the pile like that
  const STAND = 122, STAND_K = 84 / CARD_W, pulled = (p) => ({ x: p.x - 66, y: p.y - 26 }); // STAND: only a mark for 'as it lies in the pile'
  const showSpot = (side) => { // where a drawn / burned / shuffled card is shown to be read: right of the board centre
    const k = V.COMPACT_ON ? (0.52 * window.innerHeight) / (CARD_H * V.SCALE) : 1.55;
    return { x: V.COMPACT_ON ? 1120 : 1180, y: side === 1 ? 330 : 450, k: side === 1 ? k * 0.8 : k };
  };
  function dlCard(d, faceUp) {
    const el = document.createElement('div'); el.className = 'dl-card';
    el.innerHTML = (d ? `<div class="dl-face dl-front">${cardBox(d, { cost: d.cost, syncArt: true })}</div>` : '') + '<div class="dl-face dl-backf back-face"></div>';
    if (!faceUp) el.classList.add('back-only');
    DLAY().appendChild(el); return el;
  }
  const dlAnim = (el, frames, ms, easing = 'cubic-bezier(.2,.8,.3,1)') => el.animate(frames, { duration: ms / V.SPEED, easing, fill: 'forwards' }).finished.catch(() => {});
  const deckPulse = (o) => { const dk = $('#deck-' + o); if (!dk) return; X.again(dk, 'dl-pulse'); setTimeout(() => dk.classList.remove('dl-pulse'), 900); };
  // your draw: back at the deck -> flips while flying to the showcase -> held to read -> glides into the hand
  async function animDrawMine(id, uid) {
    const d = cards[id]; if (!d) { pendingDraws.delete(String(uid)); return; }
    const inHand = uid != null ? $(`#hand .card[data-uid="${uid}"]`) : null;
    if (inHand) inHand.style.visibility = 'hidden';
    const el = dlCard(d, true), from = centerOf($('#deck-0')), sp = showSpot(0); sfx.draw && sfx.draw();
    try {
      await dlAnim(el, [{ transform: dlT(from, STAND_K, STAND) }, { transform: dlT(from, STAND_K, STAND), offset: 0.06 }, { transform: dlT(pulled(from), STAND_K * 1.04, STAND), offset: 0.4, easing: 'cubic-bezier(.3,.1,.2,1)' }, { transform: dlT(sp, sp.k, 0) }], 520);
      await pace(300); // read hold
      const tgt = inHand || $('#hand'), to = centerOf(tgt), tk = inHand ? Math.max(0.3, inHand.getBoundingClientRect().width / (CARD_W * V.SCALE)) : 0.5;
      await dlAnim(el, [{ transform: dlT(sp, sp.k, 0) }, { transform: dlT({ x: (sp.x + to.x) / 2, y: Math.max(to.y, sp.y) - 40 }, (sp.k + tk) / 2, 0), offset: 0.5 }, { transform: dlT(to, tk, 0) }], 280, 'ease-in');
    } finally {
      el.remove(); pendingDraws.delete(String(uid));
      const now = uid != null ? $(`#hand .card[data-uid="${uid}"]`) : null; // the node may have been re-created meanwhile
      if (now) now.style.visibility = ''; if (inHand && inHand !== now) inHand.style.visibility = '';
    }
  }
  // the enemy's draw: a card back from its deck into its hand
  async function animDrawFoe() {
    const el = dlCard(null, false), from = centerOf($('#deck-1')), eh = $('#enemyHand').getBoundingClientRect(), to = stagePt(eh.left + eh.width * 0.75, eh.top + eh.height * 0.6); sfx.draw && sfx.draw();
    try { await dlAnim(el, [{ transform: dlT(from, STAND_K, STAND) }, { transform: dlT(from, STAND_K, STAND), offset: 0.06 }, { transform: dlT(pulled(from), STAND_K, STAND), offset: 0.38 }, { transform: dlT(to, 0.45, 180) }], 520); } finally { el.remove(); }
  }
  // shuffled / added into a deck: pops up, then shrinks and arcs into the deck (+ gold pulse)
  async function animShuffle(side, id, count) {
    const sp = showSpot(side), d = id ? cards[id] : null, to = centerOf($('#deck-' + side)), els = [];
    // phones: 65 real px apart, desktop ~98 stage units
    const n = Math.min(3, count || 1), gap = V.COMPACT_ON ? 65 / V.SCALE : 98, TILT = [-8, 0, 8];
    for (let i = 0; i < n; i++) els.push(dlCard(d, !!d));
    // a readable fan: ~98px apart (65 on phones), tilted -8 / 0 / +8 degrees
    const spot = (i) => ({ x: sp.x + (i - (n - 1) / 2) * gap, y: sp.y + (n > 1 && i !== (n - 1) / 2 ? 8 : 0) });
    const rot = (i) => (n === 1 ? 0 : n === 2 ? (i ? 6 : -6) : TILT[i]);
    const k0 = d ? 1 : 0.8, ry = d ? 0 : 180;
    const T = (p, k, r, y) => `${dlT(p, k, y)} rotate(${r}deg)`;
    try {
      await Promise.all(els.map((el, i) => dlAnim(el, [{ transform: T(spot(i), 0.3, 0, ry), opacity: 0 }, { transform: T(spot(i), k0, rot(i), ry), opacity: 1 }], 380 + i * 60)));
      if (d) await pace(340);
      // one after another (~125ms apart) each card arcs into the deck, and the deck pulses as it lands
      await Promise.all(els.map(async (el, i) => {
        await pace(i * 125);
        sfx.shuffle && sfx.shuffle();
        const p = spot(i);
        await dlAnim(el, [{ transform: T(p, k0, rot(i), ry) }, { transform: T({ x: (p.x + to.x) / 2, y: Math.min(p.y, to.y) - 90 }, 0.5, rot(i) / 2, 150), offset: 0.55 }, { transform: T(pulled(to), STAND_K, 0, STAND), offset: 0.82 }, { transform: T(to, STAND_K, 0, STAND) }], 420, 'cubic-bezier(.45,0,.6,1)');
        deckPulse(side);
      }));
    } finally { els.forEach((el) => el.remove()); }
  }
  // hand full: the card is shown, then burns away
  async function animBurn(side, id) {
    const d = cards[id]; if (!d) return;
    const el = dlCard(d, true), sp = showSpot(side), from = centerOf($('#deck-' + side));
    pushHistory({ owner: side, kind: 'spell', img: cardArtImg(d), card: d, title: `${U('Burned', 'ไหม้ทิ้ง')}: ${d.name}`, detail: U('Hand full (10 cards)', 'มือเต็ม (10 ใบ)') });
    try {
      await dlAnim(el, [{ transform: dlT(from, STAND_K, STAND) }, { transform: dlT(pulled(from), STAND_K, STAND), offset: 0.35 }, { transform: dlT(sp, sp.k * 0.85, 0) }], 520);
      el.classList.add('dl-burn'); sfx.fire && sfx.fire();
      await dlAnim(el, [{ transform: dlT(sp, sp.k * 0.85, 0), opacity: 1, filter: 'none' }, { transform: dlT({ x: sp.x, y: sp.y - 10 }, sp.k * 0.9, 0), opacity: 1, filter: 'sepia(.8) saturate(2.4) brightness(1.25)', offset: 0.35 }, { transform: dlT({ x: sp.x, y: sp.y - 40 }, sp.k * 0.7, 0), opacity: 0, filter: 'sepia(1) saturate(3) brightness(.4) blur(2px)' }], 750, 'ease-in');
      const p = { x: sp.x, y: sp.y }; VFX.deathPuff(p, false);
    } finally { el.remove(); }
  }
  // empty deck: a Fatigue card pops out of the deck with its damage, shakes, then the hero is hit
  async function animFatigue(side, dmg) {
    const el = document.createElement('div'); el.className = 'dl-card dl-fatigue';
    el.innerHTML = `<div class="dl-fat-in"><b>${U('Fatigue', 'หมดเด็ค')}</b><span>-${dmg}</span><small>${U('Your deck is empty', 'เด็คหมดแล้ว')}</small></div>`;
    DLAY().appendChild(el);
    const from = centerOf($('#deck-' + side)), sp = showSpot(side), hp = heroPt(side);
    try {
      const fk = sp.k * 0.7;
      await dlAnim(el, [{ transform: dlT(from, 0.3), opacity: 0 }, { transform: dlT(sp, fk), opacity: 1 }], 380);
      await dlAnim(el, [0, -10, 10, -8, 8, 0].map((dx) => ({ transform: dlT({ x: sp.x + dx, y: sp.y }, fk) })), 360, 'linear');
      await dlAnim(el, [{ transform: dlT(sp, fk), opacity: 1 }, { transform: dlT(hp, 0.4), opacity: 0.1 }], 320, 'ease-in');
    } finally { el.remove(); }
  }
  // Hero defeated: shake + burst on the portrait before the result screen
  async function animDefeat(side, how) {
    if (X.playFinish && await X.playFinish(side, how)) return;
    const h = $(`#hero-${side} .hero-frame`); const p = heroPt(side);
    if (h && h.animate) h.animate([0, -12, 12, -9, 9, -5, 0].map((dx) => ({ transform: `translateX(${dx}px)`, filter: dx ? 'brightness(1.6) saturate(.4)' : 'none' })), { duration: 550 / V.SPEED });
    if (VFX.stats().gpu) { if (sfx.cue) ['shock', 'quake'].forEach((n) => sfx.cue(n, { delay: 0.46, jitter: 0 })); VFX.heroDefeat(p); await pace(500); VFX.critBurst(p, U('DEFEATED', 'พ่ายแพ้')); X.impactFrame(p, 130); await pace(700); return; }
    VFX.critBurst(p, U('DEFEATED', 'พ่ายแพ้')); triggerShake(10);
    await pace(560);
  }

  return { animDrawMine, animDrawFoe, animShuffle, animBurn, animFatigue, animDefeat };
}

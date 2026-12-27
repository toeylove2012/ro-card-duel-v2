// The first duel: a scripted two-turn fight that teaches by doing. (1) play a minion, (2) attack with the element advantage,
// (3) Hero Power and End Turn, then the finishing blow. The rules are the real ones: only what may be done NEXT is limited, by handing
// the stage and the input a copy of the engine's questions (tutorialRules) that answers "no" to everything else.
import { L } from './shared.js';
import { SFX } from './sound.js';

export const TUTORIAL = { mine: 'swordsman', foe: 'archer' };
const HERO = 'neu_phreeoni', PREY = 'ar_f_scout', LATER = 'ar_vulture'; // fire beats wind; Dune Gulper has Rush, so it can hit at once
const mineOf = (g) => g.players[0].board.find((m) => m.id === HERO), preyOf = (g) => g.players[1].board.find((m) => m.id === PREY);

const STEPS = [
  { id: 'play', done: (g) => !!mineOf(g), t: () => L('Play your minion', 'ลงมินเนี่ยน'), s: () => L('Drag Dune Gulper onto the board. It costs 4 Mana.', 'ลาก Dune Gulper ลงกระดาน ใช้ 4 มานา') },
  { id: 'attack', done: (g) => !preyOf(g), t: () => L('Attack the Falcon', 'โจมตี Steel Falcon'), s: () => L('beats', 'ชนะ'), elem: ['fire', 'wind'], more: () => L('so you hit harder', 'เลยตีแรงขึ้น') },
  { id: 'power', done: (g) => g.players[0].powerUsed, t: () => L('Use your Hero Power', 'ใช้พลังฮีโร่'), s: () => L('Aim it at the enemy Hero. 2 Mana, once a turn.', 'เล็งไปที่ฮีโร่ศัตรู ใช้ 2 มานา เทิร์นละครั้ง') },
  { id: 'end', done: (g) => g.active === 1, t: () => L('End your turn', 'จบเทิร์น'), s: () => L('Your Mana is spent. The enemy goes next.', 'มานาหมดแล้ว ถึงตาศัตรู') },
  { id: 'finish', done: (g) => g.over, t: () => L('Finish the enemy Hero', 'ปิดเกมเลย'), s: () => L('Bring their Health to 0 and you win.', 'ตีฮีโร่ศัตรูให้เลือดเหลือ 0 ก็ชนะ') }
];

export function setupTutorial(E, g) {
  const [P, F] = g.players, mk = (id) => ({ uid: g.uid++, id });
  P.hand = [mk(HERO), mk('sw_lord_kn'), mk('sw_peco')]; P.deck = ['sw_peco', 'sw_lord_kn', 'sw_peco', 'sw_lord_kn', 'sw_peco', 'sw_lord_kn'].map(mk); P.maxMana = 6; P.mana = 6;
  F.hand = [mk(LATER), mk(PREY)]; F.deck = [LATER, PREY, LATER, PREY, LATER, PREY].map(mk); F.maxMana = 5; F.hp = 5;
  E.summonN(g, 1, PREY, 1); g.events.length = 0;
}

export function tutorialRules(E, T) {
  const at = (...ids) => ids.includes(T.id), prey = (g) => (r) => r.kind === 'minion' && preyOf(g) && r.uid === preyOf(g).uid, face = (r) => r.kind === 'hero' && r.side === 1;
  return { ...E,
    canPlay: (g, s, i) => (s !== 0 || (at('play') && !!g.players[0].hand[i] && g.players[0].hand[i].id === HERO)) && E.canPlay(g, s, i),
    minionCanAttack: (g, m) => (m.side !== 0 || at('attack', 'finish')) && E.minionCanAttack(g, m),
    minionTargets: (g, m) => { const l = E.minionTargets(g, m); return m.side !== 0 ? l : l.filter(at('finish') ? face : prey(g)); },
    canHeroAttack: (g, s) => s !== 0 && E.canHeroAttack(g, s),
    powerUsable: (g, s) => (s !== 0 || at('power')) && E.powerUsable(g, s),
    validTargets: (g, s, spec, magic) => { const l = E.validTargets(g, s, spec, magic); return s === 0 && at('power') ? l.filter(face) : l; },
    // the enemy plays one minion on its turn and leaves it at that
    aiPlan: null, aiStep: (g, s) => { const i = g.players[1].hand.findIndex((c) => c.id === LATER); if (s !== 1 || T.foeDone || i < 0) return false; T.foeDone = true; E.playCard(g, 1, i, null); return true; } };
}

const NS = 'http://www.w3.org/2000/svg';
const HAND = '<svg viewBox="0 0 48 56" aria-hidden="true"><path d="M17 5c3 0 5 2 5 5v14l1-1c2-2 6-1 7 1 3-1 6 0 7 3 3-1 6 1 6 4v9c0 9-6 15-15 15-7 0-11-3-14-8L6 34c-2-3 0-6 3-6 2 0 3 1 4 2l-1-20c0-3 2-5 5-5z" fill="#fff8e4" stroke="#3a2208" stroke-width="2.6" stroke-linejoin="round"/><path d="M23 25v8M30 26v7M37 29v5" fill="none" stroke="#b9925a" stroke-width="2" stroke-linecap="round"/></svg>';
const box = (el, pad = 8) => { if (!el) return null; const r = el.getBoundingClientRect(); return r.width ? { x: r.left - pad, y: r.top - pad, w: r.width + pad * 2, h: r.height + pad * 2 } : null; };
const around = (els) => { const q = els.map((e) => e.getBoundingClientRect()).filter((r) => r.width); if (!q.length) return null; const x = Math.min(...q.map((r) => r.left)) - 6, y = Math.min(...q.map((r) => r.top)) - 6; return { x, y, w: Math.max(...q.map((r) => r.right)) + 6 - x, h: Math.max(...q.map((r) => r.bottom)) + 6 - y }; };
const mid = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 }), meet = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0;
const clampBox = (r) => { const x = Math.max(2, r.x), y = Math.max(2, r.y); return { x, y, w: Math.min(innerWidth - 2, r.x + r.w) - x, h: Math.min(innerHeight - 2, r.y + r.h) - y }; };

// T: { id, foeDone } the shared step · onSkip: leaves the duel
export function mountCoach(M, T, { onSkip }) {
  const { g, st, S } = M, $ = S.$, el = document.createElement('div'); el.id = 'coach';
  el.innerHTML = `<svg class="co-dim" xmlns="${NS}" aria-hidden="true"><path fill-rule="evenodd"/></svg><i class="co-ring a"></i><i class="co-ring b"></i><div class="co-hand">${HAND}</div>
    <div class="co-tip" role="status" aria-live="polite"><b></b><span></span><div class="co-foot"><div class="co-dots">${STEPS.map(() => '<i></i>').join('')}</div><button type="button" class="co-skip"></button></div></div>`;
  S.root.appendChild(el); S.root.classList.add('coached');
  const path = el.querySelector('path'), rings = [...el.querySelectorAll('.co-ring')], hand = el.querySelector('.co-hand'), tip = el.querySelector('.co-tip'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let k = 0, raf = 0, since = 0, text = '', shown = null, dead = false; T.id = STEPS[0].id;
  el.querySelector('.co-skip').onclick = (e) => { e.stopPropagation(); onSkip(); };
  // what to light up, where the hand presses, and where it drags to
  function aimOf(id) {
    const compact = S.isCompact && S.isCompact(), foe = $('#hero-1 .hero-frame') || $('#hero-1'), mine = mineOf(g), unit = (m) => m && $(`.minion[data-uid="${m.uid}"]`);
    if (id === 'play') {
      const l = box($('#board-0'), 0), b = l && { x: l.x + l.w * 0.33, y: l.y, w: l.w * 0.34, h: l.h };
      if (b && document.getElementById('dragGhost')) return { a: b, say: L('Let go over the board.', 'ปล่อยบนกระดานได้เลย') };
      if (compact && !S.handOpen()) { const h = around([...S.root.querySelectorAll('#hand .card[data-hand]')]); return h && { a: h, tap: true, say: L('Tap your hand to open it.', 'แตะที่มือเพื่อเปิดไพ่') }; }
      const c = box($('#hand .card[data-hand="0"]'), 6); return c && b && { a: c, b, to: mid(b) };
    }
    if (id === 'attack' || id === 'finish') { const a = box(unit(mine)), b = box(id === 'attack' ? unit(preyOf(g)) : foe); return a && b && { a, b, to: mid(b) }; }
    if (id === 'power') { const a = box($('#power-0')), b = box(foe); return a && b && { a, b, to: mid(b) }; }
    if (id === 'end') { const a = box($('#endTurn'), 10); return a && { a, tap: true }; }
    return null;
  }
  const hole = (r) => { const q = Math.min(18, r.w / 2, r.h / 2); return `M${r.x + q} ${r.y}h${r.w - 2 * q}a${q} ${q} 0 0 1 ${q} ${q}v${r.h - 2 * q}a${q} ${q} 0 0 1 ${-q} ${q}h${2 * q - r.w}a${q} ${q} 0 0 1 ${-q} ${-q}v${2 * q - r.h}a${q} ${q} 0 0 1 ${q} ${-q}z`; };
  function place(A) { // the note goes where it covers neither the lit things nor the way between them
    const w = tip.offsetWidth, h = tip.offsetHeight, m = 14, a = A.a, b = A.b, lit = [a, ...(b ? [b] : []), ...(A.c ? [A.c] : [])], c = mid(a), W = innerWidth, H = innerHeight;
    if (b) { const p = mid(a), q = A.to; for (let i = 1; i < 6; i++) lit.push({ x: p.x + ((q.x - p.x) * i) / 6 - 26, y: p.y + ((q.y - p.y) * i) / 6 - 26, w: 52, h: 52 }); }
    const at = [[c.x - w / 2, a.y - h - m], [a.x - w - m, c.y - h / 2], [a.x + a.w + m, c.y - h / 2], [c.x - w / 2, a.y + a.h + m], ...(b ? [[b.x - w - m, b.y + b.h / 2 - h / 2], [b.x + b.w + m, b.y + b.h / 2 - h / 2]] : []), [m, H / 2 - h / 2], [W - w - m, H / 2 - h / 2], [W / 2 - w / 2, m]]
      .map(([x, y]) => ({ x: Math.max(m, Math.min(W - w - m, x)), y: Math.max(m, Math.min(H - h - m, y)), w, h }));
    const p = at.find((r) => !lit.some((q) => meet(r, q))) || at[at.length - 1]; tip.style.transform = `translate(${Math.round(p.x)}px,${Math.round(p.y)}px)`;
  }
  function say(step, over) {
    const t = `${step.id}|${over || ''}|${step.t()}`; if (t === text) return; text = t; tip.querySelector('b').textContent = step.t(); const s = tip.querySelector('span'), pip = (e) => `<em class="co-el ${e}">${L({ fire: 'Fire', wind: 'Wind' }[e], { fire: 'ไฟ', wind: 'ลม' }[e])}</em>`;
    if (over) s.textContent = over; else if (step.elem) s.innerHTML = `${pip(step.elem[0])} ${step.s()} ${pip(step.elem[1])} ${step.more()}`; else s.textContent = step.s();
    el.querySelector('.co-skip').textContent = L('Skip tutorial', 'ข้ามบทเรียน'); el.querySelectorAll('.co-dots i').forEach((d, i) => { d.className = i < k ? 'ok' : i === k ? 'now' : ''; });
  }
  function frame(now) {
    if (dead) return; if (st.gone) return destroy(); raf = requestAnimationFrame(frame);
    while (k < STEPS.length && STEPS[k].done(g)) { k++; T.id = k < STEPS.length ? STEPS[k].id : ''; since = 0; if (k < STEPS.length) { S.hidePreview && S.hidePreview(); if (!st.pendingFx) M.render(); } }
    const step = STEPS[k], quiet = !step || st.intro || st.busy || st.pendingFx || g.active !== 0 || g.over; const A = quiet ? null : aimOf(step.id);
    el.classList.toggle('on', !!A); if (!A) { since = 0; return; }
    if (!since) { since = now; if (shown !== step.id) { shown = step.id; SFX.page && SFX.page(); } }
    say(step, A.say); const busyHand = !!document.getElementById('dragGhost') || !!st.aimHold || !!st.mode, a = clampBox(A.a), b = A.b && clampBox(A.b), adv = box($('#elemBadgeLayer .elem-adv.foe'), 4), c = adv && clampBox(adv); if (b && meet(a, b)) { const top = a.y < b.y ? a : b, low = top === a ? b : a, y = (top.y + top.h + low.y) / 2; if (y > top.y + 20 && y < low.y + low.h - 20) { low.h += low.y - y - 1; low.y = y + 1; top.h = y - 1 - top.y; } } // two units close together: split the light between them
    if (c && b && meet(b, c)) { if (c.x + c.w / 2 > b.x + b.w / 2) { const e = c.x + c.w; c.x = b.x + b.w + 1; c.w = e - c.x; } else c.w = b.x - 1 - c.x; } // the element bonus is the lesson: light it up too
    path.setAttribute('d', `M0 0H${innerWidth}V${innerHeight}H0z${hole(a)}${b ? hole(b) : ''}${c && c.w > 20 ? hole(c) : ''}`);
    [[rings[0], a], [rings[1], b]].forEach(([r, q]) => { r.style.display = q ? '' : 'none'; if (q) r.style.cssText = `transform:translate(${q.x}px,${q.y}px);width:${q.w}px;height:${q.h}px`; }); rings[0].classList.toggle('dimmed', busyHand);
    place({ ...A, a, b, c });
    const p = { x: a.x + a.w / 2, y: a.y + Math.min(a.h * (A.tap ? 0.7 : 0.5), Math.max(16, innerHeight - 58 - a.y)) }, T1 = 2100, u = ((now - since) % T1) / T1; let x = p.x, y = p.y, press = 0, al = 1;
    if (busyHand) al = 0; else if (A.tap || calm) press = A.tap ? Math.max(0, Math.sin(u * Math.PI * 4)) : 0;
    else { const v = Math.max(0, Math.min(1, (u - 0.18) / 0.5)), e = v * v * (3 - 2 * v); x += (A.to.x - p.x) * e; y += (A.to.y - p.y) * e; press = u > 0.1 && u < 0.72 ? 1 : 0; al = u < 0.06 ? u / 0.06 : u > 0.84 ? Math.max(0, (0.94 - u) / 0.1) : 1; }
    hand.style.transform = `translate(${x - 14}px,${y - 6}px) scale(${1 - press * 0.14})`; hand.style.opacity = al; hand.classList.toggle('press', press > 0.5);
  }
  // a press anywhere else: the note shakes its head
  const onDown = (e) => { if (!el.classList.contains('on') || e.target.closest('#coach,#homeBtn,#muteBtn,#bgmBtn,#langBtn,#hudMenu')) return; if ([...rings].some((r) => { if (r.style.display === 'none') return false; const q = r.getBoundingClientRect(); return e.clientX >= q.left && e.clientX <= q.right && e.clientY >= q.top && e.clientY <= q.bottom; })) return; nudge(); };
  function nudge() { if (!calm) tip.animate([0, -9, 8, -5, 3, 0].map((d) => ({ translate: `${d}px 0` })), { duration: 340 }); }
  S.root.addEventListener('pointerdown', onDown, true);
  function destroy() { if (dead) return; dead = true; cancelAnimationFrame(raf); el.remove(); S.root.classList.remove('coached'); S.root.removeEventListener('pointerdown', onDown, true); }
  raf = requestAnimationFrame(frame);
  return { canEnd: () => T.id === 'end', nudge, destroy };
}

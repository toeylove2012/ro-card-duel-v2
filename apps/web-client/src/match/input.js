// Player input: click-to-target, drag to play / attack / forge, touch hand state machine, aiming arrow, emotes, top bar.
import { L } from './shared.js';
import { SFX, toggleMuted, toggleBgm } from './sound.js';
import { endTowerRun } from '../ui/meta.js';
import { modal } from '../ui/metaKit.js';
import { clearMatch } from './savedMatch.js';
import { whyCard, whyMinion, whyPower, whyTarget } from './why.js';

const EMOTES = ['Greetings, adventurer!', 'Well played!', 'Thanks!', 'Oops...', 'Prepare yourself!', '/heh almost had you!'];
const EMOTES_AI = ['Hmph.', 'Nice try!', '/swt', 'Good game!'];

const isSpell = (g, i) => g.cards[g.players[0].hand[i].id].type === 'spell'; // an Elusive minion is no target for it
const PLAY_Y = 640; // stage units: a card let go above this line is played
export function mountInput(M) {
  const { g, st, S, E, cards, opts } = M;
  const render = () => M.render(), afterAction = () => M.afterAction();
  const isT = (ref) => st.mode && st.mode.targets.some((t) => E.sameRef(t, ref));
  const cancel = () => { st.mode = null; st.aimHold = false; clearAim(); };
  // ---------- one action ahead ----------
  // The engine is done at once, the board still shows it. Whatever is asked for meanwhile (one thing, the last one counts) is done as soon as the board is still:
  // choosing and aiming work all the time, only a choice window, a turn change and the end of the match close the door.
  const locked = () => g.active !== 0 || st.busy || g.over || !!g.pending || !!st.mull;
  let next = null;
  function soon(sel, run) { if (!st.pendingFx) { drop(); return run(); } next = run; S.markQueued(sel); }
  function drop() { if (next) { next = null; } S.markQueued(''); }
  function flush() { // called by turns.js when the last animation is over
    const run = next; drop(); if (run && !locked() && !st.gone) run();
    const m = st.mode; if (!m) return; // still aiming at something: is it still true?
    if (locked()) { cancel(); return render(); }
    if (m.type === 'play') { m.hand = g.players[0].hand.findIndex((c) => c.uid === m.card); if (m.hand < 0 || !E.canPlay(g, 0, m.hand)) { cancel(); return render(); } m.targets = E.validTargets(g, 0, E.needsTarget(g, 0, m.hand), isSpell(g, m.hand)); }
    else if (m.type === 'attack') { const f = m.from.kind === 'minion' ? E.findMinion(g, m.from.uid) : null; if (m.from.kind === 'hero' ? !E.canHeroAttack(g, 0) : !f || !E.minionCanAttack(g, f.m)) { cancel(); return render(); } m.targets = f ? E.minionTargets(g, f.m) : E.attackTargets(g, 0); }
    else { const ts = m.type === 'power' ? (E.powerUsable(g, 0) ? E.validTargets(g, 0, E.heroPower(g, 0).target, true) : []) : (() => { const f = E.findMinion(g, m.uid); return f && !whyMinion(E, g, f.m) ? E.validTargets(g, 0, E.locationTargetSpec(g, f.m)) : []; })(); if (!ts.length) { cancel(); return render(); } m.targets = ts; }
    if (run) render();
  }
  // no: say why, at the place where it was asked
  const elRef = (ref) => S.$(ref.kind === 'hero' ? `#hero-${ref.side} .hero-frame` : `.minion[data-uid="${ref.uid}"]`);
  const refuse = (el, why) => { if (why && !st.gone && !st.auto) S.refuse(el, L(why[1], why[2]), why[0]); };
  function onHand(i) {
    if (locked() || !g.players[0].hand[i]) return;
    cancel(); const card = g.players[0].hand[i].uid;
    if (!E.canPlay(g, 0, i)) { refuse(S.$(`#hand .card[data-uid="${card}"]`), whyCard(E, g, i)); return render(); }
    const spec = E.needsTarget(g, 0, i);
    S.setHandOpen(false); // fold the hand so the whole board (and your own hero) can be targeted
    if (spec) { st.mode = { type: 'play', hand: i, card, targets: E.validTargets(g, 0, spec, isSpell(g, i)) }; return render(); }
    soon(`#hand .card[data-uid="${card}"]`, () => { const k = g.players[0].hand.findIndex((c) => c.uid === card); if (k < 0 || !E.canPlay(g, 0, k)) return render(); E.playCard(g, 0, k, null); afterAction(); });
  }
  function startHeroAttack() { cancel(); st.mode = { type: 'attack', from: { side: 0, kind: 'hero' }, targets: E.attackTargets(g, 0) }; render(); }
  function onBoard(ref, isLoc) {
    if (g.over || st.busy || g.pending || st.mull) return;
    if (st.mode && isT(ref)) {
      const m = st.mode; cancel(); if (st.pendingFx) render();
      return soon(m.type === 'attack' ? (m.from.kind === 'hero' ? '#weapon-0' : `.minion[data-uid="${m.from.uid}"]`) : m.type === 'power' ? '#power-0' : m.type === 'loc' ? `.minion[data-uid="${m.uid}"]` : `#hand .card[data-uid="${m.card}"]`, () => {
        if (m.type === 'play') { const k = g.players[0].hand.findIndex((c) => c.uid === m.card); if (k >= 0) E.playCard(g, 0, k, ref); }
        else if (m.type === 'power') E.usePower(g, 0, ref);
        else if (m.type === 'attack') E.attack(g, 0, m.from, ref);
        else if (m.type === 'loc') E.activateLocation(g, 0, m.uid, ref);
        afterAction();
      });
    }
    if (st.mode && !(ref.side === 0 && st.mode.type === 'attack')) refuse(elRef(ref), whyTarget(E, g, st.mode, ref)); // one of your own while you choose an attacker: you changed your mind
    if (ref.side === 0 && g.active === 0) {
      if (ref.kind === 'hero') { if (E.canHeroAttack(g, 0)) return startHeroAttack(); }
      else {
        const f = E.findMinion(g, ref.uid); if (!f) { cancel(); return render(); }
        if (isLoc) {
          cancel(); const spec = E.locationTargetSpec(g, f.m);
          if (spec) { const ts = E.validTargets(g, 0, spec); if (ts.length && !whyMinion(E, g, f.m)) { st.mode = { type: 'loc', uid: f.m.uid, targets: ts }; return render(); } refuse(elRef(ref), whyMinion(E, g, f.m)); return; }
          const why = whyMinion(E, g, f.m); if (why) { refuse(elRef(ref), why); return render(); }
          return soon(`.minion[data-uid="${f.m.uid}"]`, () => { E.activateLocation(g, 0, f.m.uid, null); afterAction(); });
        }
        if (E.titanBound(f.m)) { cancel(); st.titan = f.m.uid; return render(); } // pick one of its skills
        if (E.minionCanAttack(g, f.m)) { cancel(); st.mode = { type: 'attack', from: ref, targets: E.minionTargets(g, f.m) }; return render(); }
        if (!st.mode) refuse(elRef(ref), whyMinion(E, g, f.m));
      }
    }
    cancel(); render();
  }
  function usePowerClick() {
    if (locked()) return; if (!E.powerUsable(g, 0)) return refuse(S.$('#power-0'), whyPower(E, g));
    const pw = E.heroPower(g, 0); cancel();
    if (pw.target) { const ts = E.validTargets(g, 0, pw.target, true); if (ts.length) { st.mode = { type: 'power', targets: ts }; return render(); } return; }
    soon('#power-0', () => { E.usePower(g, 0, null); afterAction(); });
  }
  // leaving gives the match up, so one stray tap must not do it (our own window: a browser dialog would drop Android out of full screen)
  function askLeave() {
    const run = !!opts.towerRun, m = modal({ title: run ? L('Leave the fight?', 'ออกจากการต่อสู้?') : L('Leave this duel?', 'ออกจากแมตช์นี้?'),
      onClose: () => { M.asking = null; }, body: `<p>${run ? L('Your Weekly Run ends here (counts as a loss). Closing the app instead keeps it: you can continue later.', 'การลงหอคอยประจำสัปดาห์จะจบทันที (นับเป็นแพ้) ถ้าแค่ปิดแอป แมตช์จะยังอยู่ กลับมาเล่นต่อได้') : L('You give this match up. Closing the app instead keeps it: you can continue later.', 'เท่ากับยอมแพ้แมตช์นี้ ถ้าแค่ปิดแอป แมตช์จะยังอยู่ กลับมาเล่นต่อได้')}</p><div class="mm-row"><button class="mt-btn" data-out type="button">${L('Leave', 'ออก')}</button><button class="mt-btn gold" data-stay type="button">${L('Keep playing', 'เล่นต่อ')}</button></div>` });
    M.asking = m; m.el.querySelector('[data-stay]').onclick = m.close;
    m.el.querySelector('[data-out]').onclick = () => { m.close(); if (st.gone) return; if (!g.over) { clearMatch(); if (run) endTowerRun(); } M.leave(M.nav.hub); };
  }
  // one finger at a time: while a card / attack is being dragged, other fingers neither move nor drop it, nor start a second drag
  let held = null; const other = (ev) => held !== null && held !== ev.pointerId && !ev.isPrimary;
  let lastPtr = 'mouse'; S.root.addEventListener('pointerdown', (ev) => { lastPtr = ev.pointerType || 'mouse'; }, true);
  // the click that ends a drag is not a click: it is forgotten at the next press, however late the browser sends it
  S.root.addEventListener('pointerdown', () => { st.noClick = false; }, true);
  S.root.addEventListener('click', (ev) => {
    if ((st.noClick && ev.isTrusted && ev.detail) || (S.noClickUntil || 0) > Date.now()) return;
    const t = ev.target, c = (s) => t.closest(s);
    let el;
    // Hearthstone hand: a click on the docked hand opens it; any click outside the open hand folds it back
    if (c('#hand') && (S.noHandClickUntil || 0) > Date.now()) return;
    if (c('#hand')) { if (!S.handOpen()) { S.setHandOpen(true); return; } if (lastPtr !== 'mouse' || (S.isCompact && S.isCompact())) return; } // touch: taps never play (see the hand state machine)
    else if (S.handOpen()) S.setHandOpen(false);
    if ((el = c('[data-disc]'))) { E.resolvePending(g, el.dataset.disc); return afterAction(); }
    if ((el = c('[data-branch]'))) { E.resolvePending(g, +el.dataset.branch); return afterAction(); }
    if ((el = c('[data-pred]'))) { E.resolvePending(g, +el.dataset.pred); return afterAction(); }
    if ((el = c('[data-mull]'))) { if (el.dataset.mull === '') return; const i = +el.dataset.mull; st.mull.marked.has(i) ? st.mull.marked.delete(i) : st.mull.marked.add(i); return render(); }
    if (c('#rfOreNormal')) { if (st.forge && !st.forge.busy) { st.forge.enriched = false; st.forge.fx = ''; M.forge.renderForge(); } return; }
    if (c('#rfOreEnriched')) { if (st.forge && !st.forge.busy) { st.forge.enriched = true; st.forge.fx = ''; M.forge.renderForge(); } return; }
    if (c('#rfForgeBtn')) { M.forge.forgeRefine(); return; }
    if (c('#rfEquipBtn')) { const f = st.forge; if (f && !f.busy) { const i = g.players[0].hand.indexOf(f.inst); if (i >= 0 && E.canPlay(g, 0, i)) { st.forge = null; E.playCard(g, 0, i, null); return afterAction(); } } return; }
    if (c('#rfCloseBtn')) return M.forge.closeForge();
    if (c('#refineModal')) return; // clicks inside the Forge window never fall through to the board
    if ((el = c('[data-titan]'))) { const uid = st.titan, k = +el.dataset.titan, f = E.findMinion(g, uid); if (!f || !E.titanReady(g, f.m, k)) return; st.titan = null; S.setModal(''); E.useTitan(g, 0, uid, k); return afterAction(); }
    if (st.titan) { st.titan = null; return render(); } // a tap anywhere else closes the skill window
    if (c('#mullOk')) { E.mulligan(g, 0, [...st.mull.marked]); st.mull = null; afterAction(); if (g.active === 1) M.turns.goOn(); return; } // the enemy won the toss: its turn starts now
    if (c('#graveX')) { st.grave = false; return render(); }
    if (c('#tutPlay')) return M.leave(M.nav.play);
    if (c('#again')) return M.leave(M.nav.again);
    if (c('#runNext')) return M.leave(() => M.nav.nextFloor(st.auto));
    if (c('#menu') || c('#homeBtn')) {
      if (g.over || M.coach) return M.leave(M.nav.hub);
      return askLeave();
    }
    if (c('#grave-0') || c('#grave-1')) { st.grave = c('#grave-1') ? 'foe' : 'me'; return render(); } // 0 = your graveyard, 1 = the enemy's
    if (c('#muteBtn')) return S.setMute(toggleMuted());
    if (c('#bgmBtn')) return S.setBgm(toggleBgm());
    if ((el = c('[data-emote]'))) { S.say(0, EMOTES[+el.dataset.emote]); S.emoteWheel(false); setTimeout(() => { if (!st.gone && Math.random() < 0.6) S.say(1, EMOTES_AI[Math.floor(Math.random() * EMOTES_AI.length)]); }, 1200); return; }
    if (c('#autoBtn')) { if (M.coach) return; st.auto = !st.auto; g.ai0 = st.auto; render(); if (st.auto && g.active === 0 && !st.busy && !g.over) M.turns.autoLoop(); return; }
    if (c('#endTurn')) { if (M.coach && !M.coach.canEnd()) return M.coach.nudge(); if (!locked()) { cancel(); soon('#endTurn', () => { SFX.endTurn(); M.turns.endPlayerTurn(); }); } return; }
    if (c('#power-0')) return usePowerClick();
    if (c('#weapon-0')) { if (!locked() && E.canHeroAttack(g, 0)) startHeroAttack(); return; }
    if ((el = c('.card[data-hand]'))) { if (el.closest('#hand')) return onHand(+el.dataset.hand); }
    if ((el = c('.minion'))) return onBoard({ side: +el.dataset.owner, kind: 'minion', uid: +el.dataset.uid }, el.classList.contains('is-location'));
    if ((el = c('.hero'))) return onBoard({ side: +el.id.split('-')[1], kind: 'hero' });
    S.emoteWheel(false);
    if (st.mode) { cancel(); render(); }
  });
  S.root.addEventListener('contextmenu', (ev) => {
    drop(); if (S.handOpen()) { ev.preventDefault(); S.setHandOpen(false); if (!st.mode) return; }
    if (st.mode) { ev.preventDefault(); st.cancelledAim = !!st.aimHold; cancel(); st.powerHold = false; render(); return; } // right-click = cancel aiming
    if (ev.target.closest('#hero-0')) { ev.preventDefault(); S.emoteWheel(true, EMOTES); }
  });
  const onKey = (ev) => {
    if (st.gone) return window.removeEventListener('keydown', onKey);
    if (ev.key !== 'Escape') return; drop();
    if (S.handOpen()) S.setHandOpen(false);
    if (st.titan) { st.titan = null; render(); }
    if (st.mode && !st.aimHold) { cancel(); render(); }
  };
  window.addEventListener('keydown', onKey);
  S.root.addEventListener('dblclick', (ev) => { if (ev.target.closest('#hero-0') && !st.mode) S.emoteWheel(true, EMOTES); });
  // ---------- aiming: one red-line arrow + lethal skull for every targeting mode ----------
  const stageXY = (cx, cy) => S.stagePt(cx, cy);
  const refUnder = (x, y) => {
    const u = document.elementFromPoint(x, y), tEl = u && u.closest('.minion, .hero');
    if (!tEl) return null;
    return tEl.classList.contains('hero') ? { side: +tEl.id.split('-')[1], kind: 'hero' } : { side: +tEl.dataset.owner, kind: 'minion', uid: +tEl.dataset.uid };
  };
  const modeOrigin = (m) => {
    if (!m) return null;
    if (m.origin) return m.origin;
    if (m.type === 'attack') return S.ptOfRef(m.from);
    if (m.type === 'power') return S.centerOf(S.$('#power-0'));
    if (m.type === 'loc') return S.ptOfRef({ side: 0, kind: 'minion', uid: m.uid });
    return S.ptOfRef({ side: 0, kind: 'hero' });
  };
  const modeAction = (m, target) => m.type === 'attack' ? { type: 'attack', from: m.from, target } : m.type === 'power' ? { type: 'power', target }
    : m.type === 'loc' ? { type: 'loc', uid: m.uid, target } : { type: 'play', hand: m.hand, target };
  let aimKey = '';
  function aim(cx, cy) {
    const m = st.mode; if (!m) return;
    if (m.type === 'play') S.castAim((g.players[0].hand[m.hand] || {}).id, stageXY(cx, cy)); // its card becomes the spell while you choose
    S.arrow.set(modeOrigin(m), stageXY(cx, cy)); hintTargets(m);
    const ref = refUnder(cx, cy), ok = !!(ref && isT(ref));
    S.arrow.valid(ok);
    const key = ok ? `${m.type}|${ref.kind}${ref.side}${ref.uid || ''}` : '';
    if (key === aimKey) return; aimKey = key; if (ok) SFX.lock();
    const pv = ok ? E.previewAction(g, 0, modeAction(m, ref)) : { dies: [], weak: [] };
    S.lethal(pv.dies); S.elemBadges(pv.adv, m.type === 'attack' ? m.from : null); S.hpPreview(pv.hp);
  }
  // as soon as you start aiming, every target your element beats is marked, before you point at any of them
  let hintMode = null;
  function hintTargets(m) {
    if (m === hintMode) return; hintMode = m; const out = [];
    for (const side of [0, 1]) for (const ref of [{ side, kind: 'hero' }, ...g.players[side].board.map((x) => ({ side, kind: 'minion', uid: x.uid }))]) if (isT(ref) && E.previewAction(g, 0, modeAction(m, ref)).adv.some((a) => a.ref.kind === ref.kind && a.ref.side === ref.side && a.ref.uid === ref.uid)) out.push(ref);
    S.elemHints(out);
  }
  const clearAim = () => { S.castAimEnd(); aimKey = ''; hintMode = null; S.arrow.set(null); S.lethal([]); S.elemBadges([]); S.elemHints([]); S.hpPreview([]); };

  // drag a hand card: onto the board = play, onto a target = cast (arrow), onto the Forge = refine
  S.root.addEventListener('pointerdown', (ev) => {
    let cardEl = ev.target.closest('#hand .card[data-hand]') || (ev.target.id === 'hand' && !S.handOpen() && S.$('#hand .card[data-hand]')); if (!cardEl || ev.button > 0 || other(ev)) return; // the whole docked fan is one big button, gaps included
    // Touch (or the phone layout) is a strict Hearthstone-mobile state machine — taps never play a card:
    //  docked hand: a tap only opens it · expanded hand: tap / double tap / hold / slide = Peek only ·
    //  a card is picked up only by a clear upward drag (PICKUP px); released back near the hand = cancelled.
    // Mouse on a desktop layout keeps click-to-select and drag-to-play.
    const touchUI = ev.pointerType !== 'mouse' || !!(S.isCompact && S.isCompact());
    const canAct = !locked();
    let idx = +cardEl.dataset.hand; const x0 = ev.clientX, y0 = ev.clientY; let ghost = null, moved = false, overForge = false, aiming = false, crossed = false;
    if (touchUI && !S.handOpen()) {
      const upD = (e) => { if (e.pointerId !== ev.pointerId) return; window.removeEventListener('pointerup', upD); window.removeEventListener('pointercancel', upD); S.noHandClickUntil = Date.now() + 450; if (e.type === 'pointerup' && Math.hypot(e.clientX - x0, e.clientY - y0) < 24) S.setHandOpen(true); };
      window.addEventListener('pointerup', upD); window.addEventListener('pointercancel', upD);
      return;
    }
    const peekMode = touchUI, PICKUP = 48;
    const handTop = peekMode ? Math.min(...[...S.$('#hand').querySelectorAll('.card[data-hand]')].map((c) => c.getBoundingClientRect().top)) : 0;
    if (!canAct && !peekMode) return;
    held = ev.pointerId;
    let peeking = false; const holdT = peekMode ? setTimeout(() => { peeking = S.peekAt(x0, y0) || peeking; }, 200) : 0;
    // Forge (Hold-Drag only). A weapon of Ragnarok Online below +10 is dropped on #forgeDropZone and opens the refine window (1 Mana a step);
    // a card of another world is dropped on your own deck and is forged at once (2 Mana)
    let inst, canForge, smash, tgts;
    const take = () => { inst = g.players[0].hand[idx]; smash = !!inst && E.canForge(g, 0, idx); canForge = smash || (!!inst && E.canRefine(g, 0, idx));
      const spec = E.canPlay(g, 0, idx) ? E.needsTarget(g, 0, idx) : null; tgts = spec ? E.validTargets(g, 0, spec, isSpell(g, idx)) : []; };
    take();
    const zone = () => S.$(smash ? '#deckForge' : '#forgeDropZone'), deckAt = () => { const r = S.$('#deck-0').getBoundingClientRect(), a = stageXY(r.left, r.top), b = stageXY(r.right, r.bottom); return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, w: b.x - a.x, h: b.y - a.y }; };
    let fdz = null, deck = null;
    const inForge = (p) => (smash ? Math.abs(p.x - deck.x) < deck.w / 2 + 70 && Math.abs(p.y - deck.y) < deck.h / 2 + 46 : p.x >= 1272 && p.x <= 1498 && p.y >= 488 && p.y <= 672); // #forgeDropZone box (1292,506 192x148) + margin
    const forgeOff = () => { if (fdz) fdz.classList.remove('on', 'hot'); };
    const move = (e) => {
      if (e.pointerId !== ev.pointerId) return;
      if (peekMode && !moved) {
        const dx = e.clientX - x0, dy = e.clientY - y0;
        // picked up once the finger has gone 48px up (any direction towards the board) or left the hand upwards
        if (!(canAct && (dy <= -PICKUP || e.clientY < handTop - 12))) { /* sideways (dy above -48) stays a Peek slide */ if (Math.hypot(dx, dy) >= 8) { clearTimeout(holdT); peeking = S.peekAt(e.clientX, Math.max(e.clientY, y0)) || peeking; } return; }
        const seen = S.peeked(), el = seen >= 0 && seen !== idx && S.$(`#hand .card[data-hand="${seen}"]`); if (el) { cardEl = el; idx = seen; take(); } // the finger slid to a neighbour: the card on show is the one that is played
        clearTimeout(holdT); S.peekOff(); peeking = false; // upward: becomes a normal drag-to-play
      }
      if (!canAct) return;
      if (!moved && Math.hypot(e.clientX - x0, e.clientY - y0) < 10) return;
      if (!st.mode && aiming) { aiming = false; if (ghost) ghost.style.visibility = 'visible'; } // right-click cancelled the aim
      if (!moved) { moved = true; cancel(); S.setHandOpen(false); SFX.pick(); ghost = cardEl.cloneNode(true); ghost.id = 'dragGhost'; ghost.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;z-index:400;transition:none;opacity:.95;filter:drop-shadow(0 12px 18px #000c)'; S.$('#dragLayer').appendChild(ghost); cardEl.style.opacity = '.25'; S.$('#board-0').classList.add('dropzone');
        fdz = zone(); if (smash) { deck = deckAt(); Object.assign(fdz.style, { left: deck.x + 'px', top: deck.y + 'px' }); fdz.style.setProperty('--w', Math.min(92, (1600 - deck.x) / 1.28) + 'px'); /* on a wide screen the deck stands close to the edge */ S.$('#dfTitle').innerHTML = L('Forge<br>2 Mana', 'หลอม<br>2 มานา'); fdz.classList.remove('hot'); fdz.classList.add('on'); }
        else if (canForge && fdz) { S.$('#fdzTitle').textContent = L('RO FORGE', 'เตาตีบวก RO'); S.$('#fdzSub').textContent = L('Drop to Refine (1 Mana)', 'วางที่นี่เพื่อตีบวก (1 มานา)'); fdz.classList.remove('hot'); fdz.classList.add('on'); }
      }
      const p = stageXY(e.clientX, e.clientY);
      // targeted card dragged above the hand: switch the ghost for the aiming arrow (Hearthstone style)
      if (tgts.length && !overForge) {
        if (!aiming && p.y < 620 && !st.cancelledAim) { aiming = true; ghost.style.visibility = 'hidden'; st.mode = { type: 'play', hand: idx, card: inst.uid, targets: tgts, origin: (g.cards[g.players[0].hand[idx].id] || {}).type === 'spell' ? null : stageXY(x0, y0) }; /* a spell is aimed from the Hero, where it waits (stage/cast.js) */ st.aimHold = true; render(); S.$('#board-0').classList.remove('dropzone'); }
        else if (aiming && p.y > 660) { aiming = false; ghost.style.visibility = 'visible'; st.mode = null; st.aimHold = false; clearAim(); render(); S.$('#board-0').classList.add('dropzone'); }
      }
      if (aiming) { aim(e.clientX, e.clientY); return; }
      const of = canForge && inForge(p);
      if (of !== overForge) { overForge = of; if (fdz) fdz.classList.toggle('hot', of); S.$('#board-0').classList.toggle('dropzone', !of); }
      // the line it has to cross: past it the card is played, back over it it goes home
      const over = p.y <= PLAY_Y && !of; if (!tgts.length || !E.canPlay(g, 0, idx)) { S.playLine(E.canPlay(g, 0, idx) && !of ? (over ? 'in' : crossed ? 'back' : 'on') : ''); if (over) crossed = true; ghost.classList.toggle('back', crossed && !over && !of); }
      ghost.style.transform = `translate3d(${p.x - 69}px,${p.y - 97}px,0) scale(${of ? 0.7 : 1.15}) rotate(${of ? -10 : -3}deg)`;
    };
    const up = (e) => {
      if (e.pointerId !== ev.pointerId) return;
      held = null; window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      st.cancelledAim = false; clearTimeout(holdT);
      if (peekMode) {
        S.noHandClickUntil = Date.now() + 450; // no ghost click on the hand after a touch on it (taps elsewhere still fold / close the Peek)
        if (!moved) { if (e.type === 'pointerup') S.peekAt(x0, y0); return; } // a tap only peeks (the peek stays until you tap elsewhere)
      } else if (peeking) S.peekOff();
      if (!moved) return;
      ghost && ghost.remove(); S.playLine(''); cardEl.style.opacity = ''; S.$('#board-0').classList.remove('dropzone'); forgeOff();
      st.noClick = true;
      if (aiming) { st.aimHold = false; const ref = refUnder(e.clientX, e.clientY); if (e.type !== 'pointercancel' && st.mode && ref && isT(ref)) return onBoard(ref); if (e.type !== 'pointercancel' && st.mode && ref) refuse(elRef(ref), whyTarget(E, g, st.mode, ref)); cancel(); return render(); }
      if (e.type === 'pointercancel') return render();
      if (peekMode && e.clientY - y0 > -PICKUP) return render(); // let go back down by the hand: cancelled
      const p = stageXY(e.clientX, e.clientY);
      if (canForge && inForge(p)) { cancel(); if (smash) { E.forgeCard(g, 0, g.players[0].hand.indexOf(inst)); M.afterAction(); return; } M.forge.openForge(inst); return; } // the hammer, or the RO Forge window
      if (p.y > PLAY_Y) return render();
      S.dropAt = { x: p.x, y: p.y, t: performance.now() };
      const under = refUnder(e.clientX, e.clientY);
      onHand(idx);
      if (st.mode && under && isT(under)) onBoard(under);
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  });

  // hold-drag from Hero Power, an attacking minion or your armed hero; release on a target = act, elsewhere = cancel.
  // Plain clicks keep the click-then-pick-a-target flow (handled by the click listener).
  S.root.addEventListener('pointerdown', (ev) => {
    if (ev.button > 0 || other(ev) || locked() || st.forge) return;
    const pEl = ev.target.closest('#power-0'), mEl = !pEl && ev.target.closest('#board-0 .minion:not(.is-location)'), hEl = !pEl && !mEl && ev.target.closest('#hero-0, #weapon-0');
    let kind = null, from = null, srcEl = null;
    if (pEl && E.powerUsable(g, 0)) { kind = 'power'; srcEl = pEl; }
    else if (mEl) { const f = E.findMinion(g, +mEl.dataset.uid); if (f && E.minionCanAttack(g, f.m)) { kind = 'attack'; from = { side: 0, kind: 'minion', uid: f.m.uid }; srcEl = mEl; } }
    else if (hEl && E.canHeroAttack(g, 0)) { kind = 'attack'; from = { side: 0, kind: 'hero' }; srcEl = hEl; }
    if (!kind) return;
    held = ev.pointerId;
    const pw = kind === 'power' ? E.heroPower(g, 0) : null, x0 = ev.clientX, y0 = ev.clientY; let moved = false;
    const move = (e) => {
      if (e.pointerId !== ev.pointerId) return;
      if (!moved && Math.hypot(e.clientX - x0, e.clientY - y0) < 10) return;
      if (!moved) {
        moved = true; cancel(); st.aimHold = true;
        if (kind === 'attack') st.mode = { type: 'attack', from, targets: from.kind === 'hero' ? E.attackTargets(g, 0) : E.minionTargets(g, E.findMinion(g, from.uid).m) };
        else { st.powerHold = true; if (pw.target) { const ts = E.validTargets(g, 0, pw.target, true); if (ts.length) st.mode = { type: 'power', targets: ts }; } }
        render();
        if (kind === 'power' && !pw.target) S.$('#board-0').classList.add('dropzone');
      }
      if (st.mode) aim(e.clientX, e.clientY);
    };
    const up = (e) => {
      if (e.pointerId !== ev.pointerId) return;
      held = null; window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      st.cancelledAim = false;
      if (!moved) return; // a plain tap/click
      st.aimHold = false; st.powerHold = false; S.$('#board-0').classList.remove('dropzone');
      st.noClick = true;
      if (e.type === 'pointercancel') { cancel(); return render(); }
      if (kind === 'power' && !pw.target) {
        const p = stageXY(e.clientX, e.clientY);
        if (p.y < 640 && !srcEl.contains(document.elementFromPoint(e.clientX, e.clientY)) && E.powerUsable(g, 0)) { cancel(); return soon('#power-0', () => { E.usePower(g, 0, null); afterAction(); }); }
        return render();
      }
      const ref = refUnder(e.clientX, e.clientY);
      if (st.mode && ref && isT(ref)) return onBoard(ref); // release on a valid target
      if (st.mode && ref && !(ref.side === 0 && st.mode.type === 'attack')) refuse(elRef(ref), whyTarget(E, g, st.mode, ref));
      cancel(); render(); // released elsewhere (or right-clicked away) = cancel
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  });
  // click-to-target: the arrow follows the pointer (mouse, pen and touch)
  S.root.addEventListener('pointermove', (ev) => { if (st.mode && !st.aimHold) aim(ev.clientX, ev.clientY); });
  return { cancel: () => { drop(); cancel(); }, flush };
}

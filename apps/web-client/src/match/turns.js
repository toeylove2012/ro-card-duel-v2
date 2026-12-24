// Whose turn it is: runs the engine's events through the animation queue, plays the enemy and AUTO turns, owns the turn timer.
import { sleep } from './shared.js';
import { GAME_RULES } from '@engine/rules.js';

const TURN_SECONDS = GAME_RULES.TURN_SECONDS; // SSOT: packages/game-engine/src/rules.js

export function mountTurns(M) {
  const { g, st, S, E, cards } = M;
  const render = () => M.render();
  // The engine resolves instantly; the board is re-rendered by the animation queue so every hit, death and trap can be
  // seen in order. Input is locked while the queue plays (the turn timer is not).
  function afterAction() {
    const evs = [...g.events]; g.events.length = 0; M.save(); if (M.hints) M.hints.sync(evs);
    if (!evs.length) { render(); return st.fx; }
    if (evs.some((e) => e.type === 'play' && cards[e.id] && cards[e.id].type === 'location')) S.holdEnv = true;
    st.pendingFx++; S.animating = true; S.queueEvents(evs); // drawn cards / Health totals wait for their own animation
    st.fx = st.fx.then(() => (st.gone ? null : S.playEvents(g, evs, st.snap, render))).catch((e) => console.error('animation', e))
      .then(() => { st.pendingFx--; S.dropEvents(evs); if (!st.gone) render(); });
    return st.fx;
  }
  // A choice only the human can answer: wait for it (the engine opens it on the player's own turn, this is a safety net)
  async function humanChoice() { while (g.pending && g.pending.side === 0 && !st.auto && !st.gone && !g.over) await sleep(120); }
  async function playEnemyTurn() {
    let guard = 80;
    while (!g.over && g.active === 1 && guard-- > 0 && !st.gone) {
      await st.fx; await humanChoice(); await sleep((st.auto ? 260 : 420) / S.getSpeed());
      if (st.gone) return;
      const acted = E.aiStep(g, 1); afterAction();
      if (!acted) break;
    }
    if (!g.over && g.active === 1 && !st.gone) { await st.fx; await humanChoice(); await sleep(200); if (st.gone) return; E.endTurn(g); afterAction(); }
  }
  // An unexpected error must never leave the board locked: drop the open choice and hand the turn over
  function recover(e, side) {
    console.error('turn', e);
    if (st.gone || g.over || g.active !== side) return;
    g.pending = null; g.pendingQ.length = 0;
    try { E.endTurn(g); } catch (e2) { console.error('turn', e2); if (g.active === side) { g.active = 1 - side; } }
    afterAction();
  }
  async function enemyTurn(ended = false) { // ended: your turn is already over (a match that was closed during the enemy's turn)
    S.setHandOpen(false);
    st.busy = true;
    try { if (!ended) { E.endTurn(g); afterAction(); } await playEnemyTurn(); } catch (e) { recover(e, 1); }
    await st.fx; if (st.gone) return;
    st.busy = false; st.left = TURN_SECONDS; render();
    if (st.auto && !g.over && g.active === 0) autoLoop();
  }
  function goOn() { if (g.active === 1) enemyTurn(true); else if (st.auto) autoLoop(); }
  async function autoLoop() {
    if (st.busy) return; st.busy = true; render();
    try {
      let guard = 80;
      while (st.auto && !g.over && g.active === 0 && guard-- > 0 && !st.gone) {
        await st.fx; await sleep(380 / S.getSpeed());
        if (st.gone || !st.auto) break;
        if (g.pending) { E.resolvePending(g, E.aiPendingChoice(g)); afterAction(); if (g.over) break; }
        const acted = E.aiStep(g, 0); afterAction();
        if (g.over || !acted) break;
      }
    } catch (e) { console.error('auto', e); }
    if (st.gone) return;
    st.busy = false;
    if (st.auto && !g.over && g.active === 0) { await sleep(200); if (st.gone || st.busy) return; resolveOpenChoices(); M.input.cancel(); return enemyTurn(); }
    render();
  }
  function resolveOpenChoices() { let n = 10; while (g.pending && !g.over && n-- > 0) { E.resolvePending(g, E.aiPendingChoice(g)); afterAction(); } }
  function clearTimer() { S.fuse(null); const t = S.$('#timerPill'); if (t) t.innerHTML = ''; }
  function endPlayerTurn() { st.forge = null; clearTimer(); st.left = TURN_SECONDS; enemyTurn(); }
  // the countdown inside an open choice (the top bar is behind it)
  function showTime() {
    const c = S.$('#pendTimer'); if (!c) return; if (!st.timer) { c.textContent = ''; return; }
    c.textContent = `\u23F1 ${st.left}`; c.classList.toggle('low', st.left <= 10);
  }
  // Turn timer (GAME_RULES.TURN_SECONDS). It keeps running during Discover / Predict / job choices, the Forge and the
  // Graveyard; when it runs out, open choices are made for the player and the turn ends.
  function startTimer() {
    clearInterval(window.__roTimer);
    window.__roTimer = setInterval(() => {
      if (st.gone || g.over) { clearInterval(window.__roTimer); return; }
      if (!st.timer || g.active !== 0 || st.busy || st.mull || st.intro) return; // solo play is untimed unless the player switches the timer on
      st.left--; const t = S.$('#timerPill'); if (t) t.innerHTML = '&#9201; ' + st.left; S.fuse(st.left); showTime();
      if (st.left > 0) return;
      M.input.cancel(); resolveOpenChoices();
      if (g.over) return;
      endPlayerTurn();
    }, 1000);
  }
  return { afterAction, enemyTurn, goOn, autoLoop, endPlayerTurn, startTimer, showTime };
}

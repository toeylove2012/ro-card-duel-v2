// One duel: creates the engine game and the stage, and connects turns, input, Forge and modals.
//   M (match context) = { g, st, S, E, cards, opts, mine, opp, nav } + the parts below; parts call each other through M.
import { HAMMER } from '../classic/stage/forgeSmash.js';
import { PROPS } from '../classic/stage/wreck.js';
import { newDeeds } from './deeds.js';
import * as ENGINE from '@engine/index.js';
import { GAME_RULES } from '@engine/rules.js';
import CARD_DB from '@shared/cards.json';
import questsData from '@shared/quests.json';
import manifest from '@shared/assets-manifest.json';
import { pickBoard, boardUrl } from '../classic/boardPick.js';
import { mountStage } from '../classic/stage.js';
import { onLang } from '../classic/i18n.js';
import { loadEcon, recordMatchEconomy, towerRunInfo, towerRunWon, endTowerRun } from '../ui/meta.js';
import { HEROES, L, asset, artOf, esc, portrait, patchStore } from './shared.js';
import { SFX, isMuted, isBgmOn, bgmPlay, setTheme, primeAudio } from './sound.js';
import { holdMatch, loadOne, preloadImages, releaseMatch } from './images.js';
import { matchLoadout, runLoadout } from './loadout.js';
import { skinImages } from '../classic/cardSkin.js';
import { BOARD_ART, CHARMS, SIGNS, STATE_ART } from '../classic/symbols.js';
import { mountModals } from './modals.js';
import { mountForge } from './forge.js';
import { mountInput } from './input.js';
import { mountTurns } from './turns.js';
import { claimMatch, clearMatch, onTakenOver, ownsMatch, writeMatch } from './savedMatch.js';
import { hintsSeen, mountFirstHints } from './firstHints.js';
import { setupTutorial, tutorialRules, mountCoach } from './tutorial.js';

const TURN_SECONDS = GAME_RULES.TURN_SECONDS; // SSOT: packages/game-engine/src/rules.js
// Mobile: fullscreen + landscape lock on Android (needs a user gesture); iOS gets the rotate hint instead.
const isTouch = () => matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
function goLandscape() {
  if (!isTouch()) return;
  const lock = () => { try { const o = screen.orientation; if (o && o.lock) o.lock('landscape').catch(() => {}); } catch {} };
  try {
    const el = document.documentElement, rq = el.requestFullscreen || el.webkitRequestFullscreen;
    if (!document.fullscreenElement && !document.webkitFullscreenElement && rq) { const pr = rq.call(el, { navigationUI: 'hide' }); if (pr && pr.then) pr.then(lock, () => {}); else lock(); } else lock();
  } catch {}
}

// box: the menu container (hidden during the duel) · deck: card ids / golden copies · mastery: { golden } of this class
// nav: { hub, again, nextFloor(auto) } — where the result screen's buttons go
// resume: a match from savedMatch.js; false is returned when this version cannot play it on
export function startMatch({ box, mine, opp, deck, mastery, diff, opts = {}, nav, resume = null }) {
  const isBoss = !!HEROES[opp].boss, coachT = opts.tutorial ? { id: '', foeDone: false } : null, E = coachT ? tutorialRules(ENGINE, coachT) : ENGINE;
  const data = { cards: CARD_DB, heroes: HEROES, quests: questsData.QUESTS, kafra: questsData.KAFRA_POOLS };
  // who starts: the toss is real in a duel. Against a boss, and in the lesson, it is always you (the bosses are balanced that way)
  let qaFirst = null; try { qaFirst = localStorage.getItem('ro_qa_first'); } catch {}
  const first = isBoss || coachT || opts.trial ? 0 : qaFirst === '0' || qaFirst === '1' ? +qaFirst : Math.random() < 0.5 ? 0 : 1;
  const g = resume ? E.loadGame(resume.g, data) : E.createGame({ ...data, hero0: mine, hero1: opp, deck0: deck, first, seed: (Math.random() * 2 ** 31) | 0, aiDiff: opts.diff || (isBoss ? 'mvp' : diff) });
  if (!g) return false;
  if (opts.trial) for (const p of g.players) { p.hand = []; p.deck = []; } // the trial sets its own table: no other card's picture is loaded
  const st = { mode: null, busy: false, recorded: false, reward: '', auto: resume ? !!resume.auto : !!opts.auto, left: (resume && resume.left) || TURN_SECONDS, mull: null, intro: !opts.auto && !resume && !opts.trial, timer: false, forge: null, grave: false, powerHold: false, aimHold: false, cancelledAim: false, pendingFx: 0, snap: {}, fx: Promise.resolve(), gone: false, deeds: newDeeds(resume && resume.deeds, !!resume) };
  g.ai0 = st.auto; if (coachT) setupTutorial(ENGINE, g);
  const cards = g.cards; // this match's card set (shared data + generated job cards)
  { const elig = g.players[0].hand.map((c, i) => i).filter((i) => E.mulliganable(g, g.players[0].hand[i])); if (!st.auto && !coachT && !opts.trial && elig.length && (!resume || resume.mull)) st.mull = { marked: new Set() }; }
  // Pictures: only what this match can show (loadout.js), in the order it needs them. The VS opening stays until the board, both heroes, both
  // hands and both decks are ready; tokens and Job Cards follow while the Mulligan is open.
  let qaBoard = null; try { qaBoard = localStorage.getItem('ro_qa_board'); } catch {}
  const board = opts.trial ? 'aldermere' : pickBoard({ tower: !!(opts.tower || opts.towerRun), returner: E.isReturner(g, 0) || E.isReturner(g, 1), override: qaBoard }), arts = (l) => l.map((c) => artOf(cards[c.id] || {})), [me, foe] = g.players;
  const picOf = (id) => { const d = cards[id] || {}, k = d.type === 'hero' && d.heroKey; return !k ? artOf(d) : manifest.CARD_ARTS[k] ? asset(manifest.CARD_ARTS[k]) : portrait(k); }, once = (l) => [...new Set(l.filter(Boolean))]; // a Job Card shows its class portrait
  const ids = (l) => l.map((c) => c.id), plan = matchLoadout({ decks: [ids(me.deck).reverse(), ids(foe.deck).reverse()], hands: [ids(me.hand), ids(foe.hand)], cards, quests: g.quests, jobCardId: E.jobCardId });
  const field = [...me.board, ...foe.board].map((m) => m.id), must = once([asset(boardUrl(manifest, board)), portrait(me.heroId), portrait(foe.heroId), asset('/assets/cardback_stair.webp'), asset(`/assets/ui/board/deck_rest_${board}.webp`), ...skinImages(asset), ...Object.values(STATE_ART).map((f) => asset('/assets/ui/state/' + f)), ...Object.values(BOARD_ART).map((f) => asset('/assets/ui/board/' + f)), ...CHARMS.map((k) => SIGNS[k]), ...['el_fire', 'el_water', 'el_wind', 'el_holy', 'el_shadow'].map((n) => asset(`/assets/frames/mf_${n}.webp`)), ...[...plan.first, ...field].map(picOf)]), power = [me, foe].map((p) => artOf(E.heroPower(g, p.side))); // `field`: a match that is continued
  const deckPics = once([...power, ...plan.deck.map(picOf)]).filter((u) => !must.includes(u)), rest = once([...plan.made.map(picOf), ...([...me.deck, ...me.hand, ...foe.deck, ...foe.hand].some((c) => (cards[c.id] || {}).forge) ? [asset(HAMMER)] : []), ...(PROPS[board] ? [...Object.keys(PROPS[board]).map((k) => `wreck_${k}`), 'crew_mossling', 'crew_hammer'].map((n) => asset(`/assets/toys/${n}.webp`)) : []), ...([me, foe].some((p) => p.heroId === 'shadowmonarch') ? ['atlas', 'arise', 'monarchs_domain'].map((n) => asset(`/assets/vfx/vfx_sl_${n}.webp`)) : [])]).filter((u) => !must.includes(u) && !deckPics.includes(u));
  holdMatch([...must, ...deckPics, ...rest]); const loading = runLoadout({ must, deck: deckPics, rest }, (u) => loadOne(u));
  loading.ready.then(() => { st.mullReady = true; if (!st.gone) render(); });
  // cards the opponent holds (also those made during the match) and both next draws: their pictures go first, so nothing is ever turned over black
  let held = ''; const soon = () => { const l = [...foe.hand, ...foe.deck.slice(-2), ...me.hand, ...me.deck.slice(-2)], k = l.map((c) => c.id).join(); if (k !== held) { held = k; preloadImages(arts(l), 0, true); } };
  goLandscape(); document.body.classList.add('in-duel');
  if (!document.getElementById('roRotate')) { // iOS (no orientation lock): a clear rotate-your-phone screen while in a duel
    const rh = document.createElement('div'); rh.id = 'roRotate';
    rh.innerHTML = `<div class="rh-phone"><i></i></div><b id="rhTitle"></b><span id="rhSub"></span><button id="rhGo" type="button"></button>`;
    document.body.appendChild(rh); rh.querySelector('#rhGo').onclick = () => { rh.classList.add('dismissed'); goLandscape(); };
  }
  { const rh = document.getElementById('roRotate'); rh.querySelector('#rhTitle').textContent = L('Rotate your phone', 'หมุนโทรศัพท์เป็นแนวนอน'); rh.querySelector('#rhSub').textContent = L('Stairbound plays best in landscape.', 'Stairbound เล่นได้ดีที่สุดในแนวนอน'); rh.querySelector('#rhGo').textContent = L('Continue anyway', 'เล่นต่อแบบนี้'); }
  box.style.display = 'none';
  g.players[0].goldenHero = !!mastery.golden; // cosmetic: golden Hero Power tokens + golden Job (hero) cards
  const S = mountStage({ parent: document.body, E, cards, heroes: HEROES, quests: questsData.QUESTS, asset, manifest, sfx: SFX });
  S.setMastery(mastery);
  // battlefield board: The Long Stair > Lugunica (either side plays the Returner) > Prontera
  S.setBoard(board);
  st.timer = !coachT && (S.timerOn() || !!opts.pvp); S.onTimer = (on) => { st.timer = !coachT && (on || !!opts.pvp); if (!st.timer) S.fuse(null); else st.left = TURN_SECONDS; render(); };
  primeAudio(); S.setMute(isMuted());
  setTheme(g.players.map((p) => p.baseHeroId || p.heroId), (src) => asset('/' + src), g.players.map((p) => (HEROES[p.heroId] || {}).tier || 1));
  if (isBgmOn()) bgmPlay(true);
  S.setBgm(isBgmOn());

  const M = { g, st, S, E, cards, opts, mine, opp, isBoss, nav, render, leave, save, asking: null };
  M.modals = mountModals(M); M.forge = mountForge(M); M.turns = mountTurns(M); M.afterAction = M.turns.afterAction; M.input = mountInput(M);
  const offLang = onLang(() => { render(); });
  // written after every action (6 KB): what you did cannot be taken back by a reload, and nothing is lost by one either
  function save() { if (!coachT && !opts.trial && !g.over && !st.gone && ownsMatch()) writeMatch({ mine, opp, opts, auto: st.auto, left: st.left, mull: !!st.mull, deeds: st.deeds, g: E.saveGame(g) }); }
  if (!coachT && !opts.trial) claimMatch();
  const offTaken = coachT || opts.trial ? () => {} : onTakenOver(() => { if (!st.gone && !g.over) leave(() => nav.taken()); });
  function leave(fn) { offTaken(); if (M.asking) M.asking.close(); offLang(); if (hints) hints.destroy(); if (M.coach) { tutorialSeen(); M.coach.destroy(); } st.gone = true; releaseMatch(); bgmPlay(false); setTheme([]); clearInterval(window.__roTimer); M.input.destroy(); S.destroy(); box.style.display = ''; fn(); }

  function render() {
    if (st.gone) return;
    if (g.over && !st.recorded) { st.recorded = true; saveResult(); if (st.gone) return; } // saved at once: closing the app cannot lose (or dodge) a result
    if (st.mullReady) soon(); S.render(g, st); S.setModal(M.modals.modalHTML()); M.forge.renderForge(); st.snap = S.snapshot(g);
    M.turns.showTime();
    if (g.over && !st.presented && !st.pendingFx) { st.presented = true; presentResult(); } // shown only after the last hit has played
  }
  function saveResult() {
    if (opts.trial) return; if (coachT) return tutorialSeen(); // a lesson: no gold, no stats
    if (!ownsMatch()) return leave(() => nav.taken()); // played on in another tab: that one gets the result
    clearMatch();
    const won = g.winner === 0, practice = isBoss && !opts.towerRun;
    patchStore((s) => { s.stats = s.stats || {}; s.stats.games = (s.stats.games || 0) + 1; if (won) { s.stats.wins = (s.stats.wins || 0) + 1; if (!practice) { s.classWins = s.classWins || {}; s.classWins[mine] = (s.classWins[mine] || 0) + 1; } } });
    st.reward = recordMatchEconomy(won, opp, isBoss, { practice });
    if (opts.towerRun) { if (won) towerRunWon(); else endTowerRun(); }
    st.mvpDrop = st.reward.mvpCard || null; // the drop scene plays before the result screen
  }
  function tutorialSeen() { patchStore((s) => { s.tutorialDone = true; }); }
  function presentResult() {
    if (g.winner === 0) SFX.win(); else SFX.lose();
    if (st.mvpDrop) M.modals.showMvpDrop(st.mvpDrop);
    if (opts.towerRun && st.auto && g.winner === 0 && towerRunInfo().state === 'active') { // AUTO keeps climbing the weekly run
      const next = () => setTimeout(() => { if (st.gone) return; if (M.asking) return next(); leave(() => nav.nextFloor(true)); }, 2400); // the leave window is open: wait for the answer
      if (st.mvpDrop) st.afterMvp = next; else next(); // wait for Collect when a card dropped
    }
  }
  const hints = !coachT && !opts.trial && !resume && !st.auto && !hintsSeen() && !(loadEcon().stats || {}).games ? mountFirstHints(g, E) : null; M.hints = hints; if (hints) setTimeout(() => hints.sync([]), 200);
  if (coachT) M.coach = mountCoach(M, coachT, { onSkip: () => { tutorialSeen(); leave(nav.hub); } });
  if (opts.trial) opts.trial(M); // ?demo=flambe: the engine trial gets the match to set up (ui/flambeDemo.js)
  M.turns.startTimer();
  render(); save();
  const hero = (k) => ({ id: k, name: esc(HEROES[k].name), boss: !!HEROES[k].boss });
  const go = () => { if (st.gone) return; if (!st.mull) M.turns.goOn(); };
  if (st.intro) { S.playIntro({ me: hero(mine), foe: hero(opp), first: g.active, loading }).then(() => { st.intro = false; st.dealt = 0; if (!st.gone) render(); }); go(); }
  else { st.intro = true; S.waitLoading(loading).then(() => { st.intro = false; if (!st.gone) render(); go(); }); } // AUTO, or a match that is continued: no opening, but no half-loaded board either
  return true;
}

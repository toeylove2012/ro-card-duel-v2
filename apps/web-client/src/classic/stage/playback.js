// Replays the engine events of an action as a paced animation queue. The engine is already done; refresh() re-renders in step.
import { HEAVY, PLATE } from './impact.js';
import * as H from '../helpers.js';
import { RO_LOCATION_LORE } from '../lore.js';
import { isTH } from '../i18n.js';
import { U, LOCS } from './common.js';
import { DOMAINS } from './domain.js';
import { meleeOf } from '../melee.js';
import { lastBlow } from '../finishers.js';
import { lookOf } from './numbers.js';
import { FILM_OF, filmHero, filmFits } from './film.js';

// X: the stage context (see classic/stage.js); X.V holds the view state every part shares (scale, speed, compact mode, last render...)
export function mountPlayback(X) {
  const { E, cards, heroes, asset, sfx, $, HIDDEN_SECRET, S, VFX, animBurn, animDefeat, animDrawFoe, animDrawMine, animFatigue, animShuffle, banner,
    cardArtImg, cardInner, cardTextOf, centerOf, clearCorpses, corpses, elOfRef, flashRef, floatText, heroPt, killCorpse, lunge, lungeBack, takeAim, snapShot, standOff, impactFrame, recoil, cutIn,
    minionInner, pace, pendingSummons, portraitOf, ptOfRef, pushHistory, refKey, refLabel, reflow, releaseHold, renderEnv, renderHistory, sameRef,
    canFilm, playFilm, showReveal, shown, sleep, stage, stagePt, tgtOf, triggerShake, V } = X;

  const ICON = { fire: '\u{1F525}', water: '\u2744', wind: '\u26A1', holy: '\u2728', shadow: '\u263E' }; // same marks as H.ELEM_META
  const STYLE_COL = { fire: '#ff7a2a', ice: '#7fd8ff', lightning: '#a9b8ff', holy: '#ffe06a', heal: '#7dff9a', poison: '#a4f04a', shadow: '#b45cff', arrow: '#c8f08a', bullet: '#ffa94a', physical: '#ffcf7a', arcane: '#c08cff' };
  // Replays engine events as a paced animation queue. `refresh` re-renders the (already final) state at the
  // right moments; minions that died are kept as corpses until their own death animation.
  // cards you are about to draw are already in g.players[0].hand (the engine resolved instantly): keep them hidden in
  // every hand render until their own draw animation lands them, so nothing appears in hand before it is drawn
  async function playEvents(g, evs, snap, refresh = () => {}) {
    S.animating = true; S.queueEvents(evs);
    if (snap && evs.some((e) => e.type === 'play' && e.id === 'rz_satella')) for (const p of g.players) for (const m of p.board) if (!m.isLocation && snap[m.uid] && snap[m.uid].hp !== undefined) X.oldFace.set(m.uid, { atk: snap[m.uid].atk, hp: snap[m.uid].hp, maxHp: snap[m.uid].maxHp }); // their numbers change inside her black hole
    try { await playEvents2(g, evs, snap || {}, refresh); }
    finally { if (V.form) { V.form.drop(); V.form = null; } X.closeFinish(); S.animating = false; S.dropEvents(evs); /* only this chain's: a queued chain keeps its own hidden */ clearCorpses(); X.endDuel && X.endDuel(); X.rushEnd(true); X.oldFace.clear(); X.settleRows(); X.syncDomain && X.syncDomain(g); if (S.holdEnv) { S.holdEnv = false; renderEnv(g); } }
  }
  // a minion that entered and already died within this one action (e.g. a Mine Trap): it is not on the final board, so show
  // a body for it at the end of its row; its 'die' event then dissolves it like any other
  function phantomMinion(e) {
    const d = cards[e.id]; if (!d || d.type !== 'minion' || corpses.has(e.uid)) return null;
    const row = $('#board-' + e.side), last = row.lastElementChild, rr = row.getBoundingClientRect(), k = V.COMPACT_ON ? 1.25 : 1;
    const at = last ? centerOf(last) : stagePt(rr.left + rr.width / 2, rr.top + rr.height / 2), x = last ? at.x + 128 * k : at.x;
    const c = document.createElement('div'); c.className = 'minion corpse' + (d.taunt ? ' taunt' : ''); c.dataset.kind = 'minion'; c.dataset.uid = e.uid; c.dataset.owner = e.side;
    c.innerHTML = minionInner(null, { ...d, uid: e.uid, id: e.id, side: e.side, maxHp: d.hp, dr: d.deathrattle || null, sick: true });
    c.style.cssText = `position:absolute;left:${x - 58}px;top:${at.y - 73}px;width:116px;height:146px;margin:0;flex:none;transform:none;translate:none;rotate:none;scale:${k};transition:none;animation:none`;
    $('#corpseLayer').appendChild(c); corpses.set(e.uid, c); return c;
  }
  async function playEvents2(g, evs, snap, draw) {
    // whatever a render does to the rows, minions glide to their slots; Armor and Divine Shields that were not there before are heard
    let guarded = !snap.armor, sigId = null; const sigKey = () => sigId, act = (d, attack, aim) => { V.strikeKind = null; sigId = d && !attack ? d.id || null : null; if (sfx.theme) sfx.theme(d, attack, aim); if (d && /^(tok_)?sl_/.test(d.id || '')) X.needShadow(); }; // sigId: whose painted skill picture belongs to what happens now
    const refresh = () => {
      reflow(draw); if (guarded) return; guarded = true;
      if (g.players.some((p, i) => (p.armor || 0) > snap.armor[i]) && sfx.armorGain) sfx.armorGain();
      if (g.players.some((p) => p.board.some((m) => m.shield && snap[m.uid] && !snap[m.uid].sh)) && sfx.shieldUp) sfx.shieldUp();
    };
    let castStyle = null, castSide = 0, castCard = null, cur = null, acted = false; const drawQ = []; V.snap0 = snap;
    let lsFrom = null, lsOn = false; // Lifesteal: where the last hit landed, and whether its source has Lifesteal
    const STOP_ACT = ['play', 'attack', 'power', 'turn', 'titan', 'shrine', 'weaponfx', 'cast'];
    // the events one action produced: up to the next play / attack / power / turn
    const groupEnd = (i) => { let k = i + 1; while (k < evs.length && !STOP_ACT.includes(evs[k].type)) k++; return k; };
    // how a spell's damage is shown: 'single' (projectile per hit), 'aoe' (one sweep over the hit sides, hits land together),
    // 'barrage' (random multi-hit like Final Loop: brisk ~140ms missiles)
    let hitMode = 'single', hitLast = -1, aoeSides = null, hitSrc = null, strike = null, windup = null, shots = 0;
    // ONE classifier for every action that deals damage (spell, minion Battlecry / Arrival, Deathrattle, Secret, Hero Power):
    // style + origin point + how its hits are shown. `stops` = event types that end this action's damage group.
    const styleOf = (d, fb = 'arcane') => { try { return (d && H.vfxStyleOf(d)) || fb; } catch { return fb; } };
    function classifyHits(i, style, src, stops = STOP_ACT, card = null) { // card: whose art says how it strikes (a weapon, a breath, a storm...)
      const ends = typeof stops === 'function' ? stops : (x) => stops.includes(x.type);
      let k = i + 1; while (k < evs.length && !ends(evs[k])) k++;
      const dmgs = []; hitLast = -1;
      const own = evs[i].type === 'deathrattle' ? evs[i].uid : undefined; // a Deathrattle's hits are not the spell's hits
      for (let j = i + 1; j < k; j++) if (evs[j].type === 'dmg' && evs[j].dr === own) { dmgs.push(evs[j]); hitLast = j; }
      if (!dmgs.length) { hitMode = 'single'; aoeSides = null; return false; }
      const uniq = new Set(dmgs.map((x) => refKey(x.ref)));
      hitMode = card && card.id === 'sl_mutilate' ? 'barrage' : dmgs.length >= 2 && uniq.size === dmgs.length ? 'aoe' : dmgs.length >= 3 ? 'barrage' : 'single';
      aoeSides = hitMode === 'aoe' ? [...new Set(dmgs.map((x) => x.ref.side))] : null;
      castStyle = style; hitSrc = src; shots = 0; strike = H.strikeOf(card); V.strikeKind = strike && strike[1]; return true;
    }
    // origin of a minion's Battlecry / Arrival: the minion itself once it is on the board (found via this action's summon event)
    const minionSrc = (i, side) => () => {
      const k = groupEnd(i); for (let j = i + 1; j < k; j++) if (evs[j].type === 'summon') { const el = $(`.minion[data-uid="${evs[j].uid}"]`); if (el) return centerOf(el); }
      return heroPt(side);
    };
    const mote = (p, pal) => (VFX.mote ? VFX.mote(p, pal) : VFX.summonPop(p, '#ffe08a')); // a resource lights up in its pill
    const gpu = () => VFX.stats().gpu, sizeOf = (n) => Math.min(1.5, 0.72 + n * 0.08); // sounds come with the GPU effects; size of an impact from its damage
    const clang = (p, pal) => { VFX.parryHit && VFX.parryHit(p, pal); if (sfx.cue) sfx.cue('cut_parry', { gap: 0.1 }, ['armor_hit']); impactFrame(p, 85); VFX.hitstop && VFX.hitstop(110, 0.06); };
    function guardFx(gd, el, p, from) { // Dodge: a step aside and back, the blow cuts the air; Parry: steel on steel
      const ref = { kind: 'minion', uid: gd.uid, side: gd.side }, away = from && from.x > p.x ? -1 : 1, at = { x: p.x, y: p.y - 84 };
      if (gd.type === 'parry') { const s = away; if (el) el.animate([{ transform: `rotate(${s * 13}deg) scale(1.02)`, easing: 'cubic-bezier(.1,.9,.3,1)' }, { transform: `translate(${-s * 9}px,${gd.side ? 9 : -9}px) rotate(${-s * 15}deg) scale(1.14)`, offset: 0.3 }, { transform: `translate(${-s * 6}px,${gd.side ? 6 : -6}px) rotate(${-s * 10}deg) scale(1.1)`, offset: 0.6, easing: 'cubic-bezier(.4,0,.3,1)' }, { transform: 'none' }], { duration: 520 / V.SPEED }); clang(p, 'gold'); VFX.camera && VFX.camera(p, 1.4); floatText(ref, U('PARRY!', 'ปัดสวน!'), 'info tag', at); return; }
      if (sfx.cue) sfx.cue('swish', { rate: 1.15, gap: 0.1 }); floatText(ref, U('DODGE!', 'หลบ!'), 'info tag', at);
      if (el) el.animate([{ transform: 'none', opacity: 1 }, { transform: `translateX(${away * 74}px) rotate(${away * 9}deg) scale(.96)`, opacity: 0.55, offset: 0.28, easing: 'ease-out' }, { transform: `translateX(${away * 74}px) rotate(${away * 9}deg) scale(.96)`, opacity: 0.8, offset: 0.62 }, { transform: 'none', opacity: 1 }], { duration: 560 / V.SPEED, easing: 'cubic-bezier(.1,.9,.3,1)' });
    }
    const artOfId = (id) => (cards[id] ? cardArtImg(cards[id]) : portraitOf(g.players[0].heroId));
    let extraPt = null; // a unit a sweep must also pass through although it takes no damage of its own
    let fallen = new Set(); // they fell in a Death Duel (stage/duel.js): no second death
    const dieOf = (uid) => { if (!fallen.has(uid)) return killCorpse(uid, snap[uid]); const c = corpses.get(uid); if (c) { c.remove(); corpses.delete(uid); } return Promise.resolve(); };
    let going = null; // it is on its way home: nobody falls apart before it has arrived
    let answer = null; // someone shot a minion and stays far away: who will answer it, once, before its damage shows
    async function hitBack(amt) { // a shooter shoots back; everyone else runs over, strikes and goes home, so that the damage has a reason
      const { id, uid, side, ref, near } = answer, el = elOfRef({ kind: 'minion', side, uid }), foe = ref.kind === 'hero' ? $(`#hero-${ref.side} .hero-frame`) : elOfRef(ref), at = ptOfRef(ref) || answer.at; answer = null; if (!el || !foe) { if (near) going = lungeBack(near.el, near.lg); return; } const home = centerOf(el), shot = H.aimOf(id), k = Math.max(0.8, sizeOf(amt)), sty = cards[id] ? H.vfxStyleOf(cards[id]) : 'physical'; (S.fxStats || (S.fxStats = { aoe: 0, proj: 0 })).back = (S.fxStats.back || 0) + 1;
      if (near) { // it was struck by someone standing before it: it staggers and shoots at arm's length, and that one is flung home. Thrown steel is thrown after it instead
        S.fxStats.near = (S.fxStats.near || 0) + 1; const kind = shot[0] === 'arrow' ? 'bow' : shot[0] === 'bullet' ? 'gun' : /Kunai|shuriken|Knife/.test(shot[1] || '') ? 'throw' : 'magic', c = centerOf(near.el), lx = near.lg.dx, ly = near.lg.dy; standOff(near.el, near.lg); const there = { x: c.x - lx + near.lg.dx, y: c.y - ly + near.lg.dy }; await snapShot(el, there);
        if (kind === 'throw') { going = lungeBack(near.el, near.lg); await VFX.castProjectile(home, near.at, shot[0], k, shot); return; }
        await (gpu() && VFX.pointBlank ? VFX.pointBlank(kind, home, there, k, shot[2] || shot[0]) : VFX.castProjectile(home, there, shot[0], k)); going = lungeBack(near.el, near.lg, true); await pace(150); return;
      }
      if (shot) { takeAim(el, at); await pace(200); await VFX.castProjectile(home, at, shot[0], k, shot[1] ? shot : null); if (!gpu()) VFX.hitSpark(at, shot[0]); return; }
      const way = meleeOf(id), lg = await lunge(el, foe, Math.min(3, amt), false, way), cut = !way || way === 'cut';
      if (cut || !gpu()) VFX.addSlash(at.x, at.y, sty, null, false, k); else if (!(VFX.melee && VFX.melee(way, at, home, k, sty))) VFX.blunt(at, k, sty); if (!gpu()) sfx.hit();
      await pace(50); going = lungeBack(el, lg);
    }
    let form = null, late = false; // the spell that has taken shape (stage/cast.js); its number waits a moment for the blow
    let swing = null; // { ref, at }: the attacker and its own slot. The blows of one attack (both fighters, Cleave) land in the same instant
    let arrival = null; // { d, uid, side, first }: a minion whose film waits for it to land
    let outer = null; // the action a Deathrattle interrupted (its remaining hits keep their own origin)
    const fatal = lastBlow(evs), fatalAt = fatal ? evs.indexOf(fatal) : -1; let how = null; // the hit that ends the match, and what struck it
    for (let i = 0; i < evs.length; i++) {
      const e = evs[i]; V.doing = [e.type, e.id && cards[e.id] ? cards[e.id].name : '']; // read by the FPS meter
      if (outer && e.dr !== outer.uid) { ({ castStyle, hitSrc, hitMode, hitLast, aoeSides, strike } = outer); outer = null; }
      if (!['dmg', 'poison', 'block', 'thorns', 'dodge', 'parry'].includes(e.type)) swing = null;
      if (arrival && e === arrival.first) { // a Legendary minion's Arrival: it has landed, now its film; then everyone is hit at once
        const { d, uid, side } = arrival, hits = evs.slice(i, hitLast + 1).filter((x) => x.type === 'dmg' && x.dr === undefined).map((x) => x.ref); arrival = null;
        const show = playFilm({ film: FILM_OF[d.id], match: g, lethal: hits.some((r) => r.kind === 'hero' && g.players[r.side].hp <= 0), card: d, from: { kind: 'minion', side, uid }, targets: hits.map((ref) => ({ ref })), title: d.name, sub: '' });
        if (show) { const spread = hits.length > new Set(hits.map(refKey)).size; if (!spread) { hitMode = 'aoe'; aoeSides = null; } castStyle = styleOf(d); await show.impact; if (show.burst) VFX.ultBurst(show.burst, spread ? [] : hits.map(ptOfRef)); }
      }
      if (form && STOP_ACT.includes(e.type)) { form.drop(); form = null; }
      if (going && (e.type === 'die' || STOP_ACT.includes(e.type))) { await going; going = null; }
      if (answer) { if (STOP_ACT.includes(e.type) || e.type === 'thorns' || e.type === 'die') { if (answer.near) going = lungeBack(answer.near.el, answer.near.lg); answer = null; } else if (e.dr === undefined && ((e.type === 'dmg' && sameRef(e.ref, answer.ref)) || ((e.type === 'pop' || e.type === 'block') && e.uid === answer.ref.uid))) await hitBack(e.amt || e.by || 2); }
      if (e.type === 'play') {
        // an enemy Secret arrives with no id (hidden in the event stream too): show it as '?' until it triggers
        const hidden = !!e.hidden || !!(cards[e.id] && cards[e.id].isSecret && e.side === 1);
        const d = hidden ? HIDDEN_SECRET : cards[e.id] && !cards[e.id].id ? { ...cards[e.id], id: e.id } : cards[e.id]; castSide = e.side; castCard = d; acted = true; hitMode = 'single'; aoeSides = null;
        lsOn = !!(d && !hidden && d.lifesteal); lsFrom = null;
        const isSpell = d && d.type === 'spell'; act(hidden ? null : d); // (signature cards carry no id of their own: added above)
        castStyle = isSpell && !d.isSecret ? H.vfxStyleOf(d) : null;
        if (e.side === 1 && d) { await telegraph(); await showReveal(d); await pace(600); } // what the AI just played (a hidden trap stays '?')
        const off = evs.slice(i + 1, groupEnd(i)).some((x) => x.type === 'deflect'); // aimed at a minion that throws it back: no film, no effect of its own
        const filmed = !hidden && !off && !!d && canFilm({ id: e.id }) && (d.type === 'spell' || filmFits(e.id, evs.slice(i + 1, groupEnd(i)).filter((x) => x.type === 'dmg' && x.dr === undefined).map((x) => x.amt))); // the last techniques of Gojo and Sukuna: the film is the cut-in, the wind-up and the blow
        if (d && !hidden && !filmed && H.rarityOf(d) === 'legend' && ['minion', 'spell'].includes(d.type)) await cutIn({ img: cardArtImg(d), id: e.id, name: d.name, color: (d.type === 'minion' ? { gold: '#ffd35a', blood: '#ff7fa8' }[V.entryFor(d.id).pal] || STYLE_COL[V.entryFor(d.id).pal] : STYLE_COL[styleOf(d)]) || '#ffd35a', legend: true, foe: e.side === 1, sub: e.side === 1 ? U('ENEMY LEGENDARY', 'การ์ดตำนานศัตรู') : U('LEGENDARY', 'การ์ดตำนาน') });
        refresh(); (d && d.isSecret && sfx.secretArm ? sfx.secretArm : d && d.type === 'weapon' && sfx.equip ? sfx.equip : sfx.play)(); if (d && !hidden && d.type === 'minion') sfx.voice && sfx.voice(d.id, 'play');
        if (d && d.type === 'location') await playLocationCutscene(e.id);
        const tgt = !hidden && e.target ? tgtOf(g, e.target, snap) : null;
        cur = pushHistory({ owner: e.side, kind: !d ? 'spell' : d.isSecret ? 'secret' : d.type, img: hidden ? portraitOf(g.players[1].heroId) : artOfId(e.id), card: d || null, tgt,
          title: hidden ? U('Set a Secret (?)', 'วางกับดักลับ (?)') : d ? d.name : '?',
          detail: hidden ? U('Set a hidden Secret Trap', 'วางกับดักลับที่ซ่อนอยู่') : d && d.type === 'minion' ? U('Played a minion', 'ลงมินเนี่ยน') : d && d.type === 'weapon' ? U('Equipped a weapon', 'สวมอาวุธ') : d && d.isSecret ? U('Armed a Secret Trap', 'วางกับดักลับ') : U('Cast a spell', 'ร่ายเวท') });
        if (isSpell) { // wind-up at the caster for EVERY spell (secrets included), then the effect resolves
          const style = castStyle || (d.isSecret ? 'shadow' : 'arcane');
          if (filmed) {
            const has = classifyHits(i, castStyle || style, () => heroPt(e.side), STOP_ACT, d), foe = 1 - e.side, hits = has ? evs.slice(i + 1, hitLast + 1).filter((x) => x.type === 'dmg').map((x) => x.ref) : [], lane = stage.getBoundingClientRect();
            const show = playFilm({ film: FILM_OF[e.id], match: g, lethal: hits.some((r) => r.kind === 'hero' && g.players[r.side].hp <= 0), card: { ...d, id: e.id }, hero: portraitOf(filmHero(FILM_OF[e.id])), from: { kind: 'hero', side: e.side }, targets: hits.map((ref) => ({ ref })), at: { x: lane.left + lane.width / 2, y: lane.top + lane.height * (foe ? 0.36 : 0.56) }, title: d.name, sub: cardTextOf(d).replace(/<[^>]+>/g, '') });
            if (show) { const spread = hits.length > new Set(hits.map(refKey)).size; if (!spread) { aoeSides = null; if (has) hitMode = 'aoe'; } await show.impact; if (show.burst && e.id !== 'th_sonic_b') { VFX.ultBurst(show.burst, spread ? [] : hits.map(ptOfRef)); } X.syncDomain(g); continue; } /* bolts at random (Tetra Vortex): the film opens, then each one falls */ // the film was the wave: everyone is hit at once
          }
          const mine = evs.slice(i + 1, groupEnd(i)), hits = mine.some((x) => x.type === 'dmg' && x.dr === undefined), formed = !DOMAINS[d.id] && (hits || !!e.target || X.castTimed(d.id)); form = null; // a spell that only draws or gives has nothing to throw
          V.casts = V.casts && V.casts.turn === g.turn && V.casts.side === e.side ? { ...V.casts, n: V.casts.n + 1 } : { turn: g.turn, side: e.side, n: 1 }; const brisk = V.casts.n >= 3 ? 0.6 : 1; // from the third spell of a turn on everybody knows how it goes
          if (formed) { // the thing itself is there first (stage/cast.js): you made it while aiming, or it takes shape now
            form = e.side === 0 ? X.castClaim(d.id) : null; if (!form) { if (e.side === 0) X.castBurn(d.id, S.dropAt && performance.now() - S.dropAt.t < 900 ? S.dropAt : { x: 800, y: 560 }, heroPt(0)); form = X.castHold(d.id, heroPt(e.side), brisk); } V.form = form;
            if (form) await pace(Math.max(60, (X.castNeed(d.id, VFX.formNeed(d.id, d.cost, hits)) * brisk - form.age() * V.SPEED) * 1000));
          }
          if (!form) VFX.castWindup(heroPt(e.side), style);
          if (!form && ((d.cost || 0) >= 6 || H.rarityOf(d) === 'legend')) VFX.stageDim(0.22, 0.7); // big spells: Hearthstone-style board dim
          if (!form) await pace(420); if (d.vfx) X.needTechniques();
          if (DOMAINS[d.id]) { await X.openDomain(d.id, heroPt(e.side)); if (d.id === 'jjk_unlimited_void') { impactFrame({ x: 800, y: 420 }, 120); VFX.camera && VFX.camera({ x: 800, y: 420 }, 2.4); triggerShake(16); await pace(420); } }
          const k = groupEnd(i), grp = evs.slice(i + 1, k);
          const hasDmg = classifyHits(i, castStyle || style, () => heroPt(e.side), STOP_ACT, d);
          if (hasDmg && strike && strike[1] === 'worldSlash') { hitMode = 'aoe'; aoeSides = [1 - e.side]; extraPt = e.target ? ptOfRef(e.target) || snap[e.target.uid] || null : null; } // one line through the minion it destroys and the Hero
          if (off) { const tp = e.target && ptOfRef(e.target); if (tp && form) await form.toss(tp, 0.9); else if (tp) await VFX.castProjectile(heroPt(e.side), tp, castStyle || style, 0.9, H.strikeOf(d)); }
          else if (!hasDmg) {
            // a spell with no damage still lands visibly, in its own colour: Freeze / Silence / Poison show their own
            // burst on their status events; heals glow green; everything else (buffs, draws, summons) is a gold aura
            const tp = (e.target && ptOfRef(e.target)) || heroPt(e.side); if (form) await form.toss(tp, 0.9);
            if (!grp.some((x) => x.type === 'freeze' || x.type === 'silence' || x.type === 'poison')) {
              VFX.signature(sigKey(), [tp]); VFX.buffAura(tp, grp.some((x) => x.type === 'heal') || style === 'heal'); await pace(260);
            }
          }
        } else {
          // minion Battlecry / Arrival or weapon: its damage comes from the minion (or hero) in the card's style
          castStyle = null; hitSrc = null;
          const arr = d && !hidden && classifyHits(i, styleOf(d, d.type === 'weapon' ? 'physical' : 'arcane'), d.type === 'minion' ? minionSrc(i, e.side) : () => heroPt(e.side), STOP_ACT, d);
          if (filmed && arr && d.type === 'minion') { const grp = evs.slice(i + 1, groupEnd(i)); arrival = { d: { ...d, id: e.id }, side: e.side, uid: (grp.find((x) => x.type === 'summon') || {}).uid, first: grp.find((x) => x.type === 'dmg' && x.dr === undefined) }; }
          windup = arr && !arrival && d.type === 'minion' ? (evs.slice(i + 1, groupEnd(i)).find((x) => x.type === 'summon') || {}).uid : null;
          if (!(evs[i + 1] && evs[i + 1].type === 'summon')) await pace(d && d.type === 'minion' ? 450 : 480); // a minion's own landing ('summon') is its pause
        }
      } else if (e.type === 'power') {
        const pw = E.heroPower(g, e.side); act(pw); sigId = 'power:' + g.players[e.side].heroId; castSide = e.side; castCard = null; castStyle = null; hitSrc = null; acted = true; lsOn = false; lsFrom = null;
        if (e.side === 1 && pw) { await showReveal(Object.assign({}, pw, { type: 'power' })); await pace(700); }
        sfx.play();
        const pp = centerOf($('#power-' + e.side));
        if (pp) VFX.buffAura(pp, false);
        if (pp && e.target) { // aimed Hero Power: a styled bolt from the button to its target
          const tp = ptOfRef(e.target); let st = 'arcane'; try { st = H.vfxStyleOf(pw) || 'arcane'; } catch {}
          if (tp) { await VFX.castProjectile(pp, tp, st, 1, H.strikeOf({ id: sigId }) || H.strikeOf(pw)); if (!(evs[i + 1] && evs[i + 1].type === 'deflect')) VFX.signature(sigId, [tp]); }
        } else if (pp) classifyHits(i, styleOf(pw), () => pp); // untargeted damaging power (e.g. hits all): shown like a spell
        cur = pushHistory({ owner: e.side, kind: 'power', img: cardArtImg(pw), card: Object.assign({}, pw, { type: 'power' }), tgt: tgtOf(g, e.target, snap), title: pw.name, detail: e.target ? `&rarr; <b>${refLabel(g, e.target, snap)}</b>` : U('Hero Power', 'สกิลฮีโร่') });
        await pace(420);
      } else if (e.type === 'titan') {
        const d = cards[e.id], s = d.titan[e.k], from = { side: e.side, kind: 'minion', uid: e.uid }, src = () => ptOfRef(from) || heroPt(e.side); act(d); castSide = e.side; castCard = null; castStyle = null; hitSrc = null; acted = true; lsOn = false; lsFrom = null;
        cur = pushHistory({ owner: e.side, kind: 'power', img: cardArtImg(d), card: d, title: s.name, detail: (isTH() ? s.textTH : s.text).replace(/<[^>]+>/g, '') });
        const has = classifyHits(i, 'shadow', src), hits = has ? evs.slice(i + 1, hitLast + 1).filter((x) => x.type === 'dmg') : [];
        const film = s.film && has ? playFilm({ film: s.film, card: d, from, targets: hits.map((x) => ({ ref: x.ref, img: x.ref.kind === 'hero' ? portraitOf(g.players[x.ref.side].heroId) : artOfId((snap[x.ref.uid] || {}).id) })).sort((a, b) => (a.ref.kind === 'hero') - (b.ref.kind === 'hero')), title: s.name, sub: isTH() ? s.textTH.replace(/<[^>]+>/g, '') : s.text.replace(/<[^>]+>/g, '') }) : null;
        if (film) { castStyle = 'fire'; if (hitMode === 'aoe') aoeSides = null; else hitMode = 'aoe'; await film.impact; } // the film was the wave: everyone is hit at once
        else {
          await cutIn({ img: cardArtImg(d), id: e.id, name: s.name, sub: d.name, color: '#ff3048', foe: e.side === 1 }); refresh();
          const p = src(); if (p && s.self) { VFX.speedLines && VFX.speedLines(p); VFX.buffAura(p, false); sfx.buff && sfx.buff(); await pace(420); }
          else if (p && hits[0]) { const tp = ptOfRef(hits[0].ref); VFX.stageDim(0.3, 0.6); if (tp) { impactFrame(tp, 90); VFX.addSlash(tp.x, tp.y, 'shadow', null, true, 1.5); } await pace(160); }
        }
      } else if (e.type === 'attack') {
        acted = true;
        const aEl = e.from.kind === 'hero' ? $(`#hero-${e.from.side} .hero-frame`) : $(`.minion[data-uid="${e.from.uid}"]`);
        const tEl = elOfRef(e.to);
        const aName = refLabel(g, e.from, snap), aId = e.from.kind === 'minion' ? ((E.findMinion(g, e.from.uid) || {}).m || {}).id || (snap[e.from.uid] || {}).id : null;
        cur = pushHistory({ owner: e.from.side, kind: e.from.kind === 'hero' ? 'weapon' : 'attack', img: aId ? artOfId(aId) : portraitOf(g.players[e.from.side].heroId), card: aId && cards[aId] ? cards[aId] : null, tgt: tgtOf(g, e.to, snap), title: aName, detail: `${U('Attacked', 'โจมตี')} <b>${refLabel(g, e.to, snap)}</b>` });
        { const am = e.from.kind === 'minion' ? (E.findMinion(g, e.from.uid) || {}).m : null, wp = e.from.kind === 'hero' ? g.players[e.from.side].weapon : null;
          lsOn = !!((am && am.lifesteal) || (wp && (wp.lifesteal || (cards[wp.id] && cards[wp.id].lifesteal)))); lsFrom = null; }
        const blow = evs.slice(i + 1, groupEnd(i)).find((x) => x.type === 'dmg' && x.dr === undefined && sameRef(x.ref, e.to)), pow = blow ? blow.amt : 2, guard = evs.slice(i + 1, groupEnd(i)).find((x) => (x.type === 'dodge' || x.type === 'parry') && x.uid === e.to.uid); // how heavy the blow is; whether it is dodged or parried
        const wId = aId || (snap.weapons && snap.weapons[e.from.side]) || null, aim = aEl && tEl ? H.aimOf(wId) : null; // a gun, a bow or a spell: it is shot, not carried over
        act((wId && cards[wId]) || null, true, aim && aim[0]); sfx.voice && sfx.voice(aId || g.players[e.from.side].heroId, 'attack');
        if (aim) {
          if (blow && blow === fatal) X.openFinish(fatal.ref.side);
          const at = centerOf(aEl), to = centerOf(tEl); const thrownBack = !!(guard && guard.type === 'parry'); await takeAim(aEl, to); if (thrownBack && VFX.loosen) VFX.loosen(true); try { await VFX.castProjectile(at, to, aim[0], Math.max(0.82, sizeOf(pow)), aim[1] ? aim : null); } finally { if (VFX.loosen) VFX.loosen(false); }
          if (guard) guardFx(guard, tEl, to, at); else if (!gpu()) VFX.hitSpark(to, aim[0]); if (pow >= 6) { impactFrame(to, 85, false); VFX.camera && VFX.camera(to, 0.8); }
          castStyle = null; hitSrc = null; swing = { ref: e.from, at, edge: false, style: aim[0] === 'arcane' ? 'physical' : aim[0], el: aim[0], shot: aim, back: thrownBack ? to : null }; if (e.to.kind === 'minion' && !(guard && guard.type === 'parry')) answer = { uid: e.to.uid, side: e.to.side, id: (snap[e.to.uid] || {}).id || ((E.findMinion(g, e.to.uid) || {}).m || {}).id, ref: e.from, at }; continue;
        }
        if (blow && blow === fatal) X.openFinish(fatal.ref.side);
        if (aId === 'jjk_miwa' && blow && blow.hp <= 0 && !guard && e.to.kind === 'minion' && evs.slice(i + 1, groupEnd(i)).some((x) => x.type === 'die' && x.uid === e.to.uid)) { // her blow kills: it is fought in the air
          const at = centerOf(aEl), sky = await X.skyCut(e.from, e.to); if (sky) { S.fxStats = { ...(S.fxStats || { aoe: 0, proj: 0 }), sky: ((S.fxStats || {}).sky || 0) + 1 }; going = sky.home; castStyle = null; hitSrc = null; swing = { ref: e.from, at, edge: true, style: 'physical', way: 'cut' }; continue; }
        }
        const way = meleeOf(wId), home = aEl ? centerOf(aEl) : null, lg = await lunge(aEl, tEl, pow, !!(blow && e.to.kind === 'hero' && blow.hp !== undefined && blow.hp <= 0), way);
        const tp = tEl ? centerOf(tEl) : null;
        const aSt = aId && cards[aId] ? H.vfxStyleOf(cards[aId]) : 'physical';
        const edge = way ? way === 'cut' : !!(sfx.blade && sfx.blade()); // only a blade leaves cut lines; everything else leaves the mark of what it is (melee in fx/moves.js)
        if (tp && guard) guardFx(guard, tEl, tp, home);
        else if (tp) { if (gpu() && VFX.slBlow && VFX.slBlow(wId, tp, home, sizeOf(pow))) { /* a picture of its own (fx/sl.js) */ } else if (edge || !gpu()) VFX.addSlash(tp.x, tp.y, aSt, null, false, sizeOf(pow)); else if (!(way && VFX.melee && VFX.melee(way, tp, home, sizeOf(pow), aSt))) VFX.blunt(tp, sizeOf(pow), aSt); if (pow >= 6) { impactFrame(tp, 85, edge); VFX.camera && VFX.camera(tp, 0.8); } }
        if (!gpu()) sfx.hit();
        if (lg) await pace(pow >= 6 ? 105 : 65); // hit-stop: hold the frame of impact so the blow has weight
        const mine = e.to.kind === 'minion' && !(guard && guard.type === 'parry') ? evs.slice(i + 1, groupEnd(i)).find((x) => x.type === 'thorns' || (x.dr === undefined && ((x.type === 'dmg' && sameRef(x.ref, e.from)) || (['pop', 'block'].includes(x.type) && x.uid === e.from.uid)))) : null, foeId = mine && mine.type !== 'thorns' && lg ? (snap[e.to.uid] || {}).id || ((E.findMinion(g, e.to.uid) || {}).m || {}).id : null;
        if (foeId && H.aimOf(foeId)) answer = { uid: e.to.uid, side: e.to.side, id: foeId, ref: e.from, at: home, near: { el: aEl, lg, at: home } }; // a shooter: it answers before the attacker goes home
        else lungeBack(aEl, lg, !!(guard && guard.type === 'parry'));
        castStyle = null; hitSrc = null; swing = { ref: e.from, at: home, edge, style: aSt === 'arcane' ? 'physical' : aSt, way };
      } else if (e.type === 'dmg') {
        // the attacker is still over its target: its own damage shows at its slot
        const tp = swing && swing.at && sameRef(e.ref, swing.ref) ? swing.at : ptOfRef(e.ref), spellHit = !!(castStyle && hitSrc && i <= hitLast), from = spellHit ? hitSrc() : null;
        if (spellHit && fatal && (e === fatal || (hitMode === 'aoe' && aoeSides && fatalAt > i && fatalAt <= hitLast))) X.openFinish(fatal.ref.side);
        if (e === fatal) how = spellHit ? { strike, style: castStyle, from } : swing ? { way: swing.way, strike: swing.shot, style: swing.el || swing.style, from: swing.at } : {};
        if (spellHit) { const fs = S.fxStats || (S.fxStats = { aoe: 0, proj: 0 }); if (hitMode === 'aoe') { if (aoeSides) fs.aoe++; } else fs.proj++; } // counted for QA
        if (spellHit && windup != null) { // the minion gathers itself, then lets go: it is the one doing this
          const el = $(`.minion[data-uid="${windup}"]`); windup = null;
          if (el && from) { const t = tp || from, l = Math.hypot(t.x - from.x, t.y - from.y) || 1, ux = ((t.x - from.x) / l) * 20, uy = ((t.y - from.y) / l) * 20; el.animate([{ transform: 'none', filter: 'none' }, { transform: `translate(${-ux * 0.6}px,${-uy * 0.6}px) scale(.93)`, filter: 'brightness(1.25)', offset: 0.42, easing: 'cubic-bezier(.5,0,.9,.4)' }, { transform: `translate(${ux}px,${uy}px) scale(1.13)`, filter: 'brightness(1.6)', offset: 0.58 }, { transform: 'none', filter: 'none' }], { duration: 620 / V.SPEED, easing: 'ease-out' }); if (gpu()) await VFX.arrivalCharge(from, castStyle); }
        }
        const rushed = !!(spellHit && tp && strike && strike[1] === 'slMutilate' && X.canRush()); if (rushed) { if (form) { form.drop(); form = null; } S.fxStats.rush = (S.fxStats.rush || 0) + 1; await X.rushHit(castSide, tp); }
        if (spellHit && tp && strike && strike[1] === 'roSonicRush' && gpu()) { // the eight cuts fall on the table, also after its film; the number waits for the last one
          if (form && !form.gone) await form.launch(tp, 1); form = null; if (hitMode === 'aoe') await pace(430); /* the last pieces of the film fall out of the way */ X.rattle(e.ref); await VFX.castProjectile(from, tp, castStyle, Math.max(0.9, sizeOf(e.amt)), strike); hitMode = 'aoe'; aoeSides = null; S.fxStats.sonic = (S.fxStats.sonic || 0) + 1;
        }
        if (spellHit && form && !form.own && !form.gone && (hitMode !== 'aoe' || aoeSides)) { const row = hitMode === 'aoe' ? $('#board-' + e.ref.side) : null; await form.launch((row && centerOf(row)) || tp || from); } // it draws back and bursts, then the strike below
        if (rushed) { /* the dash was the blow */ } else if (spellHit && hitMode === 'aoe') { if (aoeSides) { late = !!form; const sides = aoeSides; aoeSides = null; const pts = (sd) => evs.slice(i, hitLast + 1).filter((x) => x.type === 'dmg' && x.dr === e.dr && x.ref.side === sd).map((x) => ptOfRef(x.ref)).concat(extraPt || []).filter(Boolean); await Promise.all(sides.map((sd) => VFX.castAoE(sd, castStyle, e.amt >= 5 ? 1 : e.amt >= 3 ? 0.5 : 0.25, pts(sd), from, strike))); extraPt = null; if (strike && H.BIG_HIT.has(strike[1])) { const q = tp || from; impactFrame(q, 120, strike[1] === 'worldSlash'); VFX.hitstop && VFX.hitstop(75, 0.08); VFX.camera && VFX.camera({ x: 800, y: q.y }, 2.2); triggerShake(16); } } if (tp && !gpu()) VFX.hitSpark(tp, castStyle); }
        else if (spellHit && hitMode === 'barrage' && tp) { if (form && form.own && !form.gone) await form.launch(tp, 1, evs.slice(i, hitLast + 1).filter((x) => x.type === 'dmg' && x.dr === e.dr).map((x) => ptOfRef(x.ref))); if (form && form.shot) await form.shot(shots++, tp); else { const shot = VFX.castProjectile(from, tp, castStyle, 0.62, strike), first = shots++ === 0; if (gpu()) await Promise.race([shot, pace(first ? 430 : 125)]); /* the first one may gather itself (a drawn bow, a circle): its number waits for contact */ else { await pace(140); VFX.hitSpark(tp, castStyle); } } }
        else if (spellHit && tp && form && form.own && !form.gone) { await form.launch(tp, Math.max(0.9, sizeOf(e.amt))); late = true; }
        else if (spellHit && tp) { late = !!form; await VFX.castProjectile(from, tp, castStyle, Math.max(0.82, sizeOf(e.amt)), strike); if (strike && strike[1] === 'roAsura' && e.amt >= 6) { impactFrame(tp, 110); VFX.hitstop && VFX.hitstop(75, 0.08); } if (!gpu()) VFX.hitSpark(tp, castStyle); }
        if (e === fatal) X.landed();
        const weakTxt = e.weak ? `${e.adv ? `${ICON[e.adv.ae]}\u25B6${ICON[e.adv.te]} ` : ''}${U('WEAK!', 'แพ้ธาตุ!')} ${e.adv && e.adv.base === 1 ? '+1' : '\u00D71.5'}` : ''; // the reason stays readable on the hit itself
        const burst = !!(tp && !castStyle && e.amt >= 4 && VFX.critBurst);
        if (burst) { VFX.critBurst(tp, weakTxt || 'CRITICAL!', V.SPEED); sfx.crit && sfx.crit(); }
        if (e.ref.kind === 'minion') V.killStyle.set(e.ref.uid, spellHit ? castStyle : swing ? swing.style : null);
        const own = swing && sameRef(e.ref, swing.ref); // the attacker is flying home: only its target is knocked back
        if (own) flashRef(e.ref); else recoil(e.ref, spellHit ? (hitMode === 'aoe' ? null : from) : swing ? swing.at : null, e.amt);
        const cut = spellHit ? !!(strike && strike[1] === 'slash') : !!(swing && swing.edge && !own);
        if (spellHit && hitMode === 'single' && tp && e.amt >= 6) { impactFrame(tp, 85, cut); VFX.camera && VFX.camera(tp, 1); }
        if (late && e !== fatal) { VFX.hitstop && VFX.hitstop(70, 0.06); await pace(190); } // first the blow is seen, then what it did
        if (!gpu() || !(spellHit || swing)) sfx.hit(); floatText(e.ref, `${e.amt}`, (e.weak ? 'weak' : '') + (cut ? ' cut' : ''), tp, e.amt, { look: lookOf((spellHit ? castStyle : swing && swing.style) || 'physical', cut), cut, stay: form && spellHit ? (hitMode === 'single' ? 700 : 300) : 0 }); late = false;
        if (tp && e !== fatal) { if (e.ref.kind === 'hero' && e.armor0 >= PLATE && e.armor === 0) X.crackFrame(tp, 'steel'); else if (e.amt >= HEAVY) X.crackFrame(tp, 'heavy'); }
        X.wreck && X.wreck.blow(e.amt, spellHit && hitMode === 'aoe', (spellHit ? castStyle : swing && swing.style) || 'physical'); // the scenery feels it too
        if (e.weak && !burst) floatText(e.ref, weakTxt, 'why', tp); // one WEAK! label: the burst already says it
        if (tp && e.ref.kind === 'minion' && (snap[e.ref.uid] || {}).id === 'sl_iron') VFX.signature('sl_iron', [tp]);
        if (tp) lsFrom = tp; if (e.ref.kind === 'hero' && e.armor0 > 0) sfx.armorHit && sfx.armorHit();
        if (e.amt >= 5 && !(spellHit && hitMode === 'aoe')) triggerShake(Math.min(10, 2 + e.amt)); // only heavy blows shake the board (a sweep has its own shake)
        if (cur) { cur.dmg = (cur.dmg || 0) + e.amt; if (cur.tgt && sameRef(cur.tgt.ref, e.ref)) cur.tgtDmg = (cur.tgtDmg || 0) + e.amt; renderHistory(); }
        shown(e); refresh();
        if (e.hp !== undefined && corpses.has(e.ref.uid)) { const b = corpses.get(e.ref.uid).querySelector('.badge.hp'); if (b) b.outerHTML = H.badge('hp', Math.max(0, e.hp), 'damaged'); }
        if (rushed) { if (i === hitLast) await X.rushEnd(); else await pace(80); }
        if (swing && e.dr === undefined && evs[i + 1] && (['dmg', 'poison'].includes(evs[i + 1].type) || (answer && ['pop', 'block'].includes(evs[i + 1].type) && evs[i + 1].uid === answer.ref.uid)) && evs[i + 1].dr === undefined) continue;
        // an AoE lands together (tiny stagger) and a barrage keeps its missile cadence; both breathe once after the last hit
        await pace(spellHit && hitMode !== 'single' && i !== hitLast ? (hitMode === 'aoe' ? 45 : 0) : 380);
      } else if (e.type === 'draw') {
        // several draws in one effect start ~260ms apart so each can be read; the chain waits for the last one
        drawQ.push(e.side === 0 && e.id ? animDrawMine(e.id, e.uid) : animDrawFoe());
        const nx = evs[i + 1];
        if (nx && nx.type === 'draw') await pace(200); else { await Promise.all(drawQ); drawQ.length = 0; }
      } else if (e.type === 'shuffle') {
        await animShuffle(e.side, e.id, e.count);
      } else if (e.type === 'burn') {
        await animBurn(e.side, e.id);
      } else if (e.type === 'fatigue') {
        await animFatigue(e.side, e.dmg);
      } else if (e.type === 'freeze' && X.oldFace.size && castCard && castCard.id === 'rz_satella') { // everyone else goes through the black hole and comes back as 1/1 in ice
        const uids = [...X.oldFace.keys()], els = uids.map((u) => $(`.board .minion[data-uid="${u}"]`)).filter(Boolean), change = () => { X.oldFace.clear(); for (const u of uids) X.pendingFreeze.delete(u); refresh(); };
        if (await X.blackHole(els, { inside: change })) { S.fxStats = { ...(S.fxStats || { aoe: 0, proj: 0 }), hole: ((S.fxStats || {}).hole || 0) + 1 }; while (evs[i + 1] && evs[i + 1].type === 'freeze') i++; await pace(260); } else { X.oldFace.clear(); i--; }
      } else if (e.type === 'freeze') {
        const p = ptOfRef(e.ref); if (e.ref.kind === 'minion') X.pendingFreeze.delete(e.ref.uid); refresh(); if (p) VFX.freezeBurst(p); if (!gpu() && sfx.freeze) sfx.freeze(); await pace(evs[i + 1] && evs[i + 1].type === 'freeze' ? 40 : 180);
      } else if (e.type === 'silence') {
        const p = ptOfRef(e.ref); if (p) VFX.silenceWave(p); await pace(160);
      } else if (e.type === 'poison') {
        const p = ptOfRef(e.ref) || (snap[e.ref.uid] || null); if (p) { VFX.poisonBurst(p); if (!swing) await pace(180); }
      } else if (e.type === 'handbuff') { // Hearthstone's hand buff: the buffed cards light up and show what they gained (the enemy's: every card back glows)
        refresh(); sfx.buff && sfx.buff();
        const els = e.side === 0 ? (e.uids || []).map((u) => $(`#hand .card[data-uid="${u}"]`)).filter(Boolean) : [...$('#enemyHand').children];
        for (const el of els) {
          el.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.9) saturate(1.3) drop-shadow(0 0 14px #7dff62)', offset: 0.3 }, { filter: 'brightness(1)' }], { duration: 620 / V.SPEED, easing: 'ease-out' });
          if (e.side === 0) floatText({ kind: 'hand', side: 0, uid: 'h' + el.dataset.uid }, `+${e.atk}/+${e.hp}`, 'buff', centerOf(el));
        }
        if (els.length) await pace(420);
      } else if (e.type === 'coin') {
        const p = e.side === 0 && $('#res-0') && $('#res-0').offsetParent ? centerOf($('#res-0')) : heroPt(e.side); VFX.coinBurst(p); sfx.coin && sfx.coin();
      } else if (e.type === 'exile') {
        const c = corpses.get(e.uid), p = c ? centerOf(c) : snap[e.uid];
        if (p) { if (castCard && castCard.id === 'sl_shadow_exchange') VFX.signature('sl_shadow_exchange', [p]); else VFX.silenceWave(p); }
        if (c) { corpses.delete(e.uid); await c.animate([{ filter: 'none', opacity: 1 }, { filter: 'hue-rotate(250deg) saturate(2) brightness(1.6)', opacity: 1, offset: 0.3 }, { filter: 'hue-rotate(260deg) saturate(1.4) brightness(.7) blur(3px)', opacity: 0 }], { duration: 500 / V.SPEED, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {}); c.remove(); } // in place, like a death: no spin, no jump
        if (!evs[i + 1] || !['die', 'exile', 'deathrattle'].includes(evs[i + 1].type)) await releaseHold();
      } else if (e.type === 'souls') { // a shadow soul rises from the fallen into Jinwoo's pill, or leaves it
        const m = $('#res-' + e.side), p = m && m.offsetParent ? centerOf(m) : heroPt(e.side); refresh(); if (e.delta > 0) { sfx.cue && sfx.cue('dark_portal', { vol: 0.5, rate: 1.3, gap: 0.5 }); mote(p, 'shadow'); await pace(140); }
      } else if (e.type === 'feast') { // Beru
        const r = { kind: 'minion', side: e.side, uid: e.uid }, p = ptOfRef(r); refresh(); if (p) { VFX.signature('sl_beru', [p]); floatText(r, `+${e.n}/+${e.n}`, 'buff', p); await pace(320); }
      } else if (e.type === 'weaken') { const p = ptOfRef(e.ref); refresh(); if (p) { VFX.signature('sl_stealth', [p]); floatText(e.ref, `-${e.n} ${U('Attack', 'พลังโจมตี')}`, 'info', p); await pace(240); }
      } else if (e.type === 'sixeyes' || e.type === 'finger') {
        const m = $('#res-' + e.side), p = m && m.offsetParent ? centerOf(m) : heroPt(e.side); if (e.delta > 0) { sfx.cue && sfx.cue(e.type === 'finger' ? 'dark_surge' : 'portal', { vol: 0.8, gap: 0.7 }); mote(p, e.type === 'finger' ? 'red' : 'ice'); await pace(180); }
      } else if (e.type === 'mark') {
        const [en, th, col] = { castBlue: ['Blue', 'Blue', 'ice'], castRed: ['Red', 'Red', 'red'], castDismantle: ['Dismantle', 'Dismantle', 'red'], castCleave: ['Cleave', 'Cleave', 'red'] }[e.key], m = $('#res-' + e.side), p = m && m.offsetParent ? centerOf(m) : heroPt(e.side);
        mote(p, col); floatText({ kind: 'mark', side: e.side }, U(`${en} marked`, `บันทึก ${th}`), 'info', p); await pace(220);
      } else if (e.type === 'infinity') {
        const p = heroPt(e.side), r = { kind: 'hero', side: e.side }; refresh(); if (e.on) { VFX.infinity ? VFX.infinity(p, true) : VFX.buffAura(p, false); await pace(320); } else { VFX.infinity ? VFX.infinity(p, false) : VFX.shieldBreak(p); flashRef(r); floatText(r, e.torn ? U('Infinity torn!', 'มุเก็นแตก!') : U('INFINITY', 'มุเก็น!'), 'info', p); await pace(420); }
      } else if (e.type === 'guard') {
        const p = heroPt(e.side); sfx.cue && sfx.cue('cut_parry'); VFX.infinity ? VFX.infinity(p, true) : VFX.buffAura(p, false); floatText({ kind: 'hero', side: e.side }, U('Prevents 3', 'กัน 3'), 'info', p); await pace(260);
      } else if (e.type === 'adapt') {
        const r = { kind: 'minion', side: e.side, uid: e.uid }, p = ptOfRef(r); refresh(); if (p) { VFX.wheel ? VFX.wheel(p) : VFX.buffAura(p, false); floatText(r, `+${e.n}/+${e.n}`, 'buff', p); await pace(420); }
      } else if (e.type === 'manalock') {
        const m = $('#mana-' + e.side), p = m && m.offsetParent ? centerOf(m) : heroPt(e.side); VFX.silenceWave(p); sfx.cue && sfx.cue('seal'); floatText({ kind: 'mark', side: e.side }, U(`-${e.n} Mana next turn`, `เทิร์นหน้ามานา -${e.n}`), 'info', p); await pace(420);
      } else if (e.type === 'domain') {
        const p = heroPt(e.side), id = e.on && X.DOMAIN_CARDS[e.id];
        if (e.on) { // opened by a card: its film has shown it already. By the Hero Power: the world opens from the hero now
          X.needTechniques(); if (!castCard) { impactFrame(p, 110); await X.openDomain(id, p); triggerShake(12); } X.domainPlaque(e.side, { id: e.id, barrier: e.barrier, max: e.barrier, left: e.left }); refresh();
          if (!castCard) await banner(U('DOMAIN EXPANSION', 'กางอาณาเขต'), e.side ? 'foe' : '');
        } else if (e.broken) { X.dropDomain(); const c = { x: 800, y: 450 }; impactFrame(c, 130); VFX.shieldBreak(p); VFX.shieldBreak(c); sfx.cue && sfx.cue('film_glass_world', { jitter: 0, vol: 0.8 }, ['shatter']); triggerShake(14); refresh(); await banner(U('DOMAIN BROKEN!', 'อาณาเขตแตก!'), e.side ? '' : 'foe'); }
        else { X.dropDomain(); sfx.cue && sfx.cue('whoosh', { vol: 0.5 }); refresh(); await pace(260); }
      } else if (e.type === 'barrier') {
        const d = g.players[e.side].domain, k = X.lastPlaque && X.lastPlaque(); sfx.cue && sfx.cue('glass', { vol: 0.4, gap: 0.08 }); if (k) X.domainPlaque(e.side, { id: k.id, max: k.max, left: k.left, barrier: e.value }); else if (d) X.domainPlaque(e.side, { ...d, barrier: e.value }); if (e.value > 0) await pace(120);
      } else if (e.type === 'clash') { // two worlds, one board
        const c = { x: 800, y: 450 }; X.needTechniques(); impactFrame(c, 140, true); VFX.speedLines && VFX.speedLines(c); VFX.camera && VFX.camera(c, 2); triggerShake(18); sfx.cue && sfx.cue('film_cut_wave', { jitter: 0 }, ['ultBoom']); await banner(`${U('DOMAIN CLASH', 'อาณาเขตปะทะ')} ${e.a} : ${e.b}`, 'job');
      } else if (e.type === 'vow') {
        const p = heroPt(e.side); sfx.cue && sfx.cue('seal'); mote(p, 'red'); floatText({ kind: 'mark', side: e.side }, U('Next spell -3 Mana', 'เวทถัดไป -3 มานา'), 'info', p); refresh(); await pace(300);
      } else if (e.type === 'shrine') { // the domain cuts again at the end of its owner's turn
        const d = cards.sk_malevolent_shrine; X.needTechniques(); castSide = e.side; castCard = null; acted = true; lsOn = false; lsFrom = null; act(d); X.pulseDomain();
        cur = pushHistory({ owner: e.side, kind: 'spell', img: cardArtImg(d), card: d, title: d.name, detail: U(`Cuts again (${e.left} left)`, `ฟันซ้ำ (เหลือ ${e.left} ครั้ง)`) }); banner && banner(U('Malevolent Shrine', 'อารามคำสาป'), ''); await pace(300); classifyHits(i, 'physical', () => heroPt(e.side), STOP_ACT, d);
      } else if (e.type === 'weaponfx') { act(cards[e.id]); const at = heroPt(e.side); classifyHits(i, styleOf(cards[e.id], 'lightning'), () => at, STOP_ACT, cards[e.id]);
      } else if (e.type === 'cast') { // a random spell (Copycat Scroll, Super Novice EX...): show which one it became, then it strikes the way that spell strikes
        const d = cards[e.id] && { ...cards[e.id], id: e.id }, el = e.from && e.from.kind === 'minion' ? $(`.minion[data-uid="${e.from.uid}"]`) : null, at = el ? centerOf(el) : heroPt(e.side), style = styleOf(d); if (!d) continue;
        act(d); castSide = e.side; castCard = d; castStyle = null; hitSrc = null; acted = true; if (d.vfx) X.needTechniques(); showReveal(d);
        cur = pushHistory({ owner: e.side, kind: 'spell', img: cardArtImg(d), card: d, tgt: e.target ? tgtOf(g, e.target, snap) : null, title: d.name, detail: U('Random spell', 'เวทสุ่ม') });
        VFX.castWindup(at, style); await pace(520);
        if (!classifyHits(i, style, () => at, STOP_ACT, d)) { const grp = evs.slice(i + 1, groupEnd(i)); if (!grp.some((x) => x.type === 'freeze' || x.type === 'silence' || x.type === 'poison')) { const tp = (e.target && ptOfRef(e.target)) || heroPt(e.side); VFX.signature && VFX.signature(sigKey(), [tp]); VFX.buffAura(tp, grp.some((x) => x.type === 'heal') || style === 'heal'); await pace(220); } }
      } else if (e.type === 'memory') {
        const m = $('#mem-' + e.side); if (m && m.classList.contains('on')) { const p = centerOf(m); if (e.delta > 0) { VFX.summonPop(p, '#b08bff'); await pace(240); } }
      } else if (e.type === 'predict') {
        const dk = $('#deck-' + e.side); if (dk) { sfx.cue && sfx.cue('portal', { gap: 0.3 }); dk.classList.remove('dl-shimmer'); void dk.offsetWidth; dk.classList.add('dl-shimmer'); setTimeout(() => dk.classList.remove('dl-shimmer'), 1100); await pace(320); }
      } else if (e.type === 'weaponbreak') {
        const w = $('#weapon-' + e.side); if (w && VFX.weaponBreak) VFX.weaponBreak(centerOf(w)); await pace(200);
      } else if (e.type === 'over') {
        refresh();
        for (const o of e.winner === -1 ? [0, 1] : [e.winner === 0 ? 1 : 0]) await animDefeat(o, how);
      } else if (e.type === 'pop') {
        const ref = { kind: 'minion', uid: e.uid, side: 0 }; flashRef(ref); { const p = ptOfRef(ref); if (p) { VFX.shieldBreak(p); X.crackFrame(p, 'gold'); } } floatText(ref, U('SHIELD!', 'โล่แตก!'), 'info'); refresh(); await pace(200);
      } else if (e.type === 'dodge' || e.type === 'parry') { // shown at the moment of contact (guardFx, in 'attack')
        refresh();
        if (e.type === 'parry' && swing && swing.back) { // the shot goes back to the one who fired it; what falls from the sky or grows from the ground comes back as a plain bolt of its colour
          const s = swing.shot, b = swing.back; S.fxStats = { ...(S.fxStats || { aoe: 0, proj: 0 }), returned: ((S.fxStats || {}).returned || 0) + 1 }; await pace(170); await VFX.castProjectile(b, swing.at, s[0], 1, /mvArrow|mvKunai|mvFeather|mvVenomKnife|shuriken|beam|slash/.test(s[1] || '') ? s : null); if (!gpu()) VFX.hitSpark(swing.at, s[0]); }
        else await pace(e.type === 'parry' ? 300 : 340);
      } else if (e.type === 'deflect') { // the spell flies off the board
        const ref = { kind: 'minion', uid: e.uid, side: e.side }, p = ptOfRef(ref); if (p) { clang(p, 'arcane'); floatText(ref, U('DEFLECT!', 'ปัดสกิล!'), 'info tag', { x: p.x, y: p.y - 84 }); const gone = VFX.castProjectile(p, { x: p.x < 800 ? 1900 : -300, y: p.y + (e.side ? -260 : 160) }, castStyle || 'arcane', 0.8); if (gone && gone.catch) gone.catch(() => {}); } refresh(); await pace(520);
      } else if (e.type === 'thorns') { // why the attacker is hurt a second time
        const ref = { kind: 'minion', uid: e.uid, side: e.side }, p = ptOfRef(ref); if (p) floatText(ref, U(`Thorns ${e.by}`, `หนาม ${e.by}`), 'info tag', { x: p.x, y: p.y + 92 }); await pace(140);
      } else if (e.type === 'block') { // Block X: a blue plate takes part of the blow; the damage number that follows is what is left
        const ref = { kind: 'minion', uid: e.uid, side: e.side }, p = ptOfRef(ref); if (p) { VFX.blockHit && VFX.blockHit(p); if (sfx.cue) sfx.cue('cut_parry', { gap: 0.1 }, ['armor_hit']); floatText(ref, U(`Block −${e.by}`, `บล็อก −${e.by}`), 'info tag', { x: p.x, y: p.y - 84 }); } await pace(e.left > 0 ? 120 : 260);
      } else if (e.type === 'overheal') {
        const r = { side: e.side, kind: 'minion', uid: e.uid }, p = ptOfRef(r); if (p) { floatText(r, U('Overheal', 'ฮีลเกิน'), 'heal', p); await pace(160); }
      } else if (e.type === 'heal') {
        const tp = ptOfRef(e.ref);
        // Lifesteal: the pink bolt flies from the damaged target to the healed hero
        if (lsOn && lsFrom && tp && e.ref.kind === 'hero') { VFX.lifesteal(lsFrom, tp); await pace(260); lsFrom = null; }
        if (tp) { VFX.signature(sigKey(), [tp]); VFX.buffAura(tp, true); } if (!gpu()) sfx.heal(); if (e.amt >= 5 && sfx.cue) sfx.cue('harp_heal', { gap: 0.4 }); floatText(e.ref, `+${e.amt}`, 'heal');
        if (cur) { cur.heal = (cur.heal || 0) + e.amt; if (cur.tgt && sameRef(cur.tgt.ref, e.ref)) cur.tgtHeal = (cur.tgtHeal || 0) + e.amt; renderHistory(); } shown(e); refresh(); await pace(280);
      } else if (e.type === 'summon') {
        // minions summoned one after another by an effect (several tokens, neighbouring Last Breaths) land together, so the
        // row opens up once instead of shuffling back and forth; a minion you play lands alone, then its Arrival happens
        const played = !!(evs[i - 1] && evs[i - 1].type === 'play'), wave = [e];
        for (let k = i + 1; !played && k < evs.length && ['summon', 'deathrattle', 'reborn'].includes(evs[k].type); k++) if (evs[k].type === 'summon') { wave.push(evs[k]); i = k; }
        for (const x of wave) pendingSummons.delete(x.uid);
        reflow(draw, true); // the row opens a gap while the new minions land in it
        if (!gpu()) sfx.play(); let legend = null, arrive = 0;
        for (const x of wave) {
          const m = (E.findMinion(g, x.uid) || {}).m, c = cards[m ? m.id : x.id], el = $(`.minion[data-uid="${x.uid}"]`) || (m ? null : phantomMinion(x));
          if (!el) continue;
          if (evs.some((y) => y.type === 'reborn' && y.uid === x.uid)) { const p = centerOf(el); VFX.buffAura(p, true); sfx.heal(); floatText({ side: x.side, kind: 'minion', uid: x.uid }, U('Reborn', 'คืนชีพ'), 'heal', p); }
          snap[x.uid] = Object.assign(centerOf(el), { id: m ? m.id : x.id, dr: !!(m ? m.dr : c && c.deathrattle) });
          // the light and the dust follow the body's own entrance (el is still on its way; its slot is its layout position)
          const at = X.slotPt(el), en = V.entryFor(c && c.id), k = V.landK({ id: c && c.id }); snap[x.uid].x = at.x; snap[x.uid].y = at.y; arrive = Math.max(arrive, en.hit);
          if (en.kind !== 'drop') VFX.enter(en.kind, at, { hit: en.hit / 1000, pal: en.pal, big: en.big });
          else setTimeout(() => { if (gpu()) VFX.land(at, k, en.pal); else VFX.summonPop(at, (c && c.art && c.art.c1) || '#98c4f0'); if (k > 1.5) triggerShake(4); }, en.hit / V.SPEED);
          if (c && H.rarityOf(c) === 'legend') legend = at;
        }
        if (legend) { S.fxStats = S.fxStats || { aoe: 0, proj: 0 }; S.fxStats.legend = (S.fxStats.legend || 0) + 1; await pace(arrive); impactFrame(legend, 100); await pace(430); }
        else await pace(arrive + (played ? 220 : 180));
      } else if (e.type === 'duel') { // everything up to its end is one scene; without it (reduced motion, no GPU) the blows are shown like any others
        const z = evs.findIndex((x, j) => j > i && x.type === 'duelend'); X.idOf = (uid) => (snap[uid] || {}).id || ((E.findMinion(g, uid) || {}).m || {}).id; const done = z > 0 ? await X.playDuel(evs.slice(i, z + 1), shown) : null;
        if (done) { for (const x of evs.slice(i, z)) if (x.type === 'dmg' && cur) { cur.dmg = (cur.dmg || 0) + x.amt; if (cur.tgt && sameRef(cur.tgt.ref, x.ref)) cur.tgtDmg = (cur.tgtDmg || 0) + x.amt; } if (cur) renderHistory(); fallen = done; castStyle = null; hitSrc = null; windup = null; i = z; refresh(); }
      } else if (e.type === 'bleed') {
        const ref = { kind: 'minion', uid: e.uid, side: e.side }, p = ptOfRef(ref); if (p && VFX.bleedOn) VFX.bleedOn(p); if (p) floatText(ref, U(`Bleed ${e.x}`, `เลือดออก ${e.x}`), 'info tag', { x: p.x, y: p.y + 92 }); X.pendingBleed.delete(e.uid); refresh(); await pace(240);
      } else if (e.type === 'bleedhit') { // the wound opens: its damage follows
        const ref = { kind: 'minion', uid: e.uid, side: e.side }, p = ptOfRef(ref); if (p && VFX.bleedBurst) VFX.bleedBurst(p, e.x); if (p) floatText(ref, U('Bleed', 'เลือดออก'), 'info tag', { x: p.x, y: p.y + 92 }); await pace(150);
        castStyle = null; hitSrc = null; swing = p ? { ref: { kind: 'bleed' }, at: { x: p.x, y: p.y - 60 }, edge: true, style: 'red' } : null;
      } else if (e.type === 'bleedstop') {
        const ref = { kind: 'minion', uid: e.uid, side: e.side }, p = ptOfRef(ref); if (p) floatText(ref, U('Bleed stopped', 'เลือดหยุดไหล'), 'heal', { x: p.x, y: p.y + 92 }); refresh();
      } else if (e.type === 'die') {
        const id = (snap[e.uid] || {}).id; if (cur && id && cards[id]) { (cur.kills = cur.kills || []).push(cards[id].name); if (cur.tgt && cur.tgt.ref.kind === 'minion' && cur.tgt.ref.uid === e.uid) cur.tgtKilled = true; renderHistory(); }
        // several deaths in one resolution dissolve together; the survivors glide once, after the last one
        refresh(); // if a 'dmg' refresh already dropped it, the survivors have been pinned since then
        const dying = [dieOf(e.uid)];
        while (evs[i + 1] && evs[i + 1].type === 'die') { const n = evs[++i]; const nid = (snap[n.uid] || {}).id; if (cur && nid && cards[nid]) { (cur.kills = cur.kills || []).push(cards[nid].name); if (cur.tgt && cur.tgt.ref.kind === 'minion' && cur.tgt.ref.uid === n.uid) cur.tgtKilled = true; renderHistory(); } dying.push(dieOf(n.uid)); }
        await Promise.all(dying); // survivors hold still until the last piece and the last smoke are gone...
        // ...then glide together once. A Last Breath that summons fills the gap instead: the row stays put until it lands
        const next = evs.slice(i + 1).find((x) => x.type !== 'deathrattle');
        if (!(next && next.type === 'summon' && next.dr !== undefined)) await releaseHold();
      } else if (e.type === 'deathrattle') { // its damage flies from where the minion died
        const sn = snap[e.uid], dc = cards[e.id]; act(dc);
        if (sn && dc && evs[i + 1] && evs[i + 1].dr === e.uid) {
          if (!outer) outer = { castStyle, hitSrc, hitMode, hitLast, aoeSides, strike }; outer.uid = e.uid;
          const at = { x: sn.x, y: sn.y }; if (!classifyHits(i, styleOf(dc, 'shadow'), () => at, (x) => x.dr !== e.uid)) hitSrc = null;
        }
      } else if (e.type === 'secret') {
        acted = true; const d = cards[e.id]; lsOn = false; act(d);
        cur = pushHistory({ owner: e.side, kind: 'secret_trigger', img: artOfId(e.id), card: d || null, title: `${U('Trap', 'กับดัก')}: ${d ? d.name : '?'}`, detail: d ? cardTextOf(d).replace(/<[^>]+>/g, '') : '' });
        // the trap goes off where it was sprung; its damage is already there when the numbers come, all of them at once
        const stop = [...STOP_ACT, 'secret', 'summon', 'deathrattle']; let k = i + 1; while (k < evs.length && !stop.includes(evs[k].type)) k++;
        const hits = evs.slice(i + 1, k).filter((x) => x.type === 'dmg').map((x) => ptOfRef(x.ref)).filter(Boolean), r = await X.playTrap(e, hits);
        castCard = d || null; castSide = e.side; castStyle = null; hitSrc = null; hitMode = 'single'; hitLast = -1; aoeSides = null; swing = r ? { ref: { kind: 'trap' }, at: r.at, edge: false, style: r.style } : null;
      } else if (e.type === 'questdone') {
        refresh(); sfx.quest && sfx.quest(); const d = cards[e.id];
        pushHistory({ owner: e.side, kind: 'power', img: d ? cardArtImg(d) : portraitOf(g.players[e.side].heroId), card: d || null, title: U('Quest complete!', 'เควสต์สำเร็จ!'), detail: d ? `${U('Job Card', 'การ์ดอาชีพ')}: <b>${d.name}</b>` : '' });
        await banner(U('QUEST COMPLETE!', 'เควสต์สำเร็จ!'), 'job');
      } else if (e.type === 'jobchange') {
        sfx.jobSong && sfx.jobSong(e.side, (heroes[e.to] && heroes[e.to].tier) || 2); // an Archer's song moves on with the Hero
        await cutIn({ img: portraitOf(e.to), name: (heroes[e.to] && heroes[e.to].name) || '', color: '#ffd35a', foe: e.side === 1, sub: U('JOB CHANGE', 'เปลี่ยนอาชีพ') }); X.shown(e); refresh(); VFX.jobChange(heroPt(e.side), (heroes[e.to] && heroes[e.to].tier) || 2); await banner(U('JOB CHANGE!', 'เปลี่ยนอาชีพ!'), 'job');
      } else if (e.type === 'queststart') { // the 3rd job's quest is already on: say so once, on your side only
        refresh(); if (e.side === 0) { const q = g.quests[e.id]; sfx.quest && sfx.quest(); await banner(`${U('NEW QUEST', 'เควสต์ใหม่')}: ${q ? q.name : ''}`, 'job'); }
      } else if (e.type === 'phase2') {
        refresh(); sfx.playRecipe && sfx.playRecipe('boss_phase'); triggerShake(12); await banner(U('PHASE 2!', 'เฟส 2!'), 'foe');
      } else if (e.type === 'turn') {
        refresh(); act(null); X.wreck && X.wreck.turn(); X.manaCascade(e.side); sfx.turn(e.side === 0); VFX.turnFlare && VFX.turnFlare(e.side === 0); await banner(e.side === 0 ? U('YOUR TURN', 'ตาของคุณ!') : U('ENEMY TURN', 'เทิร์นศัตรู'), e.side === 0 ? '' : 'foe');
      }
    }
    await releaseHold(); // never leave survivors pinned after the queue
    if (acted) await pace(260); // breathing room so each action can be read
  }

  // the enemy is seen picking a card before it is shown
  async function telegraph() {
    const row = [...document.querySelectorAll('#enemyHand .back')]; if (!row.length) return; const b = row[Math.floor(Math.random() * row.length)];
    b.animate([{ translate: '0 0', filter: 'none' }, { translate: '0 26px', filter: 'brightness(1.35) drop-shadow(0 0 10px #ff4030)', offset: 0.45 }, { translate: '0 26px', filter: 'brightness(1.35) drop-shadow(0 0 10px #ff4030)', offset: 0.8 }, { translate: '0 0', filter: 'none' }], { duration: 300 / X.V.SPEED, easing: 'ease-out' }); if (sfx.hover) sfx.hover(); await pace(240);
  }
  // ---------- location cutscene / trap reveal ----------
  const sx = sfx;
  async function playLocationCutscene(locId) {
    const el = $('#locCutscene'); if (!el) return;
    const d = cards[locId] || {}; const meta = RO_LOCATION_LORE[locId] || RO_LOCATION_LORE.loc_prontera;
    const envLayer = $('#envLayer'), cutBg = $('#lcCutinBg');
    const bgImg = LOCS[locId] ? asset('/assets/' + LOCS[locId].art + '.webp') : cardArtImg(d);
    el.style.setProperty('--lc-color', meta.color); el.style.setProperty('--lc-glow', meta.glow);
    if (cutBg) cutBg.style.backgroundImage = bgImg ? `url("${bgImg}")` : 'none';
    $('#lcKicker').innerHTML = `&#10022; ${U('TERRITORY LIBERATION', 'ปลดปล่อยดินแดน')} &middot; ${meta.region.replace('FIELD SHIFT · ', '')} &#10022;`;
    $('#lcTitle').textContent = (d.name || 'LOCATION').toUpperCase();
    $('#lcLore').textContent = isTH() ? meta.loreTh : meta.loreEn;
    let skipped = false; const onSkip = () => { skipped = true; }; el.addEventListener('click', onSkip, { once: true });
    const waitS = async (ms) => { let t = 0; while (t < ms && !skipped) { await sleep(40); t += 40; } };
    stage.classList.remove('ult-settle'); stage.classList.add('ult-zoom'); el.className = 'on phase-inhale'; if (sx.cue) sx.cue('whoosh', { jitter: 0 }, ['ultInhale']); else sx.ultInhale && sx.ultInhale(); await waitS(560);
    if (!skipped) { el.className = 'on phase-slowmo'; await waitS(1720); }
    if (!skipped) { el.className = 'on phase-impact'; await sleep(160); }
    sx.ultBoom && sx.ultBoom();
    if (envLayer) { envLayer.classList.remove('field-shifting'); void envLayer.offsetWidth; envLayer.classList.add('field-shifting'); }
    S.holdEnv = false; renderEnv(V.lastG);
    el.className = 'on phase-shatter'; stage.classList.remove('ult-zoom'); stage.classList.add('ult-settle');
    await sleep(skipped ? 420 : 1240);
    el.removeEventListener('click', onSkip); el.className = ''; if (envLayer) envLayer.classList.remove('field-shifting'); stage.classList.remove('ult-zoom', 'ult-settle');
  }
  return { playEvents, playLocationCutscene };
}

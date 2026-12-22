// Death in place: a dying minion stays as a clone until its animation has played, and the survivors hold still, then glide once.
// X: the stage context (see classic/stage.js); X.V holds the view state every part shares (scale, speed, compact mode, last render...)
export function mountCorpses(X) {
  const { cards, sfx, $, VFX, centerOf, pace, stage, stagePt, V } = X;

  // ---------- corpses: a dying minion stays on screen until its death animation has played ----------
  const corpses = new Map();
  function ghostDeparted(g) {
    const alive = new Set(); for (const o of [0, 1]) for (const m of g.players[o].board) if (m.hp > 0) alive.add(m.uid);
    for (const el of stage.querySelectorAll('#board-0 .minion, #board-1 .minion')) {
      const uid = +el.dataset.uid; if (alive.has(uid) || corpses.has(uid)) continue;
      if (!flipHold) flipHold = boardRects(); // whichever event removes it (dmg, die, destroy), survivors are pinned from here
      // exact rendered rect: the clone is centred on it and scaled by (rendered width / layout width), so the
      // phone 'scale:1.25' (or any hover lift) is matched pixel for pixel and nothing jumps when the corpse appears
      const r = el.getBoundingClientRect(), w = el.offsetWidth || 116, h = el.offsetHeight || 146;
      const mid = stagePt((r.left + r.right) / 2, (r.top + r.bottom) / 2), k = r.width / V.SCALE / w || 1;
      const c = el.cloneNode(true); c.classList.add('corpse'); c.classList.remove('targetable', 'can-attack', 'playable', 'attacking');
      c.style.cssText = `position:absolute;left:${mid.x - w / 2}px;top:${mid.y - h / 2}px;width:${w}px;height:${h}px;margin:0;flex:none;transform:none;translate:none;rotate:none;scale:${k.toFixed(4)};transition:none;animation:none`;
      $('#corpseLayer').appendChild(c); corpses.set(uid, c);
    }
  }
  V.snap0 = null; // the snapshot of the event chain being played (set by playEvents2)
  async function killCorpse(uid, fallbackPt) {
    const c = corpses.get(uid);
    const p = c ? centerOf(c) : fallbackPt;
    sfx.die();
    // Deathrattle / Last Breath minions get the purple rune + ring in their death puff
    const sn = fallbackPt && fallbackPt.id ? fallbackPt : V.snap0 && V.snap0[uid], dc = sn && cards[sn.id];
    const hasDR = sn && 'dr' in sn ? sn.dr : !!(dc && dc.deathrattle); // live state (a Silenced minion lost it)
    if (!c) { if (p) VFX.deathPuff(p, hasDR); return pace(300); }
    corpses.delete(uid);
    // in place (no tilt, no bounce): a white crack flash, the crack lines spread, then the card dissolves to ash
    const crack = document.createElement('i'); crack.className = 'corpse-crack'; c.appendChild(crack);
    const dur = 500 / V.SPEED;
    crack.animate([{ opacity: 0, clipPath: 'circle(0% at 50% 45%)' }, { opacity: 1, clipPath: 'circle(30% at 50% 45%)', offset: 0.25 }, { opacity: 1, clipPath: 'circle(75% at 50% 45%)' }], { duration: dur * 0.55, easing: 'ease-out', fill: 'forwards' });
    const an = c.animate([{ filter: 'none', opacity: 1 }, { filter: 'brightness(1.9) saturate(.35)', opacity: 1, offset: 0.16 }, { filter: 'grayscale(1) brightness(.85)', opacity: 1, offset: 0.5 },
      { filter: 'grayscale(1) brightness(.5) blur(3px)', opacity: 0 }], { duration: dur, easing: 'ease-in', fill: 'forwards' });
    if (p) setTimeout(() => VFX.deathPuff(p, hasDR), dur * 0.5); // shards burst as it dissolves
    await an.finished.catch(() => {}); c.remove();
  }
  // FLIP hold: from the first render that drops a dead minion (often the 'dmg' refresh, before 'die' runs) the survivors
  // are pinned at their old spots with an inline translate; they stay still while the corpse dissolves, then glide once.
  let flipHold = null; // Map uid -> old screen {x, y}
  function boardRects() { const m = new Map(); for (const el of stage.querySelectorAll('#board-0 .minion, #board-1 .minion')) { const r = el.getBoundingClientRect(); m.set(el.dataset.uid, { x: r.left, y: r.top }); } return m; }
  function applyHold() { // after every render while held: re-pin (renderBoard may re-create or re-order the nodes)
    if (!flipHold) return;
    for (const el of stage.querySelectorAll('#board-0 .minion, #board-1 .minion')) {
      const b = flipHold.get(el.dataset.uid); if (!b) { el.style.translate = ''; continue; }
      el.style.translate = ''; const r = el.getBoundingClientRect();
      const dx = (b.x - r.left) / V.SCALE, dy = (b.y - r.top) / V.SCALE;
      if (Math.abs(dx) >= 0.5 || Math.abs(dy) >= 0.5) el.style.translate = `${dx.toFixed(2)}px ${dy.toFixed(2)}px`;
    }
  }
  async function releaseHold() { // glide the pinned survivors into their new slots
    if (!flipHold) return; flipHold = null; const out = [];
    for (const el of stage.querySelectorAll('#board-0 .minion, #board-1 .minion')) {
      const t = el.style.translate; if (!t) continue; el.style.translate = '';
      out.push(el.animate([{ translate: t }, { translate: '0px 0px' }], { duration: 300 / V.SPEED, easing: 'cubic-bezier(.3,.7,.3,1)' }).finished.catch(() => {}));
    }
    await Promise.all(out);
  }
  function clearCorpses() { for (const c of corpses.values()) c.remove(); corpses.clear(); flipHold = null; for (const el of stage.querySelectorAll('#board-0 .minion, #board-1 .minion')) el.style.translate = ''; }

  return { corpses, ghostDeparted, killCorpse, applyHold, releaseHold, clearCorpses };
}

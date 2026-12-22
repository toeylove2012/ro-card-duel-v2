// Board movement, Hearthstone style: a dying minion dissolves in its own slot while the others hold still, then every minion
// glides to its new slot. Any other change of the row (a summon opening a gap) glides too: no minion ever jumps.
// X: the stage context (see classic/stage.js); X.V holds the view state every part shares (scale, speed, compact mode, last render...)
export function mountCorpses(X) {
  const { cards, sfx, $, VFX, centerOf, pace, stage, stagePt, V } = X;

  // ---------- corpses: a dying minion stays on screen until its death animation has played ----------
  const corpses = new Map();
  function ghostDeparted(g) {
    const alive = new Set(); for (const o of [0, 1]) for (const m of g.players[o].board) if (m.hp > 0) alive.add(m.uid);
    for (const el of minions()) {
      const uid = +el.dataset.uid; if (alive.has(uid) || corpses.has(uid)) continue;
      if (!pins) pins = look(); // whichever event removes it (dmg, die, destroy), the others are pinned from here
      const at = pins.get(el.dataset.uid) || slotOf(el), row = el.parentElement, cs = getComputedStyle(el), k = parseFloat(cs.scale) || 1; // phones draw minions at scale 1.25
      const now = el.getBoundingClientRect(), c = el.cloneNode(true); c.classList.add('corpse'); c.classList.remove('targetable', 'ready', 'rush-ready', 'selected');
      c.style.cssText = `position:absolute;left:${row.offsetLeft + at.x}px;top:${row.offsetTop + at.y}px;width:${el.offsetWidth}px;height:${el.offsetHeight}px;margin:0;flex:none;transform:none;translate:none;rotate:none;scale:${k};transition:none;animation:none`;
      $('#corpseLayer').appendChild(c); corpses.set(uid, c);
      // an attacker that dies was caught at the end of its lunge: it falls back to its own slot first and dies there
      const own = c.getBoundingClientRect(), dx = (now.left + now.right - own.left - own.right) / 2 / V.SCALE, dy = (now.top + now.bottom - own.top - own.bottom) / 2 / V.SCALE;
      if (Math.hypot(dx, dy) > 3) { c.style.zIndex = '5'; c.home = c.animate([{ translate: `${dx}px ${dy}px`, scale: String((k * now.width) / own.width) }, { translate: '0px 0px', scale: String(k) }], { duration: 230 / V.SPEED, easing: 'cubic-bezier(.3,.6,.4,1)' }).finished.catch(() => {}); }
    }
  }
  V.snap0 = null; // the snapshot of the event chain being played (set by playEvents2)
  async function killCorpse(uid, fallbackPt) {
    const c = corpses.get(uid); if (c && c.home) await c.home;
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
  // ---------- row layout: hold, then glide ----------
  // Positions are layout positions inside the row (offsetLeft) plus the current translate, so a screen shake, a lunge or a
  // hover never leaks into them.
  const minions = () => stage.querySelectorAll('#board-0 .minion, #board-1 .minion');
  const slotOf = (el) => ({ x: el.offsetLeft, y: el.offsetTop });
  const glides = new WeakMap(); // element -> its running glide
  const stopGlide = (el) => { const a = glides.get(el); if (a) { glides.delete(el); a.cancel(); } };
  let pins = null; // Map uid -> { x, y } while deaths are playing: everybody else stays exactly there
  function look() { // where every minion is seen right now (mid-glide included), and its slot
    const m = new Map();
    for (const el of minions()) { const s = slotOf(el), t = getComputedStyle(el).translate, [tx = 0, ty = 0] = !t || t === 'none' ? [] : t.split(' ').map(parseFloat); m.set(el.dataset.uid, { x: s.x + tx, y: s.y + ty, sx: s.x, sy: s.y }); }
    return m;
  }
  function applyHold() { // after every render while held (renderBoard may re-create or re-order the nodes)
    if (!pins) return;
    for (const el of minions()) {
      const p = pins.get(el.dataset.uid); stopGlide(el); if (!p) { el.style.translate = ''; continue; }
      const s = slotOf(el), dx = p.x - s.x, dy = p.y - s.y;
      el.style.translate = Math.abs(dx) >= 0.5 || Math.abs(dy) >= 0.5 ? `${dx.toFixed(2)}px ${dy.toFixed(2)}px` : '';
    }
  }
  // Re-renders and lets every minion whose slot changed glide there from where it was seen. release: also ends the hold.
  // While deaths hold the row (and are not released) nothing moves. Resolves when the glide is over.
  function reflow(draw, release = false) {
    const was = look();
    if (release && pins) { pins = null; for (const el of minions()) el.style.translate = ''; }
    draw(); if (pins) return Promise.resolve();
    const out = [];
    for (const el of minions()) {
      const w = was.get(el.dataset.uid); if (!w) continue;
      const s = slotOf(el), dx = w.x - s.x, dy = w.y - s.y;
      if (!release && w.sx === s.x && w.sy === s.y) continue; // same slot: a glide already on its way just goes on
      stopGlide(el); if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      const a = el.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0px 0px' }], { duration: 380 / V.SPEED, easing: 'cubic-bezier(.45,.05,.3,1)' });
      glides.set(el, a); out.push(a.finished.catch(() => {}));
    }
    return Promise.all(out);
  }
  const releaseHold = () => (pins ? reflow(() => {}, true) : Promise.resolve());
  function clearCorpses() { for (const c of corpses.values()) c.remove(); corpses.clear(); pins = null; for (const el of minions()) el.style.translate = ''; }

  return { corpses, ghostDeparted, killCorpse, applyHold, reflow, releaseHold, clearCorpses };
}

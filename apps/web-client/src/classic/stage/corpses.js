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
      if (Math.hypot(dx, dy) > 3) { c.style.zIndex = '5'; c.home = c.animate([{ translate: `${dx}px ${dy}px`, scale: String((k * now.width) / own.width) }, { translate: '0px 0px', scale: String(k) }], { fill: 'backwards', duration: 230 / V.SPEED, easing: 'cubic-bezier(.3,.6,.4,1)' }).finished.catch(() => {}); }
    }
  }
  V.killStyle = new Map(); // uid -> element of the last hit it took
  V.snap0 = null; // the snapshot of the event chain being played (set by playEvents2)
  async function killCorpse(uid, fallbackPt) {
    const c = corpses.get(uid); if (c && c.home) await c.home;
    const p = c ? centerOf(c) : fallbackPt;
    sfx.die();
    // Deathrattle / Last Breath minions get the purple rune + ring in their death puff
    const sn = fallbackPt && fallbackPt.id ? fallbackPt : V.snap0 && V.snap0[uid], dc = sn && cards[sn.id];
    if (sn && sfx.voice) sfx.voice(sn.id, 'death');
    const hasDR = sn && 'dr' in sn ? sn.dr : !!(dc && dc.deathrattle); // live state (a Silenced minion lost it)
    if (!c) { if (p) VFX.deathPuff(p, hasDR); return pace(300); }
    corpses.delete(uid);
    // in place (no tilt, no bounce): the killing element eats the portrait while cracks spread, then it breaks into pieces
    const by = V.killStyle.get(uid) || null; V.killStyle.delete(uid); const [mid, end] = LOOK[by] || LOOK.stone;
    const crack = document.createElement('i'); crack.className = 'corpse-crack'; c.appendChild(crack);
    const hold = 250 / V.SPEED, G = VFX.gl, art = c.querySelector('.m-body img'); if (G && G.ok()) G.preparePortrait(art); // small texture, uploaded while it burns
    crack.animate([{ opacity: 0, clipPath: 'circle(0% at 50% 45%)' }, { opacity: 1, clipPath: 'circle(34% at 50% 45%)', offset: 0.35 }, { opacity: 1, clipPath: 'circle(80% at 50% 45%)' }], { duration: hold, easing: 'ease-out', fill: 'forwards' });
    const an = c.animate([{ filter: 'none' }, { filter: 'brightness(2.2) saturate(.3)', offset: 0.16 }, { filter: mid, offset: 0.55 }, { filter: end }], { duration: hold, easing: 'ease-in', fill: 'forwards' });
    await an.finished.catch(() => {});
    if (p) VFX.deathPuff(p, hasDR, by);
    if (!breakOnGpu(c, art, by)) shatter(c, end, by);
    c.remove(); await pace(BREAK_MS * 0.92); // the pieces have faded: now the row may close
  }
  // how a portrait looks once the element that killed it has taken it: [halfway, at the moment it breaks]
  const LOOK = {
    fire: ['sepia(1) saturate(6) hue-rotate(-18deg) brightness(.95)', 'grayscale(1) brightness(.2) contrast(1.5)'], bullet: ['sepia(1) saturate(4) brightness(.9)', 'grayscale(1) brightness(.26) contrast(1.4)'],
    ice: ['grayscale(1) sepia(1) hue-rotate(165deg) saturate(3) brightness(1.2)', 'grayscale(1) sepia(1) hue-rotate(165deg) saturate(3.4) brightness(1.55)'],
    lightning: ['grayscale(1) brightness(2.6) contrast(1.4)', 'grayscale(1) brightness(.34) contrast(1.7)'], poison: ['sepia(1) hue-rotate(48deg) saturate(4) brightness(.9)', 'sepia(1) hue-rotate(58deg) saturate(5) brightness(.5)'],
    shadow: ['sepia(1) hue-rotate(225deg) saturate(4) brightness(.8)', 'sepia(1) hue-rotate(225deg) saturate(5) brightness(.28)'], holy: ['brightness(2.2) sepia(.6)', 'brightness(3) sepia(.7)'],
    stone: ['grayscale(.7) brightness(.95)', 'grayscale(1) brightness(.62) contrast(1.15)']
  };
  // the pieces: wedges around an off-centre crack, each cut once across. Every piece is a clipped copy of the portrait
  const PIECES = (() => {
    const hub = [50, 44], rim = [[-6, -6], [34, -8], [74, -8], [108, 18], [108, 62], [84, 108], [44, 108], [-8, 96], [-8, 42]], cut = [0.52, 0.6, 0.46, 0.58, 0.5, 0.62, 0.48, 0.56, 0.5], out = [];
    const at = (i) => rim[i].map((v, k) => hub[k] + (v - hub[k]) * cut[i]);
    rim.forEach((a, i) => { const n = (i + 1) % rim.length, b = rim[n], p1 = at(i), p2 = at(n); out.push([p1, a, b, p2]); if (i % 3 === 0) { const m = (i + 2) % rim.length, q = (i + 3) % rim.length; out.push([hub, p1, p2, at(m), at(q)]); } });
    return out.map((pts) => ({ pts, clip: `polygon(${pts.map(([x, y]) => `${x}% ${y}%`).join(',')})`, x: pts.reduce((t, q) => t + q[0], 0) / pts.length - 50, y: pts.reduce((t, q) => t + q[1], 0) / pts.length - 44 }));
  })();
  const BREAK_MS = 400; // from the break to the last piece gone; VFX.deathPuff ends with it, and only then do the neighbours move
  // the portrait flies apart on the GPU layer: one small draw per death instead of 6 - 12 clipped, filtered copies of the unit
  function breakOnGpu(c, art, by) {
    const G = VFX.gl, p = centerOf(c); if (!G || !G.ok() || !art || !p) return false;
    const fist = by === 'fire' && V.strikeKind === 'roAsura'; if (fist) by = 'asura';
    const has = (n) => c.classList.contains(n), ok = G.breakPortrait(art, { x: p.x, y: p.y, k: parseFloat(getComputedStyle(c).scale) || 1, style: by, rim: has('golden') ? 'gold' : has('taunt') ? 'taunt' : has('is-location') ? 'loc' : 'plain', box: has('is-location'),
      pieces: PIECES, dur: BREAK_MS / 1000, heavy: by === 'shadow' ? -260 : by === 'poison' ? 240 : 420, push: fist ? 2.2 : by === 'ice' || !by ? 1.25 : 1 });
    if (ok) VFX.start(); return ok;
  }
  // without WebGL: clipped copies of the element
  let flying = 0; // clones on screen: many deaths at once use fewer pieces each
  function shatter(c, filter, by) {
    const box = document.createElement('div'); box.className = 'shatter'; box.style.cssText = c.style.cssText; box.style.filter = filter; box.style.animation = 'none';
    const few = V.COMPACT_ON || flying > 24, list = few ? PIECES.filter((_, i) => i % 2 === 0) : PIECES, body = c.cloneNode(true);
    body.querySelectorAll('.m-wind,.badge,.m-icons,.m-reborn,.m-elusive,.corpse-crack').forEach((e) => e.remove()); body.className = c.className.replace('corpse', 'piece'); body.removeAttribute('data-uid'); body.removeAttribute('data-kind');
    const heavy = by === 'shadow' ? -260 : by === 'poison' ? 240 : 420, push = by === 'ice' || !by ? 1.25 : 1, dur = BREAK_MS / V.SPEED;
    for (const q of list) {
      const e = body.cloneNode(true), a = Math.atan2(q.y, q.x) + (Math.random() - 0.5) * 0.5, v = (70 + Math.random() * 80) * push, dx = Math.cos(a) * v, dy = Math.sin(a) * v * 0.7 - 34, r = (Math.random() - 0.5) * 190, k = 0.5 + Math.random() * 0.25;
      e.style.cssText = `position:absolute;left:0;top:0;width:100%;height:100%;margin:0;transform:none;translate:none;rotate:none;scale:none;transition:none;animation:none;clip-path:${q.clip};transform-origin:${q.x + 50}% ${q.y + 44}%`;
      box.appendChild(e); const f = [0, 0.25, 0.5, 0.75, 1].map((t) => ({ transform: `translate(${dx * (1 - (1 - t) ** 2)}px,${dy * (1 - (1 - t) ** 2) + heavy * 0.42 * t * t}px) rotate(${r * t}deg) scale(${1 - (1 - k) * t})`, opacity: t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4 }));
      e.animate(f, { duration: dur, easing: 'linear', fill: 'forwards' });
    }
    flying += list.length; $('#corpseLayer').appendChild(box); setTimeout(() => { box.remove(); flying -= list.length; }, dur);
  }
  // ---------- row layout: hold, then glide ----------
  // Positions are layout positions inside the row (offsetLeft) plus the current translate, so a screen shake, a lunge or a
  // hover never leaks into them.
  const minions = () => stage.querySelectorAll('#board-0 .minion, #board-1 .minion');
  const slotOf = (el) => ({ x: el.offsetLeft, y: el.offsetTop });
  const slotPt = (el) => ({ x: el.parentElement.offsetLeft + el.offsetLeft + el.offsetWidth / 2, y: el.parentElement.offsetTop + el.offsetTop + el.offsetHeight / 2 }); // centre of a unit's slot, whatever it is doing right now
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
      // fill backwards: on a busy frame the browser may start the clock a moment later, and the minion would flash at its new slot
      const a = el.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0px 0px' }], { duration: 380 / V.SPEED, easing: 'cubic-bezier(.45,.05,.3,1)', fill: 'backwards' });
      glides.set(el, a); out.push(a.finished.catch(() => {}));
    }
    return Promise.all(out);
  }
  const releaseHold = () => (pins ? reflow(() => {}, true) : Promise.resolve());
  function clearCorpses() { for (const c of corpses.values()) c.remove(); corpses.clear(); pins = null; for (const el of minions()) el.style.translate = ''; }

  return { slotPt, corpses, ghostDeparted, killCorpse, applyHold, reflow, releaseHold, clearCorpses };
}

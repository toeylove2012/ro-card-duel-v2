// Phone landscape HUD: menu drawer, docked / expanded hand, giant Peek, mana tray, combat log sheet.
import { versionLabel } from '../../version.js';
import { checkForUpdate } from '../../pwa.js';
import { isTH, onLang } from '../i18n.js';
import { U } from './common.js';
import { painted } from '../../match/images.js';

// X: the stage context (see classic/stage.js); X.V holds the view state every part shares (scale, speed, compact mode, last render...)
// Broken art never stays a black box: an <img> that fails is retried once with a cache-bust (?_r=1, which also makes
// the service worker refetch and replace a bad cached copy), then falls back to the manifest's default art.
// Capture phase: 'error' does not bubble. Installed once on the document so the Hub / Collection are covered too.
// (Outside mountCompactHud: a listener for good must not hold on to the first match.)
function healArt(FB) {
  if (window.__roImgFix) return; window.__roImgFix = true;
  document.addEventListener('error', (ev) => {
    const im = ev.target; if (!im || im.tagName !== 'IMG') return;
    const src = im.getAttribute('src') || ''; if (!src || src.startsWith('data:')) return;
    if (!im.dataset.artRetry) { im.dataset.artRetry = '1'; im.src = src + (src.includes('?') ? '&' : '?') + '_r=1'; return; }
    if (!im.dataset.artFb && FB && !src.split('?')[0].endsWith(FB.split('?')[0])) { im.dataset.artFb = '1'; im.src = FB; return; }
    im.style.visibility = 'hidden'; // even the fallback failed (offline + uncached): show the frame's tint, not a black hole
  }, true);
}
export function mountCompactHud(X) {
  const { E, cards, manifest, $, CARD_H, CARD_W, CM, HS_HAND, S, deskMode, hidePreview, previewContent, renderHand, rootEl,
    setHandOpen, setLogToggleLabel, setTrayCost, sideCards, stage, syncLogState, V } = X;

  // ---------- compact (phone landscape) HUD ----------
  // #stage is scaled to ~0.42 on a 844x390 / 667x375 phone, which would shrink every control to ~20px.
  // In compact mode the controls move (the same DOM nodes, so every handler keeps working) into #hudLayer,
  // a viewport-sized layer outside the scaled stage: a ☰ drawer (sound, music, fullscreen, language,
  // element chart, combat log, home), quick 1x/AUTO toggles top-right, END TURN and the graveyards on the
  // right edge — all >= 44px. Hero Powers are counter-scaled inside the stage to stay >= 52px.
  const hudLayer = document.createElement('div'); hudLayer.id = 'hudLayer';
  hudLayer.innerHTML = `<div id="hudRail"></div><div id="hudInfo"></div>
    <div id="hudTR"><span id="hudQuick"></span><button id="hudMenuBtn" type="button" aria-haspopup="true" aria-expanded="false">&#9881;</button></div>
    <div id="hudMenu" role="menu"></div><div id="hudLog"></div><div id="hudGrave1" class="hud-grave"></div><div id="hudEnd"></div>
    <div id="hudGrave0" class="hud-grave"></div><div id="hudMem"></div><div id="hudMana" role="img"></div>`;
  rootEl.appendChild(hudLayer);
  const pvBig = document.createElement('div'); pvBig.id = 'pvBig'; pvBig.setAttribute('aria-hidden', 'true'); rootEl.appendChild(pvBig);
  const qView = document.createElement('div'); qView.id = 'questView'; rootEl.appendChild(qView);
  rootEl.addEventListener('pointerdown', (e) => { if ((pvBig.classList.contains('on') || qView.classList.contains('on')) && !e.target.closest('#stage')) hidePreview(); }, true);
  // phones: the element chart opens as a centred popover (inside the ⚙ drawer it was clipped by the scroll box)
  const elemPop = document.createElement('div'); elemPop.id = 'elemPop'; elemPop.setAttribute('role', 'dialog'); rootEl.appendChild(elemPop);
  function setElemPop(open) {
    if (!open) { elemPop.classList.remove('on'); elemPop.innerHTML = ''; return; }
    elemPop.innerHTML = `<div class="ep-box">${$('#elemChart').innerHTML}<div class="ep-hint">${U('Tap anywhere to close', 'แตะที่ใดก็ได้เพื่อปิด')}</div></div>`; elemPop.classList.add('on');
  }
  elemPop.addEventListener('click', (e) => { e.stopPropagation(); setElemPop(false); });
  const peekEl = document.createElement('div'); peekEl.id = 'handPeek'; peekEl.setAttribute('aria-hidden', 'true'); rootEl.appendChild(peekEl);
  const H$ = (sel) => hudLayer.querySelector(sel);
  const MENU_ITEMS = [['muteBtn', 'Sound', 'เสียงเอฟเฟกต์'], ['bgmBtn', 'Music', 'เพลง'], ['fsBtn', 'Fullscreen', 'เต็มจอ'], ['langBtn', 'Language', 'ภาษา'], ['elemWrap', 'Element chart', 'ผังธาตุ'], ['timerBtn', 'Turn timer', 'จับเวลาเทิร์น'], ['fpsBtn', 'Show FPS', 'แสดง FPS'], ['__log', 'Combat log (text)', 'บันทึกการต่อสู้ (ข้อความ)'], ['__update', 'Check for updates', 'ตรวจหาอัปเดต'], ['homeBtn', 'Main menu', 'เมนูหลัก']];
  for (const [id, en, th] of MENU_ITEMS) {
    const row = document.createElement('div'); row.className = 'hud-row'; row.dataset.for = id;
    const slot = id === '__log' ? '<button id="hudLogBtn" class="icon-btn" type="button" aria-label="Combat log">&#128220;</button>' : id === '__update' ? '<button id="hudUpdBtn" class="icon-btn" type="button" aria-label="Check for updates">&#10227;</button>' : '';
    row.innerHTML = `<span class="hud-slot">${slot}</span><span class="hud-lbl" data-en="${en}" data-th="${th}"></span>${id === '__update' ? `<small class="hud-ver">${versionLabel(true)}</small>` : ''}`;
    row.addEventListener('click', (e) => {
      if (id === '__log') { setMenu(false); setLogSheet(true); return; }
      if (id === '__update') { setMenu(false); checkForUpdate(); return; }
      if (id === 'elemWrap') { e.preventDefault(); e.stopPropagation(); setMenu(false); setElemPop(true); return; }
      if (!e.target.closest('button')) { const b = $('#' + id); const btn = b && (b.matches('button') ? b : b.querySelector('button')); if (btn) btn.click(); }
    });
    H$('#hudMenu').appendChild(row);
  }
  const syncHudLabels = () => { hudLayer.querySelectorAll('.hud-lbl').forEach((l) => { l.textContent = isTH() ? l.dataset.th : l.dataset.en; }); H$('#hudMenuBtn').title = U('Menu', 'เมนู'); H$('#hudMenuBtn').setAttribute('aria-label', U('Menu', 'เมนู')); };
  syncHudLabels(); const offHudLang = onLang(syncHudLabels);
  const marks = new Map();
  const park = (el, to) => { if (!el || marks.has(el)) return; const m = document.createComment('hud:' + el.id); el.parentNode.insertBefore(m, el); marks.set(el, m); to.appendChild(el); };
  const unpark = () => { for (const [el, m] of marks) { if (m.parentNode) m.parentNode.replaceChild(el, m); } marks.clear(); };
  const setMenu = (open) => { hudLayer.classList.toggle('menu-open', open); H$('#hudMenuBtn').setAttribute('aria-expanded', String(open)); };
  // the full text log is a sheet opened from the ⚙ menu (the board itself shows the History tiles)
  function setLogSheet(open) {
    hudLayer.classList.toggle('log-open', open);
    const lp = $('#logPanel'); if (!lp) return;
    lp.classList.toggle('collapsed', !open); setLogToggleLabel(); syncLogState();
    if (open) { if (V.lastG) X.renderLog(V.lastG); const ol = $('#log'); ol.scrollTop = ol.scrollHeight; }
  }
  H$('#hudMenuBtn').addEventListener('click', (e) => { e.stopPropagation(); setLogSheet(false); setMenu(!hudLayer.classList.contains('menu-open')); });
  rootEl.addEventListener('click', (e) => {
    if (hudLayer.classList.contains('menu-open') && !e.target.closest('#hudMenu,#hudMenuBtn')) setMenu(false);
    if (hudLayer.classList.contains('log-open') && !e.target.closest('#hudLog,#hudMenu')) setLogSheet(false);
  }, true);
  healArt(CM.fallbackArt());
  let opening = 0;
  // History tiles: hover (mouse) or tap / tap-hold (touch) opens the card; tapping anywhere else closes it
  rootEl.addEventListener('pointerdown', (e) => {
    const t = e.target.closest('.h-tile');
    for (const o of rootEl.querySelectorAll('.h-tile.open')) if (o !== t) o.classList.remove('open');
    if (!t) opening++; if (t) { hidePreview(); peekOff(); } // the History card is the only popover while it is open
    if (t && e.pointerType !== 'mouse') { if (t.classList.contains('open')) t.classList.remove('open'); else { const n = ++opening; painted(t, 160).then(() => { if (n === opening) t.classList.add('open'); }); } /* the whole card at once, not the frame after the picture */ S.noClickUntil = Date.now() + 300; }
  }, true);
  rootEl.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse' && e.target.closest && e.target.closest('.h-tile')) hidePreview(); }, true);
  let COMPACT = null;
  function syncReveal() {
    // desktop: ~2.1x card beside the History rail; phones: ~62% of the screen height, just right of the rail
    const k = V.COMPACT_ON ? (0.62 * window.innerHeight) / (CARD_H * V.SCALE) : 2.1;
    const left = V.COMPACT_ON ? Math.max(6, (62 - V.LEFT) / V.SCALE) : 84; // just right of the History rail
    rootEl.style.setProperty('--rv-k', k.toFixed(3)); rootEl.style.setProperty('--rv-left', left.toFixed(0) + 'px');
    rootEl.style.setProperty('--mk', (V.COMPACT_ON ? Math.min((0.55 * window.innerHeight) / (CARD_H * V.SCALE), 1330 / 4 / CARD_W) : 1).toFixed(3)); // Mulligan / Predict cards ~55% of the screen
    rootEl.style.setProperty('--hk', (V.COMPACT_ON ? (0.56 * window.innerHeight) / CARD_H : 1.5).toFixed(3)); // History pop card size
  }
  function applyCompact() {
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const want = window.innerHeight <= 520 || (coarse && V.SCALE < 0.75);
    // counter-scale factors (used by CSS): Hero Power >= 54px visually, graveyard/HUD sizes are in real px
    rootEl.style.setProperty('--pw-k', String(Math.max(1, 56 / (86 * V.SCALE))));
    if (want === COMPACT) { syncReveal(); if (COMPACT) { layoutCompactHand(); if (V.lastG) renderHand(V.lastG, V.lastSt || {}, V.lastActive); } return; }
    COMPACT = want; V.COMPACT_ON = want; rootEl.classList.toggle('compact', want); setMenu(false); setLogSheet(false); peekOff();
    if (want) {
      for (const [id] of MENU_ITEMS) if (id !== '__log') park($('#' + id), hudLayer.querySelector(`.hud-row[data-for="${id}"] .hud-slot`));
      park($('#turnInfo'), H$('#hudInfo')); park($('#speedBtn'), H$('#hudQuick')); park($('#autoBtn'), H$('#hudQuick'));
      park($('#logPanel'), H$('#hudLog')); park($('#historyBar'), H$('#hudRail'));
      park($('#grave-1'), H$('#hudGrave1')); park($('#grave-0'), H$('#hudGrave0'));
    } else {
      unpark();
      try { if (localStorage.getItem('ro_duel_log_open_v2') === '1') { $('#logPanel').classList.remove('collapsed'); setLogToggleLabel(); syncLogState(); if (V.lastG) X.renderLog(V.lastG); } } catch {}
    }
    syncReveal(); layoutCompactHand(); if (V.lastG) renderHand(V.lastG, V.lastSt || {}, V.lastActive);
  }
  // hide the HUD while a modal (mulligan, discover, game over, graveyard, Forge, Overlord drop) covers the board
  const syncModalOpen = () => { const on = !!($('#clsModal').firstChild || !$('#refineModal').classList.contains('hidden') || rootEl.querySelector('#mvpDrop')); rootEl.classList.toggle('modal-open', on); if (on) { hidePreview(); peekOff(); setElemPop(false); } };
  const modalObs = new MutationObserver(syncModalOpen);
  modalObs.observe($('#clsModal'), { childList: true }); modalObs.observe($('#refineModal'), { attributes: true, attributeFilter: ['class'] }); modalObs.observe(stage, { childList: true }); modalObs.observe(rootEl, { childList: true });
  // Phone hand, three states (stage.js + duel.js):
  //  A docked   — a small fan tucked into the bottom edge, right of the Hero Power; mana is one X/Y crystal
  //  B expanded — cards across the whole bottom edge, art + name showing, the board stays visible; the crystal slides open into the vertical mana tray on the right edge
  //  C peek     — touch-hold / slide over a card shows it at ~74% of the screen height and lights the crystals it costs
  // The stage is scaled to ~0.45 on a phone, so all of this is sized in real screen px.
  function layoutCompactHand() {
    const h = $('#hand'); if (!h) return;
    const open = h.classList.contains('expanded');
    rootEl.classList.toggle('hand-open', V.COMPACT_ON && open);
    H$('#hudMana').classList.toggle('open', V.COMPACT_ON && open);
    if (!V.COMPACT_ON) { h.style.transform = ''; V.HSPAN = 0; return; }
    const vw = window.innerWidth, vh = window.innerHeight, rx = (el) => (el && el.offsetParent !== null ? el.getBoundingClientRect() : null);
    // vertical tray: crystals fill the right column from the bottom up to just under END TURN (moved to the top while open)
    const gh = Math.max(14, Math.min(24, (vh - 6 - 112 - 40) / 10 - 4));
    H$('#hudMana').style.setProperty('--gh', gh.toFixed(1) + 'px');
    const f = open ? HS_HAND.open : HS_HAND.dock, unit = (f.w * vh) / CARD_W, k = unit / V.SCALE; // container px -> screen px = unit
    const topV = f.y * vh - (CARD_H * unit) / 2; // top of the middle card; the rest of the card runs off the bottom edge
    let left, right;
    if (open) { // edge to edge, between the notch side and the mana tray
      const tray = rx(H$('#hudMana')), rail = rx(H$('#hudRail')), safe = rail ? rail.left : 6;
      right = (tray ? tray.left : vw) - 8; left = Math.max(safe, 6); const half = Math.min(vw / 2 - left, right - vw / 2); // centred on the screen
      left = vw / 2 - half; right = vw / 2 + half;
    } else {
      const c = vw / 2 + f.cx * vh, half = (f.span * vh) / 2, pw = rx($('#power-0')); left = Math.max(c - half, pw ? pw.right + 6 : 0); right = Math.min(c + half, vw - 8);
      const col = rx(H$('#hudMana')); if (col) right = Math.min(right, col.left - 4);
    }
    const tilt = open ? 19 : 20; // tilted corners of the end cards stick out this many card units
    V.HSPAN = Math.max(CARD_W, (right - left) / unit - 2 * tilt);
    h.style.setProperty('--hspan', V.HSPAN.toFixed(0) + 'px');
    const tx = (left + tilt * unit - V.LEFT) / V.SCALE - 400, ty = (topV - V.TOP) / V.SCALE - 680; // #hand sits at stage (400, 680)
    h.style.transform = `translate(${tx}px,${ty}px) scale(${k})`;
  }
  // C: giant peek of the hand card under the finger (pointer-events: none, so the drag underneath keeps working)
  let peekIdx = -1;
  function peekAt(cx, cy) {
    if (!V.handOpen || !V.lastG || deskMode()) return false;
    const u = document.elementFromPoint(cx, cy), el = u && u.closest('#hand .card[data-hand]');
    if (!el) return peekIdx >= 0;
    const i = +el.dataset.hand; if (i === peekIdx && peekEl.classList.contains('on')) return true;
    const c = V.lastG.players[0].hand[i]; if (!c) return false;
    peekIdx = i; X.sfx && X.sfx.hover && X.sfx.hover();
    const vw = window.innerWidth, vh = window.innerHeight, hgt = 0.74 * vh, k = hgt / CARD_H, w = CARD_W * k, r = el.getBoundingClientRect();
    const pc = previewContent(V.lastG, el), side = pc && pc.d ? sideCards(pc.d) : [], ks = k * 0.6;
    peekEl.innerHTML = `<div class="pk-card" style="--pk:${k.toFixed(3)};width:${w.toFixed(0)}px;height:${hgt.toFixed(0)}px"><div class="${el.className.replace(/\b(selected|dragging)\b/g, '')}">${el.innerHTML}</div></div>` +
      (side.length || (pc && pc.tips) ? `<div class="pk-aside">${side.slice(0, 1).map((x) => `<div class="pb-card pb-side" style="--pk:${ks.toFixed(3)};width:${(CARD_W * ks).toFixed(0)}px;height:${(CARD_H * ks).toFixed(0)}px"><div class="pv-ghost-tag">${x.tag}</div>${x.html}</div>`).join('')}${pc && pc.tips ? `<div class="peek-tips">${pc.tips}</div>` : ''}</div>` : '');
    peekEl.classList.add('on');
    // nothing beside the card is cut off: notes too tall for the phone are set smaller
    const notes = peekEl.querySelector('.peek-tips'); if (notes && notes.offsetHeight > vh - 16) { notes.classList.add('full'); if (notes.offsetHeight > vh - 16) notes.style.zoom = ((vh - 16) / notes.offsetHeight).toFixed(3); }
    // the group [card][notes] (or [notes][card]) stays between the History rail and the mana column
    const aside = peekEl.querySelector('.pk-aside'), aw = aside ? aside.offsetWidth : 0, GAPX = 10, L = 52, Rb = vw - 66;
    const right = r.left + r.width / 2 < vw / 2, total = w + (aw ? GAPX + aw : 0);
    let gl = (right ? r.left + r.width / 2 - w / 2 : r.left + r.width / 2 - w / 2 - (aw ? aw + GAPX : 0));
    gl = Math.max(L, Math.min(Rb - total, gl));
    const cardL = right || !aw ? gl : gl + aw + GAPX, top = Math.max(8 + 16 * k, vh - hgt - 4 - 15 * k); // the numbers hang below the card
    const pkc = peekEl.querySelector('.pk-card'); pkc.style.left = cardL + 'px'; pkc.style.top = top + 'px';
    if (aside) { aside.style.left = (right ? cardL + w + GAPX : gl) + 'px'; aside.style.top = Math.max(8, Math.min(vh - aside.offsetHeight - 8, top)) + 'px'; }

    const playable = V.lastActive && !(V.lastSt && V.lastSt.mode) && E.canPlay(V.lastG, 0, i);
    const cost = Math.max(0, E.effectiveCost(V.lastG, 0, c)); peekEl.dataset.cost = String(cost); peekEl.dataset.playable = playable ? '1' : '0';
    setTrayCost(playable ? cost : 0);
    return true;
  }
  function peekOff() { peekIdx = -1; peekEl.classList.remove('on'); peekEl.innerHTML = ''; setTrayCost(0); }
  applyCompact(); window.addEventListener('resize', applyCompact);
  const onHandMode = () => { const was = V.handOpen; setHandOpen(was); if (V.lastG) renderHand(V.lastG, V.lastSt || {}, V.lastActive); };
  window.addEventListener('resize', onHandMode);
  function destroyHud() { window.removeEventListener('resize', onHandMode); window.removeEventListener('resize', applyCompact); offHudLang(); modalObs.disconnect(); }

  return { setLogSheet, layoutCompactHand, peekAt, peekOff, peeked: () => peekIdx, destroyHud };
}

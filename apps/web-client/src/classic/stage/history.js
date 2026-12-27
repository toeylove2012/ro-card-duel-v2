// History tiles on the left rail ([actor] -> [target]) and the big card shown when the enemy plays something.
import * as H from '../helpers.js';
import { isTH, thCardText } from '../i18n.js';
import { U } from './common.js';
import { preloadImages, isReady, painted } from '../../match/images.js';

// X: the stage context (see classic/stage.js); X.V holds the view state every part shares (scale, speed, compact mode, last render...)
export function mountHistory(X) {
  const { E, cards, $, cardBox, cardInner, portraitOf } = X;

  // ---------- combat history tiles (Hearthstone / Classic side strip) ----------
  const HISTORY = [];
  const HKIND_ICO = { attack: '&#9876;', weapon: '&#128481;', secret: '?', secret_trigger: '&#9889;', power: '&#9733;', location: '&#127963;', spell: '&#10022;', minion: '&#10022;' };
  function pushHistory(h) { HISTORY.unshift(h); if (HISTORY.length > 8) HISTORY.pop(); renderHistory(); return h; }
  const tiles = new WeakMap(); // entry -> { html, el }: a hit changes one tile, the other seven (two full cards each) stay as they are
  function renderHistory() {
    const bar = $('#historyBar'), els = HISTORY.map((h) => {
      const rows = [h.detail, h.dmg ? `<span class="h-pop-dmg">${U('Total damage', 'ดาเมจรวม')}: ${h.dmg}</span>` : '', h.heal ? `<span class="h-pop-heal">${U('Healed', 'ฟื้นฟู')}: ${h.heal}</span>` : '',
        h.kills && h.kills.length ? `&#9760; ${U('Destroyed', 'ทำลาย')}: <b>${h.kills.join(', ')}</b>` : ''].filter(Boolean);
      let card = h.card ? `<div class="h-card">${cardBox(h.card, h.card.type === 'power' ? {} : { cost: h.card.cost })}</div>` : '';
      if (h.tgt) { // Hearthstone pair: [actor] -> [target] with the damage it took and a red X when it died
        const actor = h.card ? cardBox(h.card, h.card.type === 'power' ? {} : { cost: h.card.cost }) : `<div class="h-hero"><img src="${h.img}" alt=""><span>${h.title}</span></div>`;
        const tgt = h.tgt.card ? cardBox(h.tgt.card, { cost: h.tgt.card.cost }) : `<div class="h-hero"><img src="${h.tgt.img}" alt=""><span>${h.tgt.name}</span></div>`;
        const marks = (h.tgtDmg ? `<b class="h-dmg">-${h.tgtDmg}</b>` : '') + (h.tgtHeal ? `<b class="h-dmg heal">+${h.tgtHeal}</b>` : '') + (h.tgtKilled ? '<i class="h-x"></i>' : '');
        card = `<div class="h-pair"><div class="h-card pair">${actor}</div><div class="h-arrow">&#10148;</div><div class="h-card pair tgt">${tgt}${marks}</div></div>`;
      }
      const html = `<div class="h-tile ${h.owner === 1 ? 'foe' : ''}${h.kind === 'secret_trigger' ? ' secret-trig' : ''}"><div class="h-img"><img src="${h.img}" alt=""></div><div class="h-ico">${HKIND_ICO[h.kind] || '&#10022;'}</div>` +
        `<div class="h-pop${card ? ' has-card' : ''}${h.tgt ? ' has-pair' : ''}">${card}<div class="h-info"><div class="h-pop-title"><span>${h.title}</span><span>${h.owner === 0 ? U('YOU', 'คุณ') : U('FOE', 'ศัตรู')}</span></div>${rows.map((r) => `<div class="h-pop-row">${r}</div>`).join('')}</div></div></div>`;
      const t = tiles.get(h); if (t && t.html === html) return t.el;
      const box = document.createElement('template'); box.innerHTML = html; const el = box.content.firstElementChild; tiles.set(h, { html, el }); return el;
    });
    if (els.length !== bar.children.length || els.some((e, i) => bar.children[i] !== e)) bar.replaceChildren(...els);
  }
  const refLabel = (g, ref, snap) => {
    if (!ref) return '';
    if (ref.kind === 'hero') return g.players[ref.side].name;
    const f = E.findMinion(g, ref.uid); const id = f ? f.m.id : snap && snap[ref.uid] && snap[ref.uid].id;
    return id && cards[id] ? cards[id].name : '?';
  };
  // what an action was aimed at, kept on the History entry (minion card, or hero portrait + name)
  const tgtOf = (g, ref, snap) => {
    if (!ref) return null;
    if (ref.kind === 'hero') return { ref, img: portraitOf(g.players[ref.side].heroId), name: g.players[ref.side].name };
    const f = E.findMinion(g, ref.uid), id = f ? f.m.id : snap && snap[ref.uid] && snap[ref.uid].id;
    return id && cards[id] ? { ref, card: cards[id], name: cards[id].name } : null;
  };
  const sameRef = (a, b) => !!(a && b && a.kind === b.kind && (a.kind === 'hero' ? a.side === b.side : a.uid === b.uid));
  const cardTextOf = (d) => (isTH() && d.textTH ? d.textTH : thCardText(d.text || '')); // rewritten TH text wins over auto-translation
  const HIDDEN_SECRET = { name: 'Secret Trap', type: 'spell', isSecret: true, cost: '?', artKey: 'art_trap_bomb', text: 'Hidden enemy trap!', art: { icon: 'seed', c1: '#86ffae', c2: '#0d3a1e' } };

  // Enemy plays: a big readable card on the LEFT side for ~1.4s (size set by --rv-k / --rv-left, see syncReveal)
  // It never shows half a card: while its picture or its frame is on the way it lies face down, and turns over when both are there. Then the whole
  // card is painted once, unseen (.ready), and only then it comes in: a phone that had dropped the frame from its memory showed the art first
  let revealNo = 0;
  async function showReveal(d) {
    const r = $('#reveal'), me = ++revealNo, need = X.face(d), missing = () => need.filter((u) => !isReady(u)); let late = false;
    if (missing().length) {
      const job = preloadImages(missing(), 8000, true); await Promise.race([job, new Promise((ok) => setTimeout(ok, 90))]); if (me !== revealNo) return;
      if (missing().length) { late = true; r.innerHTML = `<div class="rv-back"><img src="${X.asset('/assets/cardback_stair.webp')}" alt="" decoding="sync"></div>`; r.className = 'wait'; await job; if (me !== revealNo) return; }
    }
    const el = document.createElement('div'); el.className = `card is-${d.type}${d.isSecret ? ' is-secret' : ''} cls-${H.cardClassOf(d)}${H.skinClass(d)}`; el.innerHTML = cardInner(d, d.type === 'power' ? { syncArt: true } : { cost: d.cost, syncArt: true });
    if (late) { el.classList.add('under'); r.append(el); } else { r.replaceChildren(el); r.className = 'ready'; }
    await painted(el); await Promise.race([new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))), new Promise((ok) => setTimeout(ok, 120))]); if (me !== revealNo) return;
    el.classList.remove('under'); if (late) r.replaceChildren(el); r.className = ''; X.again(r, 'show', ...(late ? ['turned'] : []));
  }

  return { pushHistory, renderHistory, refLabel, tgtOf, sameRef, cardTextOf, HIDDEN_SECRET, showReveal };
}

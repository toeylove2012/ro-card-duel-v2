// Shared Hearthstone-style card markup + frame CSS.
// The duel stage (hand, Mulligan, tooltips) and the meta screens (Collection, Inspect, Open Packs)
// draw cards with the same HTML and the same frame CSS, so a card looks identical everywhere.
import * as H from './helpers.js';
import { isTH, thCardText, TRIBE_TH, ELEM_LABEL_TH } from './i18n.js';
import { keepWords, liveText } from './cardText.js';
import classicCss from './classic.css?raw';
import frameCss from './cardFrame.css?raw';
import { isReady } from '../match/images.js';
import { skinOf, skinClass, skinFilm, skinLayers, skinName, skinPips } from './cardSkin.js';

const U = (e, t) => (isTH() ? t : e);
export const CARD_W = 138, CARD_H = 194;
// Card name on the curved ribbon: SVG <textPath> on a gentle arc, shrunk to fit long names (EN + Thai)
// one shared arc for every name on the page: a new id per card made each redraw look like a changed card
function nameArc() {
  if (typeof document === 'undefined' || document.getElementById('roNameArc')) return;
  const s = document.createElement('div'); s.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden'; s.setAttribute('aria-hidden', 'true');
  s.innerHTML = '<svg width="0" height="0"><path id="roNameArc" d="M6,19.5 Q72,10.5 138,19.5" fill="none"/></svg>'; document.body.appendChild(s);
}
const escXml = (s) => String(s ?? '').replace(/&(?!(amp|lt|gt|quot|#\d+);)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export function nameRibbonSVG(name) {
  nameArc(); const plain = String(name).replace(/&[a-z#0-9]+;/gi, 'x');
  const thai = /[\u0E00-\u0E7F]/.test(plain), cw = thai ? 0.5 : 0.56, room = 118; // usable arc length in viewBox units
  const fs = Math.max(7, Math.min(11.2, room / Math.max(1, plain.length * cw)));
  const fit = plain.length * cw * fs > room ? ` textLength="${room}" lengthAdjust="spacingAndGlyphs"` : '';
  return `<svg class="c-name-svg" viewBox="0 0 144 27" aria-hidden="true">` +
    `<text font-size="${fs.toFixed(2)}"><textPath href="#roNameArc" startOffset="50%" text-anchor="middle"${fit}>${escXml(name)}</textPath></text></svg>`;
}
export { frameCss };

// bottom type plate text (Tribe / Spell school / Weapon / Location / Hero / Quest / Secret)
export function typeLabel(d) {
  if (d.type === 'minion') { const tr = H.tribeOf(d); return tr ? (isTH() ? TRIBE_TH[tr] || tr : tr) : U('Minion', 'มินเนี่ยน'); }
  if (d.isSecret) return U('Secret', 'กับดักลับ');
  if (d.type === 'spell') return U('Spell', 'เวทมนตร์');
  if (d.type === 'weapon') return U('Weapon', 'อาวุธ');
  if (d.type === 'location') return U('Location', 'สถานที่');
  if (d.type === 'hero') return U('Job Card', 'การ์ดอาชีพ');
  if (d.type === 'quest') return U('Job Quest', 'เควสต์อาชีพ');
  return '';
}

// Golden-card atmosphere inside the art frame (shown only on .golden cards): by element, else keyword, else gold stardust
export function fxKind(d, elem) {
  if (elem === 'fire') return 'fire';
  if (elem === 'water') return 'ice';
  if (elem === 'wind') return 'wind';
  if (elem === 'holy') return 'holy';
  if (elem === 'shadow' || d.poisonous || /poison/i.test(d.text || '')) return 'mist';
  return 'stars';
}
export function makeCardMarkup({ elementOf, manifest, asset }) {
  const CA = manifest.CARD_ARTS, PO = manifest.PORTRAITS;
  const artUrl = (k) => (CA[k] ? asset(CA[k]) : '');
  function cardArtImg(d) {
    if (d.type === 'hero' && d.heroKey) return CA[d.heroKey] ? asset(CA[d.heroKey]) : asset(PO[d.heroKey] || PO.swordsman);
    if (d.artKey && CA[d.artKey]) return asset(CA[d.artKey]);
    if (d.artKey && PO[d.artKey]) return asset(PO[d.artKey]); // a skill of an advanced job shows whoever uses it
    if (d.artKey && d.art) return H.iconArt(d); // no picture yet
    const st = H.vfxStyleOf(d);
    const k = { fire: 'fire', ice: 'ice', lightning: 'lightning', poison: 'poison', arrow: 'spell_arrow_trap', holy: 'holy', heal: 'holy', bullet: 'gun', shadow: 'spell_shuriken' }[st] || 'knight';
    return artUrl(k) || artUrl('knight');
  }
  const cardSrc = (d) => { const f = skinFilm(d); return f ? asset(f.still) : cardArtImg(d); }; // the picture a whole card shows
  const fallbackArt = () => artUrl('knight') || asset(PO.swordsman || '');
  const dArt = (d) => d.art || { icon: 'sprite', c1: '#ffe49c', c2: '#3a2810' };
  function cardInner(d, o = {}) {
    const refLv = o.refine ?? (d.type === 'weapon' ? 0 : (d.refine || 0));
    const atk = o.atk ?? ((d.atk || 0) + (o.bonusAtk || 0)), hp = o.hp ?? ((d.hp || 0) + (o.bonusHp || 0));
    const dur = o.durability ?? ((d.durability ?? 2) + (o.bonusDur || 0));
    const dispName = (d.type === 'weapon' && refLv > 0) ? `+${refLv} ${d.name}` : d.name;
    const rar = H.rarityOf(d), elem = elementOf ? elementOf(d) : d.elem, art = dArt(d);
    const dispCost = o.cost !== undefined ? o.cost : d.cost;
    const txt = isTH() && d.textTH ? d.textTH : thCardText(d.text || '');
    const plainLen = String(txt).replace(/<[^>]+>/g, '').replace(/&[a-z#0-9]+;/gi, ' ').length + (d.type === 'weapon' && d.weaponLv ? 8 : 0);
    // every card fits 4 lines: the default size holds 3, so 4-line texts step down a size
    const fit = plainLen > 140 ? ' xl' : plainLen > 66 ? ' lg' : plainLen > 44 ? ' md' : plainLen < 30 ? ' sh' : '';
    const skin = skinOf(d), film = skinFilm(d), src = cardSrc(d);
    let s = (skin ? skinLayers(asset, skin) : '') + H.costGem(dispCost) + (d.forge ? `<i class="c-forge" title="${U('Forge', 'หลอม')}"><svg viewBox="0 0 32 32"><path d="M4 9h22c0 5-4 7-8 7v4c3 1 5 2 6 5H8c1-3 3-4 6-5v-4C8 16 5 13 4 9z"/></svg></i>` : '') + (rar === 'legend' && d.type !== 'power' ? H.LEGEND_DRAGON_SVG : '') +
      `<div class="c-art"><img src="${src}" alt="" draggable="false"${film ? ` data-film="${asset(film.film)}"` : ''}${o.syncArt || isReady(src) ? ' decoding="sync"' : ''}><div class="art-tint" style="background:${H.artBG(art)}"></div><i class="c-fx fx-${fxKind(d, elem)}" aria-hidden="true"></i></div>${H.elemPipHTML(elem)}` +
      `<div class="c-name" title="${escXml(dispName)}"><span class="c-name-txt">${dispName}</span>${skin ? skinName(dispName, escXml) : nameRibbonSVG(dispName)}</div>${d.type !== 'power' ? `<div class="c-gem ${rar}" title="${H.rarityLabel(rar)}"></div>` : ''}` +
      `<div class="c-text${fit}"><span>${d.type === 'weapon' && d.weaponLv ? U('<b>Forge</b><br>', '<b>ตีบวก</b><br>') : ''}${keepWords(liveText(skin && d.titan ? String(txt).replace(/\.(<\/b>)?$/, '$1') : txt, o.nums))}</span>${skin && d.titan ? skinPips() : ''}</div>`;
    if (d.type === 'minion') s += H.badge('atk', atk, atk > d.atk ? 'buffed' : '') + H.badge('hp', hp, hp > d.hp ? 'buffed' : '');
    else if (d.type === 'weapon') s += H.badge('atk', atk, atk > d.atk ? 'buffed' : '') + H.badge('dur', dur, dur > (d.durability ?? 2) ? 'buffed' : '');
    else if (d.type === 'location') s += H.badge('dur', o.durability ?? d.durability ?? 3, '');
    if (d.type === 'power') s += `<div class="c-tribe t-power">${U('Hero Power', 'สกิลฮีโร่')}</div>`;
    else {
      const lbl = typeLabel(d);
      // Spell (and Secret) plate = its element name; no element -> no plate. Weapons have no plate at all.
      if (d.type === 'spell') { if (elem && H.ELEM_META[elem]) s += `<div class="c-school s-${elem}">${isTH() ? (ELEM_LABEL_TH[elem] || H.ELEM_META[elem].label) : H.ELEM_META[elem].label}</div>`; else if (skin) s += `<div class="c-tribe t-spell">${lbl}</div>`; }
      else if ((skin || d.type !== 'weapon') && lbl) s += `<div class="c-tribe t-${d.type}">${lbl}</div>`;
    }
    return s;
  }
  const cardClasses = (d, extra = '') => `card is-${d.type} cls-${H.cardClassOf(d)}${H.skinClass(d)}${H.rarityOf(d) === 'legend' ? ' is-legend' : ''}${d.isSecret ? ' is-secret' : ''}${extra ? ' ' + extra : ''}`;
  const cardHTML = (d, o = {}, extra = '', attrs = '') => `<div class="${cardClasses(d, extra)}" ${attrs}>${cardInner(d, o)}</div>`;
  return { cardArtImg, cardSrc, fallbackArt, cardInner, cardHTML, cardClasses };
}

// ---- meta screens: the stage's card CSS + the frame CSS, scoped under .rfx (outside the duel) ----
const KEEP = /\.card|\.c-[a-z]|\.badge|elem-pip/;
const SKIP = /#|\.minion|\.hero\b|\.power|\.mc\b|ghost|dragging|playable|selected|targetable|has-shield|\.pv|clsModal|\.h-tile|weapon-slot|combo|cond-glow|\.mull/;
function topLevelRules(css) {
  const out = []; let i = 0;
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  while (i < css.length) {
    const open = css.indexOf('{', i); if (open < 0) break;
    const sel = css.slice(i, open).trim();
    let depth = 1, j = open + 1;
    while (j < css.length && depth) { if (css[j] === '{') depth++; else if (css[j] === '}') depth--; j++; }
    out.push({ sel, body: css.slice(open + 1, j - 1) }); i = j;
  }
  return out;
}
export function scopeCardCss(css, scope) {
  const rules = topLevelRules(css), keep = [], anims = new Set(), frames = {};
  for (const r of rules) {
    if (r.sel.startsWith('@keyframes')) { frames[r.sel.split(/\s+/)[1]] = `${r.sel}{${r.body}}`; continue; }
    if (r.sel.startsWith('@')) continue;
    const parts = r.sel.split(',').map((p) => p.trim()).filter((p) => KEEP.test(p) && !SKIP.test(p));
    if (!parts.length) continue;
    keep.push(`${parts.map((p) => `${scope} ${p}`).join(',')}{${r.body}}`);
    for (const m of r.body.matchAll(/animation(?:-name)?\s*:\s*([^;}]+)/g)) for (const w of m[1].split(/[\s,]+/)) anims.add(w);
  }
  for (const a of anims) if (frames[a]) keep.push(frames[a]);
  return keep.join('\n');
}
export function ensureMetaCardCss() {
  if (document.getElementById('rf-card-css')) return;
  const st = document.createElement('style'); st.id = 'rf-card-css';
  const base = `.rfx{--gold:#e8c476;--gold2:#9c7432;--gold3:#fff0be;--ink:#f7efe0;--muted:#cbbba0;--quest:#ffd55a;
  display:block;position:relative;width:calc(${CARD_W}px * var(--z,1));height:calc(${CARD_H}px * var(--z,1));flex:none;font-family:system-ui,'Noto Sans Thai',sans-serif;line-height:normal;text-align:left;color:#f7efe0}
.rfx.rfx .card{position:absolute;left:0;top:0;width:138px;height:194px;transform:scale(var(--z,1));transform-origin:0 0;cursor:inherit;transition:none;box-sizing:border-box;overflow:visible;opacity:1}
.rfx.rfx .card *{box-sizing:border-box}
.rfx.rfx .card img{-webkit-user-drag:none;user-select:none;pointer-events:none;opacity:1}`;
  st.textContent = scopeCardCss(classicCss, '.rfx.rfx') + '\n' + scopeCardCss(frameCss, '.rfx.rfx') + '\n' + base;
  document.head.appendChild(st);
}

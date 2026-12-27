// The painted card frames (assets/frames): one blank frame per class with an open art window, one for the MVPs (black stone and
// lava) and the ornate gold one for every golden copy; sculpted badges hold the live numbers. The art sits BEHIND the frame.
// Class colours are baked by tools/bake_frames.py from the owner's blank frame. Geometry: a card is 138 x 194 units.
const CLASSES = ['swordsman', 'magician', 'archer', 'acolyte', 'thief', 'merchant', 'novice', 'taekwon', 'ninja', 'gunslinger', 'returner', 'limitless', 'curseking', 'shadowmonarch'];
// golden copies with a real animation instead of the living-art shader; still: its first picture, sharper than the small card art
// made by tools/make_golden_film.sh; only the ones on screen load and play (goldenCardShader.js)
const film = (n) => ({ still: `/assets/anim/${n}.webp`, film: `/assets/anim/${n}` });
const FILMS = { mvp_card_samurai: film('card_art_samurai_specter'), mvp_card_baphomet: film('card_art_baphomet') };
export const skinOf = (d) => (d && d.type ? (d.mvpDrop || d.mvpPower ? 'mvp' : CLASSES.includes(d.cardClass) ? d.cardClass : 'neutral') : null);
// a Hero Power as a card: in the frame of its Hero's class (a Knight's is the Swordsman's), a boss's in the Overlord frame
export function baseClass(heroId, heroes, quests) {
  for (const k of CLASSES) { const todo = [k], seen = new Set(); while (todo.length) { const h = todo.pop(); if (h === heroId) return k; if (!heroes[h] || seen.has(h)) continue; seen.add(h); for (const q of [heroes[h].startQuest, heroes[h].nextQuest].map((x) => quests[x]).filter(Boolean)) todo.push(...[q.evolveTo, ...(q.branches || []).map((b) => b.evolveTo)].filter(Boolean)); } }
  return 'neutral';
}
export const powerCard = (pw, heroId, g) => ({ ...pw, type: 'power', cardClass: baseClass(heroId, g.heroes, g.quests || {}), mvpPower: !!(g.heroes[heroId] || {}).boss });
export const skinClass = (d) => { const k = skinOf(d); return k ? ` f2 fr-${k}` : ''; };
export const skinFilm = (d) => (d && FILMS[d.id]) || null;

const url = (asset, p) => new URL(asset(p), document.baseURI).href;
let ready = false;
// once per page: the font (Bitter, OFL: the Latin letters and digits a card needs; Thai falls through) and the frame pictures as CSS variables
function setup(asset) {
  if (ready || typeof document === 'undefined') return; ready = true;
  if (typeof FontFace !== 'undefined') new FontFace('RO Card', `url(${url(asset, '/assets/fonts/bitter-card.woff')})`, { weight: '100 900', display: 'swap' }).load().then((f) => document.fonts.add(f)).catch(() => {});
  const v = (n) => `url('${url(asset, `/assets/frames/${n}.webp`)}')`, st = document.createElement('style'); st.id = 'roFrames';
  st.textContent = `:root{--f2-mana:${v('badge_mana')};--f2-atk:${v('badge_atk')};--f2-dur:${v('badge_dur')};--f2-armor:${v('badge_armor_plain')};--mf-hp:${v('mf_hp')};${['fire', 'water', 'wind', 'holy', 'shadow'].map((e) => `--mf-${e}:${v('mf_el_' + e)}`).join(';')}}`; document.head.appendChild(st);
  const s = document.createElement('div'); s.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden'; s.setAttribute('aria-hidden', 'true');
  s.innerHTML = '<svg width="0" height="0"><path id="roNameArc2" d="M16,120.6 Q69,107.8 122,120.6" fill="none"/></svg>'; document.body.appendChild(s);
}
export const loadSkin = setup; // the menus use the same font and pictures
export const frameUrl = (asset, k) => asset(`/assets/frames/frame_${k}.webp`);
// what every card is made of; pinned at start-up, so no card ever waits for its frame
export const skinImages = (asset) => [...['golden', 'neutral', ...CLASSES, 'mvp'].map((k) => frameUrl(asset, k)), ...['badge_mana', 'badge_atk', 'badge_dur', 'badge_armor_plain', 'mf_hp'].map((n) => asset(`/assets/frames/${n}.webp`))];
// <img decoding="sync">, not CSS backgrounds: the browser paints a big background a few frames after the card itself. `golden` is a class on the card, so both frames are there
const frameImg = (src, cls = '') => `<img class="f2-frame${cls}" src="${src}" alt="" draggable="false" decoding="sync">`;
export function skinLayers(asset, k) { setup(asset); return frameImg(frameUrl(asset, k)) + frameImg(frameUrl(asset, 'golden'), ' au') + '<i class="f2-gl a"></i><i class="f2-gl b"></i><i class="f2-gl c"></i><i class="f2-gl d"></i>'; }
// widths of the title font (Bitter 900, in 1/100 em), so a long title gets the biggest size that really fits its ribbon
const WIDE = { ' ': 16, '-': 44, "'": 27, ',': 26, '.': 25, ':': 25, '!': 31, '(': 32, ')': 32, '&': 66, I: 37, J: 35, M: 86, W: 102, f: 39, i: 33, j: 31, l: 33, m: 95, r: 49, s: 51, t: 42, w: 86, 1: 45 };
const widthOf = (t) => [...t].reduce((a, c) => a + (WIDE[c] || (/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/.test(c) ? 0 : c >= '\u0E00' && c <= '\u0E7F' ? 60 : c >= 'A' && c <= 'Z' ? 68 : 59)), 0) / 100;
export function skinName(name, esc) {
  const w = Math.max(1, widthOf(String(name).replace(/&amp;/gi, '&').replace(/&[a-z#0-9]+;/gi, 'x'))), room = w > 11 ? 103 : 98; // a long title may use the ribbon to its ends
  const fs = Math.max(6.9, Math.min(11.6, room / w)), squeeze = w * fs > room ? ` textLength="${room}" lengthAdjust="spacingAndGlyphs"` : '';
  return `<svg class="c-name-svg" viewBox="0 0 138 194" aria-hidden="true"><text font-size="${fs.toFixed(2)}"><textPath href="#roNameArc2" startOffset="50%" text-anchor="middle"${squeeze}>${esc(name)}</textPath></text></svg>`;
}
export const skinPips = () => '<i class="f2-pips" aria-hidden="true"><b></b><b></b><b></b></i>'; // a Colossus's three skills

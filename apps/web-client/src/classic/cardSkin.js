// The painted card frames (assets/frames): one blank frame per class with an open art window, one for the MVPs (black stone and
// lava) and the ornate gold one for every golden copy; sculpted badges hold the live numbers. The art sits BEHIND the frame.
// Class colours are baked by tools/bake_frames.py from the owner's blank frame. Geometry: a card is 138 x 194 units.
const CLASSES = ['swordsman', 'magician', 'archer', 'acolyte', 'thief', 'merchant', 'novice', 'taekwon', 'ninja', 'gunslinger', 'returner', 'limitless', 'curseking'];
// golden copies with a real animation instead of the living-art shader; still: its first picture, sharper than the small card art
// made by tools/make_golden_film.sh; only the ones on screen load and play (goldenCardShader.js)
const film = (n) => ({ still: `/assets/anim/${n}.webp`, film: `/assets/anim/${n}` });
const FILMS = { mvp_card_samurai: film('card_art_samurai_specter'), mvp_card_baphomet: film('card_art_baphomet') };
export const skinOf = (d) => (d && d.type && d.type !== 'power' ? (d.mvpDrop ? 'mvp' : CLASSES.includes(d.cardClass) ? d.cardClass : 'neutral') : null);
export const skinClass = (d) => { const k = skinOf(d); return k ? ` f2 fr-${k}` : ''; };
export const skinFilm = (d) => (d && FILMS[d.id]) || null;

const url = (asset, p) => new URL(asset(p), document.baseURI).href;
let ready = false;
// once per page: the font (Bitter, OFL: the Latin letters and digits a card needs; Thai falls through) and the frame pictures as CSS variables
function setup(asset) {
  if (ready || typeof document === 'undefined') return; ready = true;
  if (typeof FontFace !== 'undefined') new FontFace('RO Card', `url(${url(asset, '/assets/fonts/bitter-card.woff')})`, { weight: '100 900', display: 'swap' }).load().then((f) => document.fonts.add(f)).catch(() => {});
  const v = (n) => `url('${url(asset, `/assets/frames/${n}.webp`)}')`, st = document.createElement('style'); st.id = 'roFrames';
  st.textContent = `:root{--f2-gold:${v('frame_golden')};--f2-mana:${v('badge_mana')};--f2-atk:${v('badge_atk')};--f2-hp:${v('badge_hp')};--f2-dur:${v('badge_dur')}}` +
    [...CLASSES, 'neutral', 'mvp'].map((k) => `.card.fr-${k}{--fa:${v(`frame_${k}`)}}`).join(''); document.head.appendChild(st);
  const s = document.createElement('div'); s.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden'; s.setAttribute('aria-hidden', 'true');
  s.innerHTML = '<svg width="0" height="0"><path id="roNameArc2" d="M16,120.6 Q69,107.8 122,120.6" fill="none"/></svg>'; document.body.appendChild(s);
}
export const loadSkin = setup; // the menus use the same font and pictures
export function skinLayers(asset) { setup(asset); return '<i class="f2-frame" aria-hidden="true"></i><i class="f2-gl a"></i><i class="f2-gl b"></i><i class="f2-gl c"></i><i class="f2-gl d"></i>'; }
export function skinName(name, esc) {
  const plain = String(name).replace(/&[a-z#0-9]+;/gi, 'x'), thai = /[\u0E00-\u0E7F]/.test(plain), cw = thai ? 0.52 : 0.6, room = 98;
  const fs = Math.max(6.4, Math.min(11.6, room / Math.max(1, plain.length * cw))), squeeze = plain.length * cw * fs > room ? ` textLength="${room}" lengthAdjust="spacingAndGlyphs"` : '';
  return `<svg class="c-name-svg" viewBox="0 0 138 194" aria-hidden="true"><text font-size="${fs.toFixed(2)}"><textPath href="#roNameArc2" startOffset="50%" text-anchor="middle"${squeeze}>${esc(name)}</textPath></text></svg>`;
}
export const skinPips = () => '<i class="f2-pips" aria-hidden="true"><b></b><b></b><b></b></i>'; // a Titan's three skills

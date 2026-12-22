// The painted card frames (assets/cards2): a frame picture with blank sockets, the art as its own layer above it so a sword can
// break out over the frame, and live numbers / name / text on top. Geometry: 1 card unit = 10 px of the painting.
// frame: MVP = black stone and lava (golden copy: ornate gold). live: the golden copy's motion, see shaders/livingArt.js
const SKINS = {
  mvp_card_samurai: { frame: 'frame_mvp', gold: 'frame_mvp_gold', art: 'samurai_art', live: 'samurai' }
};
export const skinOf = (d) => (d && SKINS[d.id]) || null;
export const skinClass = (d) => (skinOf(d) ? ' f2' : '');

const url = (asset, f) => new URL(asset(`/assets/cards2/${f}.webp`), document.baseURI).href;
let fontReady = false;
function cardFont(asset) { // Bitter (OFL), the few Latin letters and digits a card needs; Thai falls through to the page font
  if (fontReady || typeof FontFace === 'undefined') return; fontReady = true;
  new FontFace('RO Card', `url(${new URL(asset('/assets/fonts/bitter-card.woff'), document.baseURI).href})`, { weight: '100 900', display: 'swap' }).load().then((f) => document.fonts.add(f)).catch(() => {});
}
function arc() {
  if (document.getElementById('roNameArc2')) return;
  const s = document.createElement('div'); s.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden'; s.setAttribute('aria-hidden', 'true');
  s.innerHTML = '<svg width="0" height="0"><path id="roNameArc2" d="M17,120.4 Q69,110.4 121,120.4" fill="none"/></svg>'; document.body.appendChild(s);
}
export function skinLayers(k, asset) {
  cardFont(asset);
  return `<i class="f2-frame" style="--fa:url('${url(asset, k.frame)}');--fg:url('${url(asset, k.gold)}')" aria-hidden="true"></i><img class="f2-art" src="${url(asset, k.art)}" data-live="${k.live}" alt="" draggable="false">` +
    '<i class="f2-gl a"></i><i class="f2-gl b"></i><i class="f2-gl c"></i><i class="f2-gl d"></i>';
}
export function skinName(name, esc) {
  arc(); const plain = String(name).replace(/&[a-z#0-9]+;/gi, 'x'), thai = /[\u0E00-\u0E7F]/.test(plain), cw = thai ? 0.52 : 0.735, room = 96;
  const fs = Math.max(6.5, Math.min(12.5, room / Math.max(1, plain.length * cw))), squeeze = plain.length * cw * fs > room ? ` textLength="${room}" lengthAdjust="spacingAndGlyphs"` : '';
  return `<svg class="c-name-svg" viewBox="0 0 138 194" aria-hidden="true"><text font-size="${fs.toFixed(2)}"><textPath href="#roNameArc2" startOffset="50%" text-anchor="middle"${squeeze}>${esc(thai ? name : String(name).toUpperCase())}</textPath></text></svg>`;
}
export const skinPips = (k, asset) => `<i class="f2-pips" style="--pa:url('${url(asset, 'pips')}');--pg:url('${url(asset, 'pips_gold')}')" aria-hidden="true"></i>`;

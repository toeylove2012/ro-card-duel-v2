// High-resolution versions of small art, for the few places that show it across the whole screen (cut-ins, the Colossus film, the
// result screen). Made by tools/upscale_art.py into an hd/ folder next to the art, listed in assets-manifest.json "HD". Art without one is returned as is.
import manifest from '@shared/assets-manifest.json';

const HD = new Set(manifest.HD || []), warmed = new Map();
export const hd = (url) => { const i = (url || '').lastIndexOf('/'), f = (url || '').slice(i + 1); return HD.has(f) ? url.slice(0, i) + '/hd/' + f : url; };
export function warm(url) { // fetch and decode ahead of time (a Legendary or a Job Card in hand); resolves to a picture that is ready to paint
  const u = hd(url); if (!u) return Promise.resolve(null);
  if (!warmed.has(u)) {
    const im = new Image(); im.src = u; const p = im.decode().then(() => im).catch(() => { warmed.delete(u); return null; });
    warmed.set(u, p); if (warmed.size > 8) warmed.delete(warmed.keys().next().value); // decoded art is heavy: keep a few
  }
  return warmed.get(u);
}
// height of the face in the art (0 = top, 1 = bottom); almost every character has it near the top
const FACE = { neu_ktullanux: 0.36, mvp_card_gtb: 0.46, mvp_card_snake_lord: 0.5, mvp_card_turtle_gen: 0.36, mvp_card_beelzebub: 0.4, mvp_card_ifrit: 0.34, mvp_card_mistress: 0.33, mvp_card_naght: 0.33, rz_final_loop: 0.46 };
export const faceOf = (id) => FACE[id] || 0.29;

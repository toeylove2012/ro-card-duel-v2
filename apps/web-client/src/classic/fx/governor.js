// How sharp the effects canvas is, from the length of the frames while effects run. frame(ms) returns the factor (LOWEST .. 1).
// One long frame (a picture being decoded, a layout) says nothing about pixels; counting those left a phone at 40 % for the rest of its match, with
// sparks as big as bricks (26 Dec 2026). Four long frames in a row are a slow device. Never below LOWEST: it shows.
export const LOWEST = 0.6;
// The same for a film (stage/film.js): px per CSS px. It used to fall after two long frames, down to 0.42 (151 lines on a 720 line phone) and never came back:
// one picture being unpacked made the whole Fire Ball a mosaic (27 Dec 2026). Now ten of the last fourteen frames have to be slow, and it stops at FILM_LOWEST
export const FILM_LOWEST = 0.9;
export function createFilmGovernor(start, max) {
  let q = start, last = [], calm = 0, fell = false; const low = Math.min(start, FILM_LOWEST);
  return { q: () => q, fell: () => fell, frame(ms) {
    last.push(ms > 25); if (last.length > 14) last.shift(); calm = ms < 18.5 ? calm + 1 : 0;
    if (last.length === 14 && last.filter(Boolean).length >= 10 && q > low) { q = Math.max(low, q * 0.8); fell = true; last = []; } // slower phone: fewer pixels, same film
    else if (calm > 14 && q < max && !fell) { q = Math.min(max, q * 1.28); calm = 0; } // it runs freely: sharper
    return q;
  } };
}
export function createGovernor() {
  let q = 1, mean = 16, slow = 0, fast = 0, long = 0;
  return { frame(ms) {
    if (ms <= 48) long = 0; else if (++long < 4) return q;
    mean += (Math.min(60, ms) - mean) * 0.12;
    if (mean > 24) { fast = 0; if (++slow > 12 && q > LOWEST) { q = Math.max(LOWEST, q * 0.85); slow = 0; } }
    else if (mean < 18.5) { slow = Math.max(0, slow - 1); if (++fast > 90 && q < 1) { q = Math.min(1, q * 1.12); fast = 0; } } else fast = 0;
    return q;
  } };
}

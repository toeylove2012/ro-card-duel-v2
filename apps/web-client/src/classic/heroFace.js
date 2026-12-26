// How a hero's picture sits in its arch on the board (heroSlot.js): every face about the same size, eyes at the same height.
// FACE: where the face is in the square picture, in % of its side: [middle of the face, eye line, height of the head]. A new portrait needs a line here (a test checks).
export const FACE = {
  swordsman: [49, 30, 32], knight: [50, 30, 31], rune_knight: [50, 30, 31], crusader: [53, 30, 36], royal_guard: [49, 38, 38], magician: [52, 33, 33], wizard: [49, 30, 26], warlock: [51, 26, 35], sage: [52, 26, 31], sorcerer: [50, 27, 30],
  thief: [52, 27, 28], assassin: [51, 26, 28], guillotine_cross: [50, 26, 27], rogue: [52, 27, 30], shadow_chaser: [56, 37, 40], archer: [52, 27, 33], hunter: [46, 27, 35], ranger: [47, 27, 30], bard: [53, 25, 28], minstrel: [52, 26, 28],
  acolyte: [51, 29, 29], priest: [52, 28, 29], arch_bishop: [50, 28, 28], monk: [52, 28, 32], sura: [52, 35, 38], merchant: [53, 22, 28], blacksmith: [52, 22, 27], mechanic: [51, 26, 25], alchemist: [47, 27, 25], genetic: [51, 32, 39],
  novice: [49, 26, 29], super_novice: [52, 25, 27], taekwon: [52, 29, 29], star_gladiator: [52, 29, 29], star_emperor: [53, 29, 29], soul_linker: [50, 28, 25], soul_reaper: [51, 29, 37], ninja: [52, 30, 27], kagerou: [49, 28, 28], gunslinger: [53, 21, 26], rebellion: [50, 21, 26],
  returner: [48, 30, 38], limitless: [50, 29, 34], curseking: [50, 26, 33], shadowmonarch: [50, 28, 27],
  boss_eddga: [49, 32, 35], boss_gtb: [50, 40, 60], boss_mistress: [53, 21, 24], boss_maya: [50, 25, 24], boss_drake: [50, 26, 24], boss_moonlight: [51, 25, 24], boss_white_lady: [52, 22, 24], boss_turtle_gen: [45, 36, 40], boss_samurai: [53, 27, 24], boss_osiris: [51, 25, 27], boss_pharaoh: [46, 21, 30], boss_snake_lord: [55, 48, 42],
  boss_doppel: [48, 26, 24], boss_atroce: [60, 32, 34], boss_orc_hero: [52, 30, 32], boss_dark_lord: [49, 24, 25], boss_baphomet: [54, 26, 28], boss_hibram: [54, 30, 25], boss_ifrit: [47, 33, 42], boss_valkyrie: [55, 28, 24], boss_beelzebub: [53, 38, 42], boss_entweihen: [52, 25, 26], boss_naght: [53, 22, 24]
};
const HEAD = 42, EYE = 44, ZOOM = 1.6; // the head and the eye line in % of the opening's height
const mid = (v, a, b) => Math.min(b, Math.max(a, v)), r = (n) => +n.toFixed(2);
export function faceStyle(id, BOX = 0.95) { // BOX: the opening's width / height
  const [x, y, head] = FACE[id] || [50, 30, HEAD], z = mid(HEAD / head, 1, ZOOM), w = (z * 100) / BOX; // the picture's side: z x the frame's height
  return `width:${r(w)}%;height:${r(z * 100)}%;left:${r(mid(50 - (x / 100) * w, 100 - w, 0))}%;top:${r(mid(EYE - y * z, 100 - z * 100, 0))}%`;
}

// The heroes stand in the arches painted on the board: the picture fills the opening exactly, and the board's own gold rim is its frame.
// SLOT: the inner edge of the gold rim in stage units (1600 x 900), measured on each board picture: [left, right, tip of the arch, bottom], enemy first.
// A new or repainted board needs a line here (a test checks that every board has one).
export const SLOT = {
  board_aldermere: [[726, 875, 93, 252], [724, 876, 675, 844]],
  board_aldermere_pc: [[726, 875, 97, 252], [724, 876, 586, 756]],
  board_the_long_stair: [[723, 879, 74, 241], [724, 877, 671, 840]],
  board_the_long_stair_pc: [[722, 880, 79, 242], [724, 876, 584, 751]],
  board_candlewick_court: [[727, 876, 65, 236], [724, 876, 689, 858]],
  board_candlewick_court_pc: [[727, 877, 69, 236], [724, 876, 595, 782]]
};
const r = (n) => +n.toFixed(1);
// the arch as a path; origin: the opening's own top left corner. grow: that much wider on every side
export function arch(w, h, grow = 0) {
  const g = grow, m = w / 2, k = 85; // k: how far down the sides begin to bend
  return `M${-g} ${h + g}V${k}C${-g} ${40 - g} ${r(m * 0.33 - g * 0.8)} ${9 - g} ${r(m)} ${r(-g * 1.15)}C${r(m * 1.67 + g * 0.8)} ${9 - g} ${w + g} ${40 - g} ${w + g} ${k}V${h + g}Z`;
}
export const slotOf = (url, side) => { const key = (/(board_\w+)\.webp/.exec(url || '') || [])[1], [l, rt, t, b] = (SLOT[key] || SLOT.board_aldermere)[side === 1 ? 0 : 1]; return { x: l, y: t, w: rt - l, h: b - t }; };

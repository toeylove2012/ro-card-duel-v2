// Which 21:9 battlefield board a match uses (keys of assets-manifest.json BOARDS).
// Endless Tower (weekly run, practice or a tower boss from Choose Your Deck) > Lugunica (either side plays
// the Returner) > Prontera (every other duel). `override` is a QA hook (localStorage ro_qa_board).
export const BOARD_KEYS = ['prontera', 'endless_tower', 'lugunica'];
export function pickBoard({ tower = false, returner = false, override = null } = {}) {
  if (override && BOARD_KEYS.includes(override)) return override;
  return tower ? 'endless_tower' : returner ? 'lugunica' : 'prontera';
}
// Large screens with a mouse play the PC layout: the hand at the bottom centre and your Hero above it. Its boards are the same
// paintings with the lower arch higher up (tools/make_pc_boards.py). Phones and tablets keep theirs.
export const deskMode = () => !((window.matchMedia && matchMedia('(pointer:coarse)').matches) || window.innerWidth <= 1000 || window.innerHeight <= 560);
export const boardUrl = (manifest, key) => (deskMode() && manifest.BOARDS_PC && manifest.BOARDS_PC[key]) || manifest.BOARDS[key] || manifest.BOARDS.prontera;

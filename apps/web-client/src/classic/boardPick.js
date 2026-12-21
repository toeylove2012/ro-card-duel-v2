// Which 21:9 battlefield board a match uses (keys of assets-manifest.json BOARDS).
// Endless Tower (weekly run, practice or a tower boss from Choose Your Deck) > Lugunica (either side plays
// the Returner) > Prontera (every other duel). `override` is a QA hook (localStorage ro_qa_board).
export const BOARD_KEYS = ['prontera', 'endless_tower', 'lugunica'];
export function pickBoard({ tower = false, returner = false, override = null } = {}) {
  if (override && BOARD_KEYS.includes(override)) return override;
  return tower ? 'endless_tower' : returner ? 'lugunica' : 'prontera';
}

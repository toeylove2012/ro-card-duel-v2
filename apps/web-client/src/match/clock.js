// The turn clock, apart from the screen so that it can be tested. It runs while you think, also behind Discover, the Forge and the Graveyard (GEMINI.md §2);
// it is held only while the board plays an action and takes no input.
export const newClock = () => ({ at: 0, part: 0 });
/** 'run' | 'held' | 'off' */
export function clockState({ g, st }) {
  if (!st.timer || g.over || g.active !== 0 || st.busy || st.mull || st.intro) return 'off';
  return st.pendingFx ? 'held' : 'run';
}
/** Whole seconds that went by since the last step. A sleeping tab gives at most one second per step. */
export function clockStep(c, now, state) {
  const dt = Math.min(1000, Math.max(0, now - c.at)); c.at = now; if (state === 'off') { c.part = 0; return 0; } if (state !== 'run') return 0;
  c.part += dt; const n = Math.floor(c.part / 1000); c.part -= n * 1000; return n;
}

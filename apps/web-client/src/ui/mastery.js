// Hero mastery: GOLDEN_HERO_WINS wins with a class = Golden Hero + Golden Hero Power (the only mastery reward).
// ?preview=golden shows every class as a Golden Hero; read from the URL only, never written to localStorage.
import { GAME_RULES } from '@engine/rules.js';
export const PREVIEW = (() => { try { return new URLSearchParams(window.location.search).get('preview') === 'golden' ? 'golden' : null; } catch { return null; } })();
export const heroMastery = (w) => (PREVIEW ? { golden: true, preview: true } : { golden: (w || 0) >= GAME_RULES.GOLDEN_HERO_WINS });

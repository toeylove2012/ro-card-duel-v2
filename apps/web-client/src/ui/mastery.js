// Hero mastery (Golden Hero at GOLDEN_HERO_WINS, RO Lv.99 Aura at AURA99_HERO_WINS) + the owner's URL preview.
// ?preview=golden -> every class shows Golden Hero + Golden Hero Power; ?preview=aura99 -> also the Lv.99 Aura.
// Preview is read from the URL only and is never written to localStorage (classWins stay untouched).
import { GAME_RULES } from '@engine/rules.js';
export const PREVIEW = (() => { try { const v = new URLSearchParams(window.location.search).get('preview'); return v === 'golden' || v === 'aura99' ? v : null; } catch { return null; } })();
export const heroMastery = (w) => (PREVIEW ? { golden: true, aura: PREVIEW === 'aura99', preview: true }
  : { golden: (w || 0) >= GAME_RULES.GOLDEN_HERO_WINS, aura: (w || 0) >= GAME_RULES.AURA99_HERO_WINS });

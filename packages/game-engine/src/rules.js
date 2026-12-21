// Core RO x Hearthstone Pure Rules (Zero DOM dependencies)
export const GAME_RULES = {
  DECK_SIZE: 30,
  MAX_HAND: 10,
  MAX_BOARD: 7,
  MAX_MANA: 10,
  TURN_SECONDS: 60, // SSOT for turn fuse timer (web-client imports this)
  ARMOR_COUNTS_AS_DAMAGE_DEALT: true, // Hearthstone original rule
  TURN_TIMER_PAUSES_ON_GRAVEYARD: false, // User-locked rule
  PHASE2_HP_THRESHOLD: 0.5, // Endless Tower MVP Boss triggers Phase 2 at <= 50% HP
  JOB_CARD_COST: 2, // Mana to play the job card earned from an RO Job Quest (game-balance value, not RO data)
  GOLDEN_HERO_WINS: 25, // Hero Mastery: wins with a class to unlock its Golden Hero + Golden Hero Power (the only mastery reward)
  // Returner (RE:ZERO, Balanced Draft 2.1)
  RETURNER_MEMORY_MAX: 5, // Memory hard cap
  FINAL_LOOP_BASE: 6, // Return by Death - Final Loop: 6 + 1 per Memory spent this game ...
  FINAL_LOOP_CAP: 16, // ... capped at 16 damage
  TOWER_RUN_COOLDOWN_DAYS: 7 // Endless Tower: one weekly run (climb until you lose), 7 days counted from the run's start
};

export const ELEMENT_ADVANTAGE = {
  fire: { strongVs: 'wind', weakVs: 'water' },
  water: { strongVs: 'fire', weakVs: 'wind' },
  wind: { strongVs: 'water', weakVs: 'fire' },
  holy: { strongVs: 'shadow', weakVs: null },
  shadow: { strongVs: 'holy', weakVs: null }
};

export function calcElementBonus(atkElem, defElem) {
  if (!atkElem || !defElem) return 0;
  const rule = ELEMENT_ADVANTAGE[atkElem];
  return rule && rule.strongVs === defElem ? 1 : 0;
}

export function shouldTriggerBossPhase2(bossHero, currentHp, alreadyTriggered) {
  if (!bossHero?.boss || alreadyTriggered) return false;
  return currentHp > 0 && currentHp <= Math.ceil(bossHero.bossHp * GAME_RULES.PHASE2_HP_THRESHOLD);
}

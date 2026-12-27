// Headless duel engine (no DOM): the public API. Data (cards / heroes / quests / kafra pools) is injected, so it runs in the
// browser, Node and the game server. The rules live in these parts:
//   state     constants, players, minions          turns    setup, mulligan, draw, turn flow
//   combat    damage, summons, deaths, winner      quests   RO job quests and job change
//   effects   one handler per card effect          actions  play / attack / power / Location / choices / Secrets
//   sl        Sung Jinwoo (Shadow Souls, Arise!, the shadow army)
//   jjk       Gojo (Six Eyes, Infinity, Purple) and Sukuna (Fingers, Fuga, Binding Vow, Shrine)
//   queries   costs, targets, what is playable     returner Memory, Predict and the Returner cards
//   ai        opponent AI and look-ahead AUTO      forge    weapon refine        preview  what-if copies
//   save      a running match as JSON and back
export { GAME_RULES } from './rules.js';
export { UNSUPPORTED, runEffect } from './effects.js';
export { elementOf, jobCardId, buildJobCards, sameRef, heroPower, findMinion, spellBonus } from './state.js';
export { createGame, draw, nextFatigue, startTurn, endTurn, mulligan, mulliganable } from './turns.js';
export { bleedMinion, BLEED, dealDamage, heal, silenceMinion, resolveDeaths, summonN } from './combat.js';
export { trackQuest } from './quests.js';
export { SOULS_MAX, isShadowMonarch, enemyDied, slReady } from './sl.js';
export { DOMAIN_CARD, domainTax } from './domain.js';
export { SIX_EYES_MAX, FINGERS_MAX, isLimitless, isCurseKing, isJjk, gainSixEyes, gainFingers, purpleReady, fugaReady, jjkReady, shrineDamage, isDamageSpell } from './jjk.js';
export { effectiveCost, targetSpec, validTargets, attackTargets, canPlay, needsTarget } from './queries.js';
export { playCard, powerUsable, usePower, minionCanAttack, canHeroAttack, minionTargets, attack, activateLocation, locationTargetSpec, resolvePending, titanSkills, titanBound, titanReady, useTitan, isOutcast } from './actions.js';
export { MEMORY_MAX, isReturner, memoryActive, memoryUpgradeActive, gainMemory, spendMemory, predict, aiPendingChoice } from './returner.js';
export { autoStep, aiStep, aiPlan, RZ_W, lookaheadChoose, returnerChoose, aiTurn, smartTurn } from './ai.js';
export { RO_REFINE_RATES, refineProfile, doRefine, FORGE_COST, canRefine, canForge, forgeCard } from './forge.js';
export { saveGame, loadGame } from './save.js';
export { previewCopy, previewLethal, previewAction, effectDamagePreview, liveNumbers } from './preview.js';

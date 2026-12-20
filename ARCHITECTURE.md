# RO Card Duel v2 — Master Architecture & Migration Roadmap

## Locked Project Rules
1. **RO Lore Accuracy:** Never guess RO monster/skill/card/floor mechanics — always verify against official RO databases first.
2. **Bilingual UI:** Default English (`en`) with 100% live Thai (`th`) toggle.
3. **Locked Gameplay Rules:** Hearthstone original Armor rule (counts as damage dealt for Lifesteal/Quests); Turn Timer does NOT pause on Graveyard; Weapon Forge via Hold-Drag only.

## 5-Phase Migration Plan
- **Phase 1 (DONE in this repo):** Extract SSOT data (283 cards, 23 ET bosses, 214 WebP assets), shared economy/drop-rate engine, GLSL Golden Card shader, Unified Store v2, Cloudflare Worker skeleton, and runnable Balance/Audit CLI.
- **Phase 2:** Port Hearthstone PC/Mobile Hub, Deck Builder + Arcane Dust craft/disenchant, and Endless Tower UI into `apps/web-client/src/ui/`.
- **Phase 3:** Wire PixiJS v8 + `goldenCardShader.js` across Open Packs, Collection, Hand, and Board for 60fps Animated Golden Cards.
- **Phase 4:** Connect `apps/game-server` (Cloudflare D1 / Supabase) for Auth, Cloud Save, Server-Authoritative 0.01% MVP Drop, and Endless Tower 101F Leaderboard.
- **Phase 5:** Port full turn/combat loop into `packages/game-engine`, wire `MatchRoom` Durable Object for real-time 1v1 PvP, and run full 10-class + 23-boss balance pass (target ~60% MVP Boss WR).

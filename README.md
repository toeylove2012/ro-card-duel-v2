# RO Card Duel v2 — Modular WebGL + PWA + Online PvP Monorepo

Phase 1 scaffold extracted directly from the live `ro-card-duel.html` prototype:
- **`packages/shared-data`**: 283 RO cards (including 23 Legendary Endless Tower MVP Cards), 10 playable classes, 23 ET MVPs, quests, Kafra pools, official Hearthstone drop rates & Pity Timers, Arcane Dust table, and normalized WebP asset manifest.
- **`packages/game-engine`**: Pure headless rules & deterministic seeded PRNG (zero DOM dependencies). `src/engine.js` is the public API and lists the parts (state, turns, combat, effects, quests, actions, queries, returner, ai, forge, preview). A new card effect = one handler in `effects.js`. `test/fuzz-lib.mjs` plays random and AI matches with invariant checks (used by `pnpm test` and `pnpm sim:verify`).
- **`apps/web-client`**: Vite + PWA manifest + Unified Versioned Store (`schemaVersion: 2`, auto-migrating v1 saves) + GLSL Animated Golden Card Fragment Shader + all 214 separated `.webp` assets under `public/assets/`. `src/match/` runs a duel (turns, input, Forge, modals, sound, image cache), `src/classic/stage.js` + `src/classic/stage/` draw it, `src/classic/fx/` is the WebGL effect layer (gl.js = particles and shader, recipes.js = every spell, blow and entrance; vfx.js = 2D fallback), `src/ui/` holds the menus. Browser QA: `qa/mobile-qa.mjs` (layout, touch) and `qa/duel-flow-qa.mjs` (real plays).
- **`apps/game-server`**: Cloudflare Workers + Durable Objects server-owned 1v1 matches (`src/match.js`: the engine validates every intent, each player gets a view without hidden cards) and server-owned economy (`src/vault.js`). Not deployed yet; the client still plays offline.
- **`apps/balance-cli`**: Runnable Node CLI verifying integrity and running 10,000-pack & 100,000-kill drop-rate audits.

## Quick Start
```bash
# 1. Verify extracted data, assets, and drop-rate math immediately (no install needed)
node apps/balance-cli/src/run-sim.mjs

# 2. Install workspace dependencies & run Vite dev client
pnpm install
pnpm dev:client

# 3. Run Cloudflare Workers local game server
pnpm dev:server
```

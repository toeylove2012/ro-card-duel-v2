# RO Card Duel v2 — Modular WebGL + PWA + Online PvP Monorepo

Phase 1 scaffold extracted directly from the live `ro-card-duel.html` prototype:
- **`packages/shared-data`**: 283 RO cards (including 23 Legendary Endless Tower MVP Cards), 10 playable classes, 23 ET MVPs, quests, Kafra pools, official Hearthstone drop rates & Pity Timers, Arcane Dust table, and normalized WebP asset manifest.
- **`packages/game-engine`**: Pure headless rules & deterministic seeded PRNG (zero DOM dependencies).
- **`apps/web-client`**: Vite + PWA manifest + Unified Versioned Store (`schemaVersion: 2`, auto-migrating v1 saves) + GLSL Animated Golden Card Fragment Shader + all 214 separated `.webp` assets under `public/assets/`.
- **`apps/game-server`**: Cloudflare Workers + Durable Objects server-authoritative pack RNG, 0.01% MVP drop roll, and 1v1 PvP WebSocket room skeleton.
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

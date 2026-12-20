import { rollHearthstonePack, rollMvpCardDrop, PACK_COST_GOLD } from '../../../packages/shared-data/src/economy.js';
import cards from '../../../packages/shared-data/src/cards.json';

// Server-Authoritative API & 1v1 PvP WebSocket Durable Object Skeleton
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/health') {
      return Response.json({ ok: true, cards: Object.keys(cards).length, packCost: PACK_COST_GOLD });
    }
    if (url.pathname === '/api/pack/open' && request.method === 'POST') {
      const body = await request.json();
      const state = body.state || { pityEpic: 0, pityLeg: 0, firstLegDone: false, collection: {} };
      const dropped = rollHearthstonePack(state, cards);
      return Response.json({ dropped, pityEpic: state.pityEpic, pityLeg: state.pityLeg });
    }
    if (url.pathname === '/api/tower/roll-mvp' && request.method === 'POST') {
      const { bossKey } = await request.json();
      const dropped = rollMvpCardDrop();
      return Response.json({ bossKey, dropped, rate: 0.0001 });
    }
    if (url.pathname.startsWith('/ws/match/')) {
      const roomId = url.pathname.split('/').pop();
      const id = env.MATCH_ROOM.idFromName(roomId);
      return env.MATCH_ROOM.get(id).fetch(request);
    }
    return new Response('Not Found', { status: 404 });
  }
};

export class MatchRoom {
  constructor(state) {
    this.state = state;
    this.sessions = [];
  }
  async fetch(request) {
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();
    this.sessions.push(server);
    server.addEventListener('message', evt => {
      // Phase 5: Validate intent via @ro-duel/game-engine & broadcast hidden-info-safe state delta
      for (const ws of this.sessions) {
        if (ws !== server && ws.readyState === 1) ws.send(evt.data);
      }
    });
    return new Response(null, { status: 101, webSocket: client });
  }
}

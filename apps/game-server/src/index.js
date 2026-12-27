// Cloudflare Worker: routing + two Durable Objects. All rules live in match.js / vault.js (plain modules, tested in Node).
//   POST /api/account                      -> { token }  (a new server-side economy; keep the token secret)
//   GET  /api/vault                        -> the player's gold, packs, collection        (Authorization: Bearer <token>)
//   POST /api/pack/buy  /api/pack/open     -> spends / opens a pack the SERVER says you have (Authorization: Bearer <token>)
//   GET  /ws/match/<room>                  -> WebSocket, see MatchRoom
// The 0.01% Overlord card roll has no endpoint: it may only follow a boss kill the server itself has seen (server-run Tower: not built yet).
import cards from '../../../packages/shared-data/src/cards.json';
import heroesData from '../../../packages/shared-data/src/heroes.json';
import questsData from '../../../packages/shared-data/src/quests.json';
import { GAME_RULES } from '../../../packages/game-engine/src/rules.js';
import { createMatch, submit, timeUp, concede, flush, isOver } from './match.js';
import { newVault, buyPack, openPack } from './vault.js';

const DATA = { cards, heroes: heroesData.HEROES, quests: questsData.QUESTS, kafra: questsData.KAFRA_POOLS };
const MAX_MESSAGE = 4096;                                   // characters; a join message with 30 card ids is ~600
const TURN_MS = GAME_RULES.TURN_SECONDS * 1000, GRACE_MS = 2000;
const token = () => [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');
const bearer = (request) => { const m = /^Bearer ([0-9a-f]{64})$/.exec(request.headers.get('Authorization') || ''); return m && m[1]; };

export default {
  async fetch(request, env) {
    const url = new URL(request.url), path = url.pathname;
    if (path === '/api/health') return Response.json({ ok: true, cards: Object.keys(cards).length });
    if (path === '/api/account' && request.method === 'POST') {
      const t = token(); await env.VAULT.get(env.VAULT.idFromName(t)).fetch('https://vault/create', { method: 'POST' });
      return Response.json({ token: t });
    }
    const op = { 'GET /api/vault': 'read', 'POST /api/pack/buy': 'buy', 'POST /api/pack/open': 'open' }[`${request.method} ${path}`];
    if (op) {
      const t = bearer(request); if (!t) return Response.json({ error: 'missing or bad token' }, { status: 401 });
      return env.VAULT.get(env.VAULT.idFromName(t)).fetch(`https://vault/${op}`, { method: 'POST' }); // the request body is never forwarded
    }
    const ws = /^\/ws\/match\/([A-Za-z0-9_-]{4,64})$/.exec(path);
    if (ws) {
      if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
      return env.MATCH_ROOM.get(env.MATCH_ROOM.idFromName(ws[1])).fetch(request);
    }
    return new Response('Not Found', { status: 404 });
  }
};

// One player's economy. Durable Object storage is the only copy; input gates make each operation atomic.
export class PlayerVault {
  constructor(state) { this.storage = state.storage; }
  async fetch(request) {
    const op = new URL(request.url).pathname.slice(1);
    let v = await this.storage.get('vault');
    if (op === 'create') { if (!v) await this.storage.put('vault', newVault()); return Response.json({ ok: true }); }
    if (!v) return Response.json({ error: 'unknown account' }, { status: 404 });
    let out = {}, error = '';
    if (op === 'buy') error = buyPack(v);
    if (op === 'open') { out = openPack(v, cards); error = out.error || ''; }
    if (error) return Response.json({ error }, { status: 409 });
    if (op !== 'read') await this.storage.put('vault', v);
    return Response.json({ ...out, vault: v });
  }
}

// One 1v1 match. Client -> server: { type: 'join', heroId, deck } or { type: 'join', seat } to come back after a lost
// connection, then { type: 'act', action } (see submit() in match.js).
// Server -> client: 'seat' (keep it private: it is your key to this seat), 'state' (your view), 'refused', 'error'.
export class MatchRoom {
  constructor(state) { this.storage = state.storage; this.seats = []; this.match = null; this.deadline = 0; } // seat: { key, ws, heroId, deck, side }
  async fetch() {
    const [client, server] = Object.values(new WebSocketPair());
    server.accept(); let seat = null;
    const gone = () => { if (!seat || seat.ws !== server) return; seat.ws = null; if (!this.match) this.seats = this.seats.filter((s) => s !== seat); }; // left before it started: the seat is free again
    server.addEventListener('close', gone); server.addEventListener('error', gone);
    server.addEventListener('message', async (evt) => {
      let msg = null; try { if (typeof evt.data === 'string' && evt.data.length <= MAX_MESSAGE) msg = JSON.parse(evt.data); } catch {}
      if (!msg || typeof msg !== 'object') return this.send(server, { type: 'error', error: 'bad message' });
      try {
        if (msg.type === 'join' && !seat) { seat = this.join(server, msg); if (!seat) server.close(1008, 'no seat'); else await this.start(); return; }
        if (msg.type !== 'act' || !seat || seat.ws !== server || !this.match) return this.send(server, { type: 'error', error: 'not in a match' });
        const turn = this.match.g.turn, why = submit(this.match, seat.side, msg.action);
        if (why) return this.send(server, { type: 'refused', error: why });
        await this.update(this.match.g.turn !== turn);
      } catch (e) { console.error('match', e); this.send(server, { type: 'error', error: 'server error' }); }
    });
    return new Response(null, { status: 101, webSocket: client });
  }
  send(ws, data) { try { if (ws && ws.readyState === 1) ws.send(JSON.stringify(data)); } catch {} }
  join(ws, msg) {
    if (typeof msg.seat === 'string') { // back after a lost connection
      const back = this.seats.find((s) => s.key === msg.seat); if (!back) return null;
      const old = back.ws; back.ws = ws; if (old) try { old.close(1000, 'opened elsewhere'); } catch {}
      if (this.match) this.sendState(); return back;
    }
    if (this.match || this.seats.length >= 2) return null;
    try { createMatch(DATA, [msg, msg], 1); } catch (e) { this.send(ws, { type: 'error', error: e.message.replace(/^player \d: /, '') }); return null; } // refuse a bad hero / deck right away
    const seat = { key: token(), ws, heroId: msg.heroId, deck: msg.deck.slice(), side: -1 }; this.seats.push(seat);
    this.send(ws, { type: 'seat', seat: seat.key, waiting: this.seats.length < 2 }); return seat;
  }
  async start() {
    if (this.match || this.seats.length < 2) return;
    if (crypto.getRandomValues(new Uint8Array(1))[0] & 1) this.seats.reverse(); // who goes first
    this.seats.forEach((s, i) => { s.side = i; });
    this.match = createMatch(DATA, this.seats, crypto.getRandomValues(new Uint32Array(1))[0]);
    await this.update(true);
  }
  sendState() {
    const left = Math.max(0, Math.ceil((this.deadline - Date.now()) / 1000)), views = flush(this.match);
    for (const s of this.seats) this.send(s.ws, { type: 'state', view: views[s.side], secondsLeft: left });
  }
  async update(newTurn) {
    if (isOver(this.match)) { this.deadline = 0; await this.storage.deleteAlarm(); } else if (newTurn) { this.deadline = Date.now() + TURN_MS; await this.storage.setAlarm(this.deadline + GRACE_MS); }
    this.sendState();
  }
  // turn timer: a player who is away when their time runs out forfeits, otherwise the turn just ends
  async alarm() {
    const m = this.match; if (!m || isOver(m)) return;
    if (m.mulligan[0] && m.mulligan[1] && !this.seats[m.g.active].ws) concede(m, m.g.active); else timeUp(m);
    await this.update(true);
  }
}

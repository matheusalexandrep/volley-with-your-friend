import { ClientSession } from '../server/ClientSession';
import { RoomManager } from '../server/RoomManager';
import { GAME_CONFIG } from '../src/game/config';
import type { CharacterAppearance } from '../src/game/types';
import { decodeMessage } from '../src/net/codec';
import {
  PROTOCOL_VERSION,
  sanitizePlayerName,
  validateClientMessage,
  type ClientMessage,
} from '../src/net/protocol';
import { EdgeNeonDb } from './db';

export interface Env {
  VOLLEY_HUB: DurableObjectNamespace;
  DATABASE_URL?: string;
}

const CLIENT_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;
const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
    },
  });
}

/**
 * Authoritative Cloudflare Durable Object running the exact same RoomManager, Room,
 * MatchSim (60 Hz), and BotController as the Node server.
 */
export class VolleyHubDO implements DurableObject {
  private readonly startedAt = Date.now();
  private readonly db: EdgeNeonDb;
  private readonly roomManager: RoomManager;
  private readonly sessions = new Set<ClientSession>();
  private readonly activeClientIdToSession = new Map<string, ClientSession>();
  private sweepTimer: ReturnType<typeof setInterval> | null = null;

  constructor(_state: DurableObjectState, env: Env) {
    this.db = new EdgeNeonDb(env.DATABASE_URL ?? null);
    this.roomManager = new RoomManager({
      onMatchEnded: (record) => {
        if (!this.db.isConfigured()) return;
        void this.db.recordOnlineMatch(record).catch((err) => {
          console.error('[VWYF Worker DB] recordOnlineMatch failed:', err);
        });
      },
    });
  }

  public async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/internal/stats') {
      return jsonResponse({
        rooms: this.roomManager.getRoomCount(),
        clients: this.sessions.size,
        uptimeSec: Math.round((Date.now() - this.startedAt) / 1000),
      });
    }

    const upgrade = request.headers.get('Upgrade');
    if (!upgrade || upgrade.toLowerCase() !== 'websocket') {
      return new Response('Expected WebSocket upgrade', { status: 426, headers: CORS_HEADERS });
    }

    const pair = new WebSocketPair();
    const clientWs = pair[0];
    const serverWs = pair[1];
    serverWs.accept();

    const session = new ClientSession(serverWs);
    this.sessions.add(session);
    this.ensureSweepTimer();

    serverWs.addEventListener('message', (event: MessageEvent) => {
      const data = event.data;
      const decoded =
        typeof data === 'string'
          ? decodeMessage(data)
          : data instanceof ArrayBuffer
            ? decodeMessage(data)
            : null;
      if (!decoded) {
        session.sendError('BAD_JSON', 'Mensagem inválida ou excede 4 KB.');
        return;
      }

      const validated = validateClientMessage(decoded.data);
      if (!validated.ok) {
        session.sendError(validated.code, validated.message);
        if (validated.code === 'VERSION_MISMATCH') {
          try {
            serverWs.close(4001, validated.message);
          } catch {
            // ignore
          }
        }
        return;
      }

      this.handleMessage(session, validated.msg);
    });

    const onDisconnect = () => {
      this.sessions.delete(session);
      if (session.clientId && this.activeClientIdToSession.get(session.clientId) === session) {
        this.activeClientIdToSession.delete(session.clientId);
        this.roomManager.leaveCurrentRoom(session, false);
        this.broadcastPublicRooms();
      }
      this.stopSweepTimerIfIdle();
    };

    serverWs.addEventListener('close', onDisconnect);
    serverWs.addEventListener('error', onDisconnect);

    return new Response(null, { status: 101, webSocket: clientWs });
  }

  private ensureSweepTimer(): void {
    if (this.sweepTimer !== null) return;
    this.sweepTimer = setInterval(() => {
      const now = Date.now();
      for (const s of this.sessions) {
        if (now - s.lastActivityAt >= GAME_CONFIG.net.heartbeatTimeoutMs) {
          try {
            s.ws.close(4002, 'Heartbeat timeout');
          } catch {
            // ignore
          }
          this.sessions.delete(s);
          if (s.clientId && this.activeClientIdToSession.get(s.clientId) === s) {
            this.activeClientIdToSession.delete(s.clientId);
            this.roomManager.leaveCurrentRoom(s, false);
          }
        }
      }
      this.roomManager.sweep(now);
      this.stopSweepTimerIfIdle();
    }, GAME_CONFIG.net.heartbeatIntervalMs);
  }

  private stopSweepTimerIfIdle(): void {
    if (
      this.sweepTimer !== null &&
      this.sessions.size === 0 &&
      this.roomManager.getRoomCount() === 0
    ) {
      clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
  }

  private sendRoomsListTo(target: ClientSession): void {
    target.send({
      t: 'rooms_list',
      v: PROTOCOL_VERSION,
      rooms: this.roomManager.listPublicRooms(),
    });
  }

  private broadcastPublicRooms(): void {
    const rooms = this.roomManager.listPublicRooms();
    for (const s of this.sessions) {
      if (s.authenticated && !s.roomCode) {
        s.send({ t: 'rooms_list', v: PROTOCOL_VERSION, rooms });
      }
    }
  }

  private handleMessage(session: ClientSession, msg: ClientMessage): void {
    session.lastActivityAt = Date.now();

    if (msg.t === 'ping') {
      session.send({
        t: 'pong',
        v: PROTOCOL_VERSION,
        clientTime: msg.clientTime,
        serverTime: Date.now(),
      });
      return;
    }

    if (msg.t === 'hello') {
      const sanitizedName = sanitizePlayerName(msg.name);
      const oldSession = this.activeClientIdToSession.get(msg.clientId);
      if (oldSession && oldSession !== session) {
        try {
          oldSession.ws.close(4000, 'Replaced by new connection');
        } catch {
          // ignore
        }
        this.sessions.delete(oldSession);
      }

      session.clientId = msg.clientId;
      session.name = sanitizedName;
      session.authenticated = true;
      this.activeClientIdToSession.set(session.clientId, session);

      session.send({
        t: 'welcome',
        v: PROTOCOL_VERSION,
        clientId: session.clientId,
        serverTime: Date.now(),
      });

      if (this.db.isConfigured()) {
        void this.db.upsertPlayerProfile(session.clientId, sanitizedName).catch((err) => {
          console.error('[VWYF Worker DB] upsertPlayerProfile failed:', err);
        });
      }

      const restored = this.roomManager.tryReconnect(session);
      if (!restored) {
        this.sendRoomsListTo(session);
      }
      return;
    }

    if (!session.authenticated) {
      session.sendError('NOT_AUTHENTICATED', 'Envie "hello" antes de outras mensagens.');
      return;
    }

    switch (msg.t) {
      case 'list_rooms': {
        this.sendRoomsListTo(session);
        break;
      }
      case 'create_room': {
        this.roomManager.createRoom(session, msg.config);
        this.broadcastPublicRooms();
        break;
      }
      case 'join_room': {
        const res = this.roomManager.joinRoom(session, msg.code);
        if (!res.ok) session.sendError(res.code, res.message);
        else this.broadcastPublicRooms();
        break;
      }
      case 'leave_room': {
        this.roomManager.leaveCurrentRoom(session, true);
        this.sendRoomsListTo(session);
        this.broadcastPublicRooms();
        break;
      }
      case 'quick_match': {
        this.roomManager.quickMatch(session);
        this.broadcastPublicRooms();
        break;
      }
      case 'choose_slot': {
        const room = session.roomCode ? this.roomManager.getRoom(session.roomCode) : undefined;
        if (!room) {
          session.sendError('NOT_IN_ROOM', 'Você não está em nenhuma sala.');
          return;
        }
        const res = room.chooseSlot(session.clientId, msg.team, msg.slotIndex);
        if (!res.ok) session.sendError(res.code, res.message);
        break;
      }
      case 'set_ready': {
        const room = session.roomCode ? this.roomManager.getRoom(session.roomCode) : undefined;
        if (!room) {
          session.sendError('NOT_IN_ROOM', 'Você não está em nenhuma sala.');
          return;
        }
        const res = room.setReady(session.clientId, msg.ready);
        if (!res.ok) session.sendError(res.code, res.message);
        break;
      }
      case 'update_room_config': {
        const room = session.roomCode ? this.roomManager.getRoom(session.roomCode) : undefined;
        if (!room) {
          session.sendError('NOT_IN_ROOM', 'Você não está em nenhuma sala.');
          return;
        }
        const res = room.updateConfig(session.clientId, msg.config);
        if (!res.ok) session.sendError(res.code, res.message);
        else this.broadcastPublicRooms();
        break;
      }
      case 'start_match': {
        const room = session.roomCode ? this.roomManager.getRoom(session.roomCode) : undefined;
        if (!room) {
          session.sendError('NOT_IN_ROOM', 'Você não está em nenhuma sala.');
          return;
        }
        const res = room.startMatch(session.clientId);
        if (!res.ok) session.sendError(res.code, res.message);
        else this.broadcastPublicRooms();
        break;
      }
      case 'input': {
        if (!session.allowInputPacket()) return;
        session.inputQueue.enqueueBatch(msg.inputs);
        break;
      }
      case 'chat': {
        const room = session.roomCode ? this.roomManager.getRoom(session.roomCode) : undefined;
        if (!room) return;
        const res = room.handleChat(session, msg.text);
        if (!res.ok) session.sendError(res.code, res.message);
        break;
      }
      case 'request_rematch': {
        const room = session.roomCode ? this.roomManager.getRoom(session.roomCode) : undefined;
        if (!room) return;
        const res = room.requestRematch(session.clientId);
        if (!res.ok) session.sendError(res.code, res.message);
        break;
      }
      case 'pause_vote': {
        break;
      }
      case 'rtc_signal': {
        // Relay WebRTC SDP/ICE strictly between members of the same room
        const room = session.roomCode ? this.roomManager.getRoom(session.roomCode) : undefined;
        if (!room || !room.hasClient(msg.toClientId)) return;
        const target = this.activeClientIdToSession.get(msg.toClientId);
        if (target && target.authenticated) {
          target.send({
            t: 'rtc_signal',
            v: PROTOCOL_VERSION,
            fromClientId: session.clientId,
            signal: msg.signal,
          });
        }
        break;
      }
    }
  }
}

const HUB_NAME = 'hub-sam-v1';

function getHubStub(env: Env): DurableObjectStub {
  const id = env.VOLLEY_HUB.idFromName(HUB_NAME);
  return env.VOLLEY_HUB.get(id, { locationHint: 'sam' });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const pathname = url.pathname;
    const upgrade = request.headers.get('Upgrade');

    // WebSocket entrypoint (/ws or root WS upgrade) -> pinned to South America (São Paulo)
    if (pathname === '/ws' || pathname === '/ws/' || (upgrade && upgrade.toLowerCase() === 'websocket')) {
      return getHubStub(env).fetch(request);
    }

    const db = new EdgeNeonDb(env.DATABASE_URL ?? null);

    if (request.method === 'GET' && (pathname === '/health' || pathname === '/health/' || pathname === '/')) {
      const stub = getHubStub(env);
      const [statsRes, dbHealth] = await Promise.all([
        stub.fetch('https://hub.internal/internal/stats').then((r) => r.json() as Promise<{
          rooms: number;
          clients: number;
          uptimeSec: number;
        }>),
        db.ping(),
      ]);
      return jsonResponse({
        status: 'ok',
        runtime: 'cloudflare-worker',
        regionHint: 'sam',
        protocolVersion: PROTOCOL_VERSION,
        ...statsRes,
        database: dbHealth,
      });
    }

    if (pathname.startsWith('/api/profile/')) {
      const clientId = decodeURIComponent(pathname.slice('/api/profile/'.length));
      if (!CLIENT_ID_RE.test(clientId)) {
        return jsonResponse({ error: 'clientId inválido.' }, 400);
      }
      if (!db.isConfigured()) {
        return jsonResponse({ error: 'Banco de dados não configurado.' }, 503);
      }

      if (request.method === 'GET') {
        const profile = await db.getPlayerProfile(clientId);
        if (!profile) return jsonResponse({ error: 'Perfil não encontrado.' }, 404);
        return jsonResponse({ profile });
      }

      if (request.method === 'PUT') {
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return jsonResponse({ error: 'INVALID_JSON' }, 400);
        }
        if (!body || typeof body !== 'object') {
          return jsonResponse({ error: 'Corpo JSON inválido.' }, 400);
        }
        const payload = body as {
          name?: unknown;
          appearance?: Partial<CharacterAppearance> | null;
        };
        const rawName = typeof payload.name === 'string' ? payload.name : 'Jogador';
        const profile = await db.upsertPlayerProfile(
          clientId,
          rawName,
          payload.appearance ?? undefined
        );
        return jsonResponse({ profile });
      }
    }

    if (request.method === 'GET' && pathname === '/api/leaderboard') {
      const limit = Number(url.searchParams.get('limit') ?? 20);
      const leaderboard = db.isConfigured()
        ? await db.getLeaderboard(Number.isFinite(limit) ? limit : 20)
        : [];
      return jsonResponse({ databaseReady: db.isConfigured(), leaderboard });
    }

    if (request.method === 'GET' && pathname === '/api/matches/recent') {
      const limit = Number(url.searchParams.get('limit') ?? 20);
      const matches = db.isConfigured()
        ? await db.getRecentMatches(Number.isFinite(limit) ? limit : 20)
        : [];
      return jsonResponse({ databaseReady: db.isConfigured(), matches });
    }

    return jsonResponse({ error: 'Not found' }, 404);
  },
};

import 'dotenv/config';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, type RawData, type WebSocket } from 'ws';
import { GAME_CONFIG } from '../src/game/config';
import type { CharacterAppearance } from '../src/game/types';
import { decodeMessage } from '../src/net/codec';
import {
  PROTOCOL_VERSION,
  sanitizePlayerName,
  validateClientMessage,
  type ClientMessage,
} from '../src/net/protocol';
import { ClientSession } from './ClientSession';
import { DatabaseService } from './db/client';
import { RoomManager } from './RoomManager';

export interface GameServerInstance {
  httpServer: http.Server;
  wss: WebSocketServer;
  roomManager: RoomManager;
  db: DatabaseService;
  port: number;
  close(): Promise<void>;
}

const MAX_HTTP_BODY_BYTES = 8192;
const CLIENT_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;

function readJsonBody(req: http.IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_HTTP_BODY_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: http.ServerResponse, status: number, payload: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

export async function createGameServer(options?: {
  port?: number;
  host?: string;
  databaseUrl?: string | null;
  disableDb?: boolean;
}): Promise<GameServerInstance> {
  const port = options?.port ?? Number(process.env.PORT ?? GAME_CONFIG.net.defaultServerPort);
  const host = options?.host ?? '0.0.0.0';
  const startedAt = Date.now();
  const dbUrl = options?.disableDb
    ? null
    : options?.databaseUrl !== undefined
      ? options.databaseUrl
      : (process.env.DATABASE_URL ?? null);
  const db = new DatabaseService(dbUrl);

  if (db.isConfigured()) {
    try {
      await db.init();
      console.log('[VWYF Server] Neon DB (PostgreSQL) conectado e schema verificado.');
    } catch (err) {
      console.error(
        '[VWYF Server] Aviso: falha ao inicializar Neon DB (continuando sem persistência):',
        err instanceof Error ? err.message : err
      );
    }
  }

  const roomManager = new RoomManager({
    onMatchEnded: (record) => {
      if (!db.isReady()) return;
      void db.recordOnlineMatch(record).catch((err) => {
        console.error('[VWYF DB] Falha ao salvar partida:', err instanceof Error ? err.message : err);
      });
    },
  });
  const sessions = new Set<ClientSession>();
  const activeClientIdToSession = new Map<string, ClientSession>();

  const sendRoomsListTo = (target: ClientSession): void => {
    target.send({
      t: 'rooms_list',
      v: PROTOCOL_VERSION,
      rooms: roomManager.listPublicRooms(),
    });
  };

  const broadcastPublicRooms = (): void => {
    const rooms = roomManager.listPublicRooms();
    for (const s of sessions) {
      if (s.authenticated && !s.roomCode) {
        s.send({ t: 'rooms_list', v: PROTOCOL_VERSION, rooms });
      }
    }
  };

  const httpServer = http.createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, PUT, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const parsedUrl = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
    const pathname = parsedUrl.pathname;

    void (async () => {
      if (req.method === 'GET' && (pathname === '/health' || pathname === '/health/')) {
        const dbHealth = await db.ping();
        sendJson(res, 200, {
          status: 'ok',
          protocolVersion: PROTOCOL_VERSION,
          rooms: roomManager.getRoomCount(),
          clients: sessions.size,
          uptimeSec: Math.round((Date.now() - startedAt) / 1000),
          database: dbHealth,
        });
        return;
      }

      if (pathname.startsWith('/api/profile/')) {
        const clientId = decodeURIComponent(pathname.slice('/api/profile/'.length));
        if (!CLIENT_ID_RE.test(clientId)) {
          sendJson(res, 400, { error: 'clientId inválido.' });
          return;
        }
        if (!db.isReady()) {
          sendJson(res, 503, { error: 'Banco de dados não configurado ou indisponível.' });
          return;
        }

        if (req.method === 'GET') {
          const profile = await db.getPlayerProfile(clientId);
          if (!profile) {
            sendJson(res, 404, { error: 'Perfil não encontrado.' });
            return;
          }
          sendJson(res, 200, { profile });
          return;
        }

        if (req.method === 'PUT') {
          let body: unknown;
          try {
            body = await readJsonBody(req);
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'INVALID_JSON';
            sendJson(res, msg === 'PAYLOAD_TOO_LARGE' ? 413 : 400, { error: msg });
            return;
          }
          if (!body || typeof body !== 'object') {
            sendJson(res, 400, { error: 'Corpo JSON inválido.' });
            return;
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
          sendJson(res, 200, { profile });
          return;
        }
      }

      if (req.method === 'GET' && pathname === '/api/leaderboard') {
        const limit = Number(parsedUrl.searchParams.get('limit') ?? 20);
        const leaderboard = db.isReady() ? await db.getLeaderboard(Number.isFinite(limit) ? limit : 20) : [];
        sendJson(res, 200, { databaseReady: db.isReady(), leaderboard });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/matches/recent') {
        const limit = Number(parsedUrl.searchParams.get('limit') ?? 20);
        const matches = db.isReady() ? await db.getRecentMatches(Number.isFinite(limit) ? limit : 20) : [];
        sendJson(res, 200, { databaseReady: db.isReady(), matches });
        return;
      }

      sendJson(res, 404, { error: 'Not found' });
    })().catch((err) => {
      console.error('[VWYF HTTP] Erro ao processar requisição:', err);
      if (!res.headersSent) {
        sendJson(res, 500, { error: 'Internal server error' });
      }
    });
  });

  const wss = new WebSocketServer({
    server: httpServer,
    maxPayload: GAME_CONFIG.net.maxMessageBytes,
  });

  const handleMessage = (session: ClientSession, msg: ClientMessage): void => {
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
      // Kick stale socket for same clientId if still lingering
      const oldSession = activeClientIdToSession.get(msg.clientId);
      if (oldSession && oldSession !== session) {
        if (oldSession.ws.terminate) oldSession.ws.terminate();
        else oldSession.ws.close(4000, 'Replaced by new connection');
        sessions.delete(oldSession);
      }

      session.clientId = msg.clientId;
      session.name = sanitizedName;
      session.authenticated = true;
      activeClientIdToSession.set(session.clientId, session);

      session.send({
        t: 'welcome',
        v: PROTOCOL_VERSION,
        clientId: session.clientId,
        serverTime: Date.now(),
      });

      if (db.isReady()) {
        void db.upsertPlayerProfile(session.clientId, sanitizedName).catch((err) => {
          console.error('[VWYF DB] Falha ao registrar perfil:', err instanceof Error ? err.message : err);
        });
      }

      // Automatically restore session to room if reconnecting within grace window
      const restored = roomManager.tryReconnect(session);
      if (!restored) {
        sendRoomsListTo(session);
      }
      return;
    }

    if (!session.authenticated) {
      session.sendError('NOT_AUTHENTICATED', 'Envie "hello" antes de outras mensagens.');
      return;
    }

    switch (msg.t) {
      case 'list_rooms': {
        sendRoomsListTo(session);
        break;
      }
      case 'create_room': {
        roomManager.createRoom(session, msg.config);
        broadcastPublicRooms();
        break;
      }
      case 'join_room': {
        const res = roomManager.joinRoom(session, msg.code);
        if (!res.ok) session.sendError(res.code, res.message);
        else broadcastPublicRooms();
        break;
      }
      case 'leave_room': {
        roomManager.leaveCurrentRoom(session, true);
        sendRoomsListTo(session);
        broadcastPublicRooms();
        break;
      }
      case 'quick_match': {
        roomManager.quickMatch(session);
        broadcastPublicRooms();
        break;
      }
      case 'choose_slot': {
        const room = session.roomCode ? roomManager.getRoom(session.roomCode) : undefined;
        if (!room) {
          session.sendError('NOT_IN_ROOM', 'Você não está em nenhuma sala.');
          return;
        }
        const res = room.chooseSlot(session.clientId, msg.team, msg.slotIndex);
        if (!res.ok) session.sendError(res.code, res.message);
        break;
      }
      case 'set_ready': {
        const room = session.roomCode ? roomManager.getRoom(session.roomCode) : undefined;
        if (!room) {
          session.sendError('NOT_IN_ROOM', 'Você não está em nenhuma sala.');
          return;
        }
        const res = room.setReady(session.clientId, msg.ready);
        if (!res.ok) session.sendError(res.code, res.message);
        break;
      }
      case 'update_room_config': {
        const room = session.roomCode ? roomManager.getRoom(session.roomCode) : undefined;
        if (!room) {
          session.sendError('NOT_IN_ROOM', 'Você não está em nenhuma sala.');
          return;
        }
        const res = room.updateConfig(session.clientId, msg.config);
        if (!res.ok) session.sendError(res.code, res.message);
        else broadcastPublicRooms();
        break;
      }
      case 'start_match': {
        const room = session.roomCode ? roomManager.getRoom(session.roomCode) : undefined;
        if (!room) {
          session.sendError('NOT_IN_ROOM', 'Você não está em nenhuma sala.');
          return;
        }
        const res = room.startMatch(session.clientId);
        if (!res.ok) session.sendError(res.code, res.message);
        else broadcastPublicRooms();
        break;
      }
      case 'input': {
        if (!session.allowInputPacket()) {
          // Drop excessive packets silently after warning
          return;
        }
        session.inputQueue.enqueueBatch(msg.inputs);
        break;
      }
      case 'chat': {
        const room = session.roomCode ? roomManager.getRoom(session.roomCode) : undefined;
        if (!room) return;
        const res = room.handleChat(session, msg.text);
        if (!res.ok) session.sendError(res.code, res.message);
        break;
      }
      case 'request_rematch': {
        const room = session.roomCode ? roomManager.getRoom(session.roomCode) : undefined;
        if (!room) return;
        const res = room.requestRematch(session.clientId);
        if (!res.ok) session.sendError(res.code, res.message);
        break;
      }
      case 'pause_vote': {
        // Optional acknowledgement; online authoritative matches stay live
        break;
      }
      case 'rtc_signal': {
        // Relay WebRTC SDP/ICE strictly between members of the same room
        const room = session.roomCode ? roomManager.getRoom(session.roomCode) : undefined;
        if (!room || !room.hasClient(msg.toClientId)) return;
        const target = activeClientIdToSession.get(msg.toClientId);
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
  };

  wss.on('connection', (ws: WebSocket) => {
    const session = new ClientSession(ws);
    sessions.add(session);

    let lastPingSentAt = 0;
    ws.on('pong', () => {
      session.lastActivityAt = Date.now();
      if (lastPingSentAt > 0) {
        session.rttMs = Math.max(0, Date.now() - lastPingSentAt);
      }
    });

    ws.on('message', (raw: RawData) => {
      let buf: Uint8Array | string;
      if (typeof raw === 'string') {
        buf = raw;
      } else if (Buffer.isBuffer(raw)) {
        buf = new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
      } else if (Array.isArray(raw)) {
        const merged = Buffer.concat(raw);
        buf = new Uint8Array(merged.buffer, merged.byteOffset, merged.byteLength);
      } else {
        buf = new Uint8Array(raw);
      }

      const decoded = decodeMessage(buf);
      if (!decoded) {
        session.sendError('BAD_JSON', 'Mensagem inválida ou excede 4 KB.');
        return;
      }

      const validated = validateClientMessage(decoded.data);
      if (!validated.ok) {
        session.sendError(validated.code, validated.message);
        if (validated.code === 'VERSION_MISMATCH') {
          ws.close(4001, validated.message);
        }
        return;
      }

      handleMessage(session, validated.msg);
    });

    ws.on('close', () => {
      sessions.delete(session);
      if (session.clientId && activeClientIdToSession.get(session.clientId) === session) {
        activeClientIdToSession.delete(session.clientId);
        roomManager.leaveCurrentRoom(session, false);
        broadcastPublicRooms();
      }
    });

    ws.on('error', () => {
      // Handled by close event
    });

    // Expose ping stamp hook via symbol property for heartbeat
    (session as unknown as { markPingSent?: () => void }).markPingSent = () => {
      lastPingSentAt = Date.now();
    };
  });

  // Heartbeat (5s) + Disconnect timeout (15s) + Empty room sweep
  const heartbeatTimer = setInterval(() => {
    const now = Date.now();
    for (const s of sessions) {
      if (now - s.lastActivityAt >= GAME_CONFIG.net.heartbeatTimeoutMs) {
        if (s.ws.terminate) s.ws.terminate();
        else s.ws.close(4002, 'Heartbeat timeout');
        continue;
      }
      if (s.ws.readyState === 1) {
        (s as unknown as { markPingSent?: () => void }).markPingSent?.();
        try {
          s.ws.ping?.();
        } catch {
          // ignore
        }
      }
    }
    roomManager.sweep(now);
  }, GAME_CONFIG.net.heartbeatIntervalMs);

  return new Promise((resolve, reject) => {
    httpServer.once('error', reject);
    httpServer.listen(port, host, () => {
      const addr = httpServer.address();
      const actualPort = typeof addr === 'object' && addr ? addr.port : port;
      resolve({
        httpServer,
        wss,
        roomManager,
        db,
        port: actualPort,
        close: () =>
          new Promise<void>((resClose) => {
            clearInterval(heartbeatTimer);
            roomManager.disposeAll();
            for (const s of sessions) {
              try {
                if (s.ws.terminate) s.ws.terminate();
                else s.ws.close(1001, 'Server shutting down');
              } catch {
                // ignore
              }
            }
            sessions.clear();
            wss.close(() => {
              httpServer.close(() => {
                void db.close().finally(() => resClose());
              });
            });
          }),
      });
    });
  });
}

// Start standalone server only when executed directly
const isDirectEntry =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  (fileURLToPath(import.meta.url) === process.argv[1] ||
    process.argv[1].endsWith('server/index.ts') ||
    process.argv[1].endsWith('server\\index.ts') ||
    process.argv[1].endsWith('dist-server/index.js') ||
    process.argv[1].endsWith('dist-server\\index.js'));

if (isDirectEntry) {
  createGameServer()
    .then((srv) => {
      console.log(
        `[VWYF Server] WebSocket + HTTP listening on http://localhost:${srv.port} (protocol v${PROTOCOL_VERSION})`
      );
    })
    .catch((err) => {
      console.error('[VWYF Server] Failed to start:', err);
      process.exit(1);
    });
}

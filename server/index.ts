import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, type RawData, type WebSocket } from 'ws';
import { GAME_CONFIG } from '../src/game/config';
import { decodeMessage } from '../src/net/codec';
import {
  PROTOCOL_VERSION,
  sanitizePlayerName,
  validateClientMessage,
  type ClientMessage,
} from '../src/net/protocol';
import { ClientSession } from './ClientSession';
import { RoomManager } from './RoomManager';

export interface GameServerInstance {
  httpServer: http.Server;
  wss: WebSocketServer;
  roomManager: RoomManager;
  port: number;
  close(): Promise<void>;
}

export function createGameServer(options?: {
  port?: number;
  host?: string;
}): Promise<GameServerInstance> {
  const port = options?.port ?? Number(process.env.PORT ?? GAME_CONFIG.net.defaultServerPort);
  const host = options?.host ?? '0.0.0.0';
  const startedAt = Date.now();
  const roomManager = new RoomManager();
  const sessions = new Set<ClientSession>();
  const activeClientIdToSession = new Map<string, ClientSession>();

  const httpServer = http.createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    if (req.url === '/health' || req.url === '/health/') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          status: 'ok',
          protocolVersion: PROTOCOL_VERSION,
          rooms: roomManager.getRoomCount(),
          clients: sessions.size,
          uptimeSec: Math.round((Date.now() - startedAt) / 1000),
        })
      );
      return;
    }
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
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
        oldSession.ws.terminate();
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

      // Automatically restore session to room if reconnecting within grace window
      roomManager.tryReconnect(session);
      return;
    }

    if (!session.authenticated) {
      session.sendError('NOT_AUTHENTICATED', 'Envie "hello" antes de outras mensagens.');
      return;
    }

    switch (msg.t) {
      case 'create_room': {
        roomManager.createRoom(session, msg.config);
        break;
      }
      case 'join_room': {
        const res = roomManager.joinRoom(session, msg.code);
        if (!res.ok) session.sendError(res.code, res.message);
        break;
      }
      case 'leave_room': {
        roomManager.leaveCurrentRoom(session, true);
        break;
      }
      case 'quick_match': {
        roomManager.quickMatch(session);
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
        s.ws.terminate();
        continue;
      }
      if (s.ws.readyState === s.ws.OPEN) {
        (s as unknown as { markPingSent?: () => void }).markPingSent?.();
        try {
          s.ws.ping();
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
        port: actualPort,
        close: () =>
          new Promise<void>((resClose) => {
            clearInterval(heartbeatTimer);
            roomManager.disposeAll();
            for (const s of sessions) {
              try {
                s.ws.terminate();
              } catch {
                // ignore
              }
            }
            sessions.clear();
            wss.close(() => {
              httpServer.close(() => resClose());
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

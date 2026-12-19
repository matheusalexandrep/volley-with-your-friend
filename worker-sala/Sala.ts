import { ClientInputQueue } from '../server/ClientSession';
import { BotController } from '../src/ai/BotController';
import { GAME_CONFIG } from '../src/game/config';
import type {
  MatchConfig,
  PlayerInput,
  PlayerSlotSeed,
  TeamId,
} from '../src/game/types';
import { decodeMessage } from '../src/net/codec';
import {
  decodeCompactInput,
  encodeCompactSnapshot,
  type CompactInputTuple,
} from '../src/net/compactCodec';
import {
  PROTOCOL_VERSION,
  sanitizeChatText,
  sanitizePlayerInput,
  sanitizePlayerName,
  validateClientMessage,
  type MatchConfigOnline,
  type RoomSlotInfo,
  type RoomStatePayload,
  type ServerMessage,
} from '../src/net/protocol';
import { MatchSim } from '../src/sim/MatchSim';

const BOT_FILL_NAMES_A = ['Bot Léo', 'Bot Caio', 'Bot Bia', 'Bot Duda'];
const BOT_FILL_NAMES_B = ['Bot Vini', 'Bot Rafa', 'Bot Nina', 'Bot Téo'];

const DEFAULT_SALA_CONFIG: MatchConfigOnline = {
  teamFormat: 1,
  difficulty: 'medium',
  pointsPerSet: 15,
  bestOf: 3,
  switchSides: true,
  isPublic: false,
  fillWithBots: true,
};

/** Maximum allowed inbound WebSocket frame size for a room message (4 KB) */
export const SALA_MAX_MESSAGE_BYTES = 4096;
/** Maximum allowed input packets per second per client (supports smooth 25-30 Hz sends with burst headroom) */
export const SALA_MAX_INPUTS_PER_SEC = 35;
/** Authoritative compact snapshot broadcast rate (Hz) */
export const SALA_SNAPSHOT_RATE_HZ = 25;

export interface SalaSocketAttachment {
  clientId: string;
  name: string;
  authenticated: boolean;
}

interface PersistedMemberMeta {
  clientId: string;
  name: string;
  team: TeamId;
  slotIndex: number;
  ready: boolean;
  connected: boolean;
  disconnectedAt: number | null;
}

interface PersistedSalaMeta {
  code: string;
  hostId: string;
  config: MatchConfigOnline;
  maxWebSockets: number;
  members: PersistedMemberMeta[];
}

interface RuntimeClient {
  ws: WebSocket;
  clientId: string;
  name: string;
  authenticated: boolean;
  inputQueue: ClientInputQueue;
  inputTimestamps: number[];
  chatTimestamps: number[];
  rttMs: number;
}

/**
 * Minimal DurableObjectState subset used by `Sala`, enabling native Cloudflare
 * WebSocket Hibernation API in production and deterministic unit tests in Vitest.
 */
export interface SalaStorageLike {
  get<T = unknown>(key: string): Promise<T | undefined>;
  put<T = unknown>(key: string, value: T): Promise<void>;
  delete(key: string): Promise<boolean | void>;
  setAlarm(scheduledTime: number | Date): Promise<void>;
  deleteAlarm(): Promise<void>;
}

export interface SalaContextLike {
  storage: SalaStorageLike;
  acceptWebSocket(ws: WebSocket, tags?: string[]): void;
  getWebSockets(tag?: string): WebSocket[];
}

export interface SalaEnv {
  SALA?: unknown;
}

/**
 * Per-room Cloudflare Durable Object using the WebSocket Hibernation API.
 * - Accepts up to `Math.min(maxWebSockets, config.teamFormat * 2)` connected WebSockets (2 in 1v1, up to 8 in 4v4).
 * - Strictly validates and rate-limits incoming messages (20-30 Hz inputs, 4 KB max payload).
 * - Runs authoritative 60 Hz MatchSim ONLY during active play and sends compact 25 Hz snapshots.
 * - Runs ZERO intervals while in lobby or empty, hibernating automatically when idle/empty.
 */
export class Sala {
  private readonly ctx: SalaContextLike;
  private loaded = false;

  private code = 'SALA';
  private hostId = '';
  private config: MatchConfigOnline = { ...DEFAULT_SALA_CONFIG };
  private maxWebSockets = 8;
  private phase: 'lobby' | 'playing' | 'ended' = 'lobby';

  private members = new Map<string, PersistedMemberMeta>();
  private clientsByWs = new Map<WebSocket, RuntimeClient>();
  private clientsById = new Map<string, RuntimeClient>();
  private rematchVotes = new Set<string>();

  // Active match runtime (only instantiated while phase === 'playing')
  private sim: MatchSim | null = null;
  private readonly botController = new BotController();
  private loopTimer: ReturnType<typeof setInterval> | null = null;
  private lastLoopMs = 0;
  private accumulatorSec = 0;
  private snapshotAccumSec = 0;
  private readonly fixedDt = 1 / GAME_CONFIG.tickRate;
  private readonly snapshotIntervalSec = 1 / SALA_SNAPSHOT_RATE_HZ;
  private lastBroadcastPhase = '';
  private lastBroadcastScoreKey = '';

  constructor(ctx: SalaContextLike, _env?: SalaEnv) {
    this.ctx = ctx;
  }

  // --- Durable Object HTTP / WebSocket Entrypoint ---

  public async fetch(request: Request): Promise<Response> {
    await this.ensureLoaded();

    const url = new URL(request.url);
    const codeParam = url.searchParams.get('code')?.trim().toUpperCase();
    if (codeParam && /^[A-Z0-9_-]{3,16}$/.test(codeParam)) {
      this.code = codeParam;
    }
    const maxParam = Number(url.searchParams.get('max'));
    if (Number.isInteger(maxParam) && maxParam >= 2 && maxParam <= 8 && this.members.size === 0) {
      this.maxWebSockets = maxParam;
    }

    if (url.pathname.endsWith('/stats')) {
      return new Response(
        JSON.stringify({
          code: this.code,
          phase: this.phase,
          connected: this.getConnectedSocketCount(),
          maxSlots: this.getEffectiveMaxPlayers(),
          teamFormat: this.config.teamFormat,
          hibernatable: this.loopTimer === null,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8' } }
      );
    }

    const upgrade = request.headers.get('Upgrade');
    if (!upgrade || upgrade.toLowerCase() !== 'websocket') {
      return new Response('Expected WebSocket upgrade', { status: 426 });
    }

    const PairCtor = (globalThis as unknown as {
      WebSocketPair: new () => [WebSocket, WebSocket];
    }).WebSocketPair;
    const pair = new PairCtor();
    const clientWs = pair[0];
    const serverWs = pair[1];

    // Use Cloudflare WebSocket Hibernation API (NEVER serverWs.accept())
    this.ctx.acceptWebSocket(serverWs);
    this.writeAttachment(serverWs, { clientId: '', name: '', authenticated: false });
    this.registerRuntimeSocket(serverWs, { clientId: '', name: '', authenticated: false });

    // Cancel any pending empty-room cleanup alarm while sockets are active
    try {
      await this.ctx.storage.deleteAlarm();
    } catch {
      // ignore in mock environments
    }

    return new Response(null, { status: 101, webSocket: clientWs } as ResponseInit);
  }

  // --- WebSocket Hibernation Handlers ---

  public async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    await this.ensureLoaded();
    const client = this.ensureRuntimeSocket(ws);

    // 1. Strict size guard (4 KB max)
    const byteLen =
      typeof message === 'string'
        ? message.length
        : message instanceof ArrayBuffer
          ? message.byteLength
          : 0;
    if (byteLen === 0 || byteLen > SALA_MAX_MESSAGE_BYTES) {
      this.sendRaw(ws, {
        t: 'error',
        v: PROTOCOL_VERSION,
        code: 'BAD_JSON',
        message: `Mensagem inválida ou excede ${SALA_MAX_MESSAGE_BYTES} bytes.`,
      });
      return;
    }

    // 2. Fast-path parse for compact high-frequency messages (`in_c` and `ping`)
    let rawObj: unknown;
    try {
      const text =
        typeof message === 'string'
          ? message
          : new TextDecoder().decode(new Uint8Array(message));
      rawObj = JSON.parse(text);
    } catch {
      this.sendRaw(ws, {
        t: 'error',
        v: PROTOCOL_VERSION,
        code: 'BAD_JSON',
        message: 'JSON malformado.',
      });
      return;
    }

    if (!rawObj || typeof rawObj !== 'object') {
      this.sendRaw(ws, {
        t: 'error',
        v: PROTOCOL_VERSION,
        code: 'INVALID_MESSAGE',
        message: 'Mensagem inválida.',
      });
      return;
    }

    const rec = rawObj as Record<string, unknown>;

    // Instant ping/pong path (minimal overhead for accurate RTT measurement)
    if (rec.t === 'ping' && typeof rec.clientTime === 'number' && Number.isFinite(rec.clientTime)) {
      this.sendRaw(ws, {
        t: 'pong',
        v: PROTOCOL_VERSION,
        clientTime: rec.clientTime,
        serverTime: Date.now(),
      });
      return;
    }

    // Compact client input path (`{ t: 'in_c', v: 1, i: CompactInputTuple[] }`)
    if (rec.t === 'in_c') {
      if (!client.authenticated) {
        this.sendRaw(ws, {
          t: 'error',
          v: PROTOCOL_VERSION,
          code: 'NOT_AUTHENTICATED',
          message: 'Envie "hello" antes de enviar inputs.',
        });
        return;
      }
      if (!this.allowInputMessage(client)) return;
      if (!Array.isArray(rec.i) || rec.i.length === 0 || rec.i.length > 8) return;
      const decoded = [];
      for (const tup of rec.i as CompactInputTuple[]) {
        const cmd = decodeCompactInput(tup);
        if (cmd) {
          decoded.push({
            seq: cmd.seq,
            tick: cmd.tick,
            input: sanitizePlayerInput(cmd.input),
          });
        }
      }
      if (decoded.length > 0) {
        client.inputQueue.enqueueBatch(decoded);
      }
      return;
    }

    // Standard validated protocol messages
    const decoded = decodeMessage(typeof message === 'string' ? message : message);
    if (!decoded) {
      this.sendRaw(ws, {
        t: 'error',
        v: PROTOCOL_VERSION,
        code: 'BAD_JSON',
        message: 'Mensagem inválida ou muito grande.',
      });
      return;
    }

    const validated = validateClientMessage(decoded.data);
    if (!validated.ok) {
      this.sendRaw(ws, {
        t: 'error',
        v: PROTOCOL_VERSION,
        code: validated.code,
        message: validated.message,
      });
      if (validated.code === 'VERSION_MISMATCH') {
        this.safeClose(ws, 4001, validated.message);
      }
      return;
    }

    await this.handleValidatedMessage(client, validated.msg);
  }

  public async webSocketClose(
    ws: WebSocket,
    _code: number,
    _reason: string,
    _wasClean: boolean
  ): Promise<void> {
    await this.ensureLoaded();
    await this.handleDisconnect(ws, false);
  }

  public async webSocketError(ws: WebSocket, _error: unknown): Promise<void> {
    await this.ensureLoaded();
    await this.handleDisconnect(ws, false);
  }

  /**
   * Hibernation-safe alarm handler:
   * - Cleans up expired disconnected slots after reconnectGraceMs
   * - Clears persisted metadata once the room has been empty for emptyRoomTtlMs
   */
  public async alarm(): Promise<void> {
    await this.ensureLoaded();
    const now = Date.now();
    let changed = false;

    for (const m of Array.from(this.members.values())) {
      if (
        !m.connected &&
        m.disconnectedAt !== null &&
        now - m.disconnectedAt >= GAME_CONFIG.net.reconnectGraceMs
      ) {
        this.members.delete(m.clientId);
        this.rematchVotes.delete(m.clientId);
        changed = true;
      }
    }

    if (this.getConnectedMemberCount() === 0) {
      this.stopMatchLoop();
      this.sim = null;
      this.phase = 'lobby';
      this.members.clear();
      this.rematchVotes.clear();
      this.hostId = '';
      await this.ctx.storage.delete('room_meta');
      return;
    }

    if (changed) {
      this.transferHostIfNeeded();
      await this.persistMeta();
      this.broadcastRoomState();
    }
  }

  // --- Public helpers for deterministic testing ---

  public getPhase(): 'lobby' | 'playing' | 'ended' {
    return this.phase;
  }

  public getRoomStatePayload(): RoomStatePayload {
    const slots: RoomSlotInfo[] = [];
    for (const team of ['A', 'B'] as const) {
      for (let slotIndex = 0; slotIndex < this.config.teamFormat; slotIndex++) {
        const playerId = `${team}-${slotIndex}`;
        const member = this.findMemberAtSlot(team, slotIndex);
        if (member) {
          const rt = this.clientsById.get(member.clientId);
          slots.push({
            team,
            slotIndex,
            playerId,
            clientId: member.clientId,
            name: member.name,
            isBot: false,
            ready: member.ready,
            connected: member.connected,
            rttMs: rt?.rttMs ?? 0,
          });
        } else {
          const botName =
            team === 'A'
              ? BOT_FILL_NAMES_A[slotIndex % BOT_FILL_NAMES_A.length]
              : BOT_FILL_NAMES_B[slotIndex % BOT_FILL_NAMES_B.length];
          slots.push({
            team,
            slotIndex,
            playerId,
            clientId: null,
            name: this.config.fillWithBots ? botName : 'Vazio',
            isBot: this.config.fillWithBots,
            ready: this.config.fillWithBots,
            connected: this.config.fillWithBots,
            rttMs: 0,
          });
        }
      }
    }

    return {
      code: this.code,
      hostId: this.hostId,
      config: { ...this.config },
      slots,
      phase: this.phase,
      rematchVotes: Array.from(this.rematchVotes),
    };
  }

  public getSim(): MatchSim | null {
    return this.sim;
  }

  public isLoopRunning(): boolean {
    return this.loopTimer !== null;
  }

  /** Exposed for deterministic tests to step 1 authoritative 60 Hz tick without real timers */
  public stepAuthoritativeTick(): void {
    if (!this.sim || this.phase !== 'playing') return;

    const inputs = new Map<string, PlayerInput>();
    for (const m of this.members.values()) {
      if (m.connected) {
        const rt = this.clientsById.get(m.clientId);
        if (rt) {
          inputs.set(`${m.team}-${m.slotIndex}`, rt.inputQueue.consumeForTick());
        }
      }
    }

    const inChargeSlowMo = Boolean(this.sim.state.spikeCharge?.useSlowMo);
    const simDt = inChargeSlowMo
      ? this.fixedDt * GAME_CONFIG.touch.spike.spikeSlowMoTimeScale
      : this.fixedDt;

    const botInputs = this.botController.computeInputs(this.sim.state, simDt);
    for (const [pid, inp] of botInputs) {
      if (!inputs.has(pid)) {
        inputs.set(pid, inp);
      }
    }

    const events = this.sim.step(inputs, simDt, this.fixedDt);

    if (events.length > 0) {
      this.broadcast({
        t: 'events',
        v: PROTOCOL_VERSION,
        tick: this.sim.state.tick,
        events,
      });
    }

    this.snapshotAccumSec += this.fixedDt;
    const scoreKey = `${this.sim.state.score.A}-${this.sim.state.score.B}-${this.sim.state.setsWon.A}-${this.sim.state.setsWon.B}`;
    const metaChanged =
      this.sim.state.phase !== this.lastBroadcastPhase || scoreKey !== this.lastBroadcastScoreKey;

    if (this.snapshotAccumSec >= this.snapshotIntervalSec - 1e-6 || events.length > 0 || metaChanged) {
      this.snapshotAccumSec = 0;
      this.lastBroadcastPhase = this.sim.state.phase;
      this.lastBroadcastScoreKey = scoreKey;
      const compact = encodeCompactSnapshot(this.sim.state, metaChanged);

      for (const m of this.members.values()) {
        if (!m.connected) continue;
        const rt = this.clientsById.get(m.clientId);
        if (!rt) continue;
        this.sendRaw(rt.ws, {
          t: 'snap_c',
          v: PROTOCOL_VERSION,
          tick: this.sim.state.tick,
          seq: rt.inputQueue.lastProcessedSeq,
          s: compact,
        });
      }
    }

    if (this.sim.state.phase === 'match_over') {
      this.phase = 'ended';
      this.rematchVotes.clear();
      this.stopMatchLoop();
      this.broadcast({
        t: 'match_end',
        v: PROTOCOL_VERSION,
        finalState: this.sim.state,
        rematchVotes: [],
      });
      this.broadcastRoomState();
    }
  }

  public dispose(): void {
    this.stopMatchLoop();
  }

  // --- Internal Command Handling ---

  private async handleValidatedMessage(
    client: RuntimeClient,
    msg: ReturnType<typeof validateClientMessage> extends infer R
      ? R extends { ok: true; msg: infer M }
        ? M
        : never
      : never
  ): Promise<void> {
    if (msg.t === 'hello') {
      const sanitizedName = sanitizePlayerName(msg.name);

      // Reconnecting member?
      const existing = this.members.get(msg.clientId);
      if (existing) {
        const oldRt = this.clientsById.get(msg.clientId);
        if (oldRt && oldRt.ws !== client.ws) {
          this.clientsByWs.delete(oldRt.ws);
          this.safeClose(oldRt.ws, 4000, 'Substituído por nova conexão.');
        }

        client.clientId = msg.clientId;
        client.name = sanitizedName;
        client.authenticated = true;
        client.inputQueue.reset();
        this.clientsById.set(client.clientId, client);
        this.writeAttachment(client.ws, {
          clientId: client.clientId,
          name: client.name,
          authenticated: true,
        });

        existing.name = sanitizedName;
        existing.connected = true;
        existing.disconnectedAt = null;

        this.sendRaw(client.ws, {
          t: 'welcome',
          v: PROTOCOL_VERSION,
          clientId: client.clientId,
          serverTime: Date.now(),
        });

        const playerId = `${existing.team}-${existing.slotIndex}`;
        if (this.phase === 'playing' && this.sim) {
          this.sim.setPlayerController(playerId, 'remote', existing.name);
          this.sendRaw(client.ws, {
            t: 'match_start',
            v: PROTOCOL_VERSION,
            yourPlayerId: playerId,
            initialState: this.sim.state,
            serverTick: this.sim.state.tick,
          });
          this.broadcast({
            t: 'player_reconnected',
            v: PROTOCOL_VERSION,
            playerId,
            name: existing.name,
          });
          if (!this.loopTimer) {
            this.startMatchLoop();
          }
        }

        await this.persistMeta();
        this.broadcastRoomState();
        return;
      }

      // New member joining this room: check room capacity & phase
      if (this.phase === 'playing') {
        this.sendRaw(client.ws, {
          t: 'error',
          v: PROTOCOL_VERSION,
          code: 'MATCH_IN_PROGRESS',
          message: 'Esta partida já está em andamento.',
        });
        this.safeClose(client.ws, 4003, 'Partida em andamento.');
        return;
      }

      const maxPlayers = this.getEffectiveMaxPlayers();
      const freeSlot = this.members.size < maxPlayers ? this.findFirstFreeSlot() : null;
      if (!freeSlot) {
        this.sendRaw(client.ws, {
          t: 'error',
          v: PROTOCOL_VERSION,
          code: 'ROOM_FULL',
          message: 'Esta sala já está lotada.',
        });
        this.safeClose(client.ws, 4002, 'Sala lotada.');
        return;
      }

      client.clientId = msg.clientId;
      client.name = sanitizedName;
      client.authenticated = true;
      client.inputQueue.reset();
      this.clientsById.set(client.clientId, client);
      this.writeAttachment(client.ws, {
        clientId: client.clientId,
        name: client.name,
        authenticated: true,
      });

      const member: PersistedMemberMeta = {
        clientId: client.clientId,
        name: sanitizedName,
        team: freeSlot.team,
        slotIndex: freeSlot.slotIndex,
        ready: false,
        connected: true,
        disconnectedAt: null,
      };
      this.members.set(client.clientId, member);

      if (!this.hostId || !this.members.has(this.hostId) || !this.members.get(this.hostId)?.connected) {
        this.hostId = client.clientId;
      }

      this.sendRaw(client.ws, {
        t: 'welcome',
        v: PROTOCOL_VERSION,
        clientId: client.clientId,
        serverTime: Date.now(),
      });
      await this.persistMeta();
      this.broadcastRoomState();
      return;
    }

    if (!client.authenticated) {
      this.sendRaw(client.ws, {
        t: 'error',
        v: PROTOCOL_VERSION,
        code: 'NOT_AUTHENTICATED',
        message: 'Envie "hello" antes de outras mensagens.',
      });
      return;
    }

    switch (msg.t) {
      case 'create_room':
      case 'update_room_config': {
        if (this.phase !== 'lobby') {
          this.sendError(client.ws, 'NOT_IN_LOBBY', 'Configuração só pode mudar no lobby.');
          return;
        }
        if (client.clientId !== this.hostId) {
          this.sendError(client.ws, 'NOT_HOST', 'Apenas o host pode alterar as configurações da sala.');
          return;
        }
        const maxSlots = Math.min(this.maxWebSockets, msg.config.teamFormat * 2);
        if (this.members.size > maxSlots) {
          this.sendError(
            client.ws,
            'TOO_MANY_PLAYERS',
            `Há ${this.members.size} jogadores na sala; escolha um formato maior.`
          );
          return;
        }
        const prevFormat = this.config.teamFormat;
        this.config = { ...msg.config };
        if (
          msg.t === 'update_room_config' &&
          this.config.teamFormat > prevFormat &&
          this.members.size < this.config.teamFormat * 2
        ) {
          this.config.fillWithBots = true;
        }
        // Reposition any member displaced by a smaller teamFormat
        for (const m of this.members.values()) {
          if (m.slotIndex >= this.config.teamFormat) {
            const free = this.findFirstFreeSlot(m.clientId);
            if (free) {
              m.team = free.team;
              m.slotIndex = free.slotIndex;
            }
          }
        }
        await this.persistMeta();
        this.broadcastRoomState();
        break;
      }

      case 'join_room': {
        this.broadcastRoomState();
        break;
      }

      case 'leave_room': {
        await this.handleDisconnect(client.ws, true);
        this.safeClose(client.ws, 1000, 'Saiu da sala.');
        break;
      }

      case 'choose_slot': {
        if (this.phase !== 'lobby') {
          this.sendError(client.ws, 'NOT_IN_LOBBY', 'Só é possível trocar de posição no lobby.');
          return;
        }
        const member = this.members.get(client.clientId);
        if (!member) return;
        if (msg.slotIndex < 0 || msg.slotIndex >= this.config.teamFormat) {
          this.sendError(client.ws, 'INVALID_SLOT', 'Posição inválida para o formato atual.');
          return;
        }
        for (const other of this.members.values()) {
          if (other.clientId !== client.clientId && other.team === msg.team && other.slotIndex === msg.slotIndex) {
            this.sendError(client.ws, 'SLOT_TAKEN', 'Esta posição já está ocupada.');
            return;
          }
        }
        member.team = msg.team;
        member.slotIndex = msg.slotIndex;
        await this.persistMeta();
        this.broadcastRoomState();
        break;
      }

      case 'set_ready': {
        if (this.phase !== 'lobby') {
          this.sendError(client.ws, 'NOT_IN_LOBBY', 'Pronto só pode ser alterado no lobby.');
          return;
        }
        const member = this.members.get(client.clientId);
        if (!member) return;
        member.ready = msg.ready;
        await this.persistMeta();
        this.broadcastRoomState();
        break;
      }

      case 'start_match': {
        if (this.phase !== 'lobby') {
          this.sendError(client.ws, 'ALREADY_STARTED', 'A partida já está em andamento.');
          return;
        }
        if (client.clientId !== this.hostId) {
          this.sendError(client.ws, 'NOT_HOST', 'Apenas o host pode iniciar a partida.');
          return;
        }
        const hostMember = this.members.get(client.clientId);
        if (hostMember) hostMember.ready = true;

        const connectedMembers = Array.from(this.members.values()).filter((m) => m.connected);
        if (connectedMembers.length === 0) {
          this.sendError(client.ws, 'NO_PLAYERS', 'Sem jogadores conectados.');
          return;
        }
        const notReady = connectedMembers.filter((m) => m.clientId !== this.hostId && !m.ready);
        if (notReady.length > 0) {
          this.sendError(
            client.ws,
            'NOT_ALL_READY',
            'Todos os jogadores precisam marcar "Pronto" antes de iniciar.'
          );
          return;
        }
        const totalSlots = this.config.teamFormat * 2;
        if (!this.config.fillWithBots && connectedMembers.length < totalSlots) {
          this.sendError(
            client.ws,
            'SLOTS_OPEN',
            'Ative "🤖 +Bots" ou aguarde todos os slots serem preenchidos.'
          );
          return;
        }

        this.beginAuthoritativeMatch();
        break;
      }

      case 'input': {
        if (!this.allowInputMessage(client)) return;
        const sanitized = msg.inputs.map((c) => ({
          seq: c.seq,
          tick: c.tick,
          input: sanitizePlayerInput(c.input),
        }));
        client.inputQueue.enqueueBatch(sanitized);
        break;
      }

      case 'chat': {
        if (!this.allowChatMessage(client)) {
          this.sendError(client.ws, 'RATE_LIMITED', 'Aguarde um instante antes de enviar outra mensagem.');
          return;
        }
        const clean = sanitizeChatText(msg.text);
        if (!clean) return;
        this.broadcast({
          t: 'chat',
          v: PROTOCOL_VERSION,
          message: {
            senderId: client.clientId,
            senderName: client.name,
            text: clean,
            timestamp: Date.now(),
          },
        });
        break;
      }

      case 'request_rematch': {
        if (this.phase !== 'ended') {
          this.sendError(client.ws, 'NOT_ENDED', 'Revanche só está disponível ao final da partida.');
          return;
        }
        if (!this.members.has(client.clientId)) return;
        this.rematchVotes.add(client.clientId);
        const connectedIds = Array.from(this.members.values())
          .filter((m) => m.connected)
          .map((m) => m.clientId);
        if (connectedIds.length > 0 && connectedIds.every((id) => this.rematchVotes.has(id))) {
          this.beginAuthoritativeMatch();
        } else {
          this.broadcastRoomState();
        }
        break;
      }

      case 'rtc_signal': {
        const target = this.clientsById.get(msg.toClientId);
        if (target && target.authenticated) {
          this.sendRaw(target.ws, {
            t: 'rtc_signal',
            v: PROTOCOL_VERSION,
            fromClientId: client.clientId,
            signal: msg.signal,
          });
        }
        break;
      }

      case 'list_rooms':
      case 'quick_match':
      case 'pause_vote':
      case 'ping':
        break;
    }
  }

  private async handleDisconnect(ws: WebSocket, intentional: boolean): Promise<void> {
    const client = this.clientsByWs.get(ws);
    this.clientsByWs.delete(ws);

    if (!client || !client.authenticated) {
      await this.scheduleHibernateCleanupIfEmpty();
      return;
    }

    if (this.clientsById.get(client.clientId)?.ws === ws) {
      this.clientsById.delete(client.clientId);
    }

    const member = this.members.get(client.clientId);
    if (!member) {
      await this.scheduleHibernateCleanupIfEmpty();
      return;
    }

    const playerId = `${member.team}-${member.slotIndex}`;
    const now = Date.now();

    if (!intentional && this.phase === 'playing' && this.sim) {
      member.connected = false;
      member.disconnectedAt = now;
      this.sim.setPlayerController(playerId, 'bot', `${member.name} (Bot)`);
      this.broadcast({
        t: 'player_left',
        v: PROTOCOL_VERSION,
        playerId,
        name: member.name,
      });
      this.transferHostIfNeeded();

      if (this.getConnectedMemberCount() === 0) {
        this.stopMatchLoop();
      }
      await this.persistMeta();
      this.broadcastRoomState();
      await this.ctx.storage.setAlarm(now + GAME_CONFIG.net.reconnectGraceMs);
      return;
    }

    this.members.delete(client.clientId);
    this.rematchVotes.delete(client.clientId);

    if (this.phase === 'playing' && this.sim) {
      this.sim.setPlayerController(
        playerId,
        'bot',
        member.team === 'A'
          ? BOT_FILL_NAMES_A[member.slotIndex % BOT_FILL_NAMES_A.length]
          : BOT_FILL_NAMES_B[member.slotIndex % BOT_FILL_NAMES_B.length]
      );
      this.broadcast({
        t: 'player_left',
        v: PROTOCOL_VERSION,
        playerId,
        name: member.name,
      });
    }

    this.transferHostIfNeeded();

    if (this.getConnectedMemberCount() === 0) {
      this.stopMatchLoop();
      this.sim = null;
      this.phase = 'lobby';
      await this.persistMeta();
      await this.scheduleHibernateCleanupIfEmpty();
    } else {
      await this.persistMeta();
      this.broadcastRoomState();
    }
  }

  private beginAuthoritativeMatch(): void {
    this.stopMatchLoop();
    this.rematchVotes.clear();
    this.botController.reset();

    const slotSeeds: PlayerSlotSeed[] = [];
    for (const team of ['A', 'B'] as const) {
      for (let slotIndex = 0; slotIndex < this.config.teamFormat; slotIndex++) {
        const m = this.findMemberAtSlot(team, slotIndex);
        if (m && m.connected) {
          this.clientsById.get(m.clientId)?.inputQueue.reset();
          slotSeeds.push({
            team,
            slotIndex,
            name: m.name,
            controller: 'remote',
          });
        } else {
          const botName =
            team === 'A'
              ? BOT_FILL_NAMES_A[slotIndex % BOT_FILL_NAMES_A.length]
              : BOT_FILL_NAMES_B[slotIndex % BOT_FILL_NAMES_B.length];
          slotSeeds.push({
            team,
            slotIndex,
            name: botName,
            controller: 'bot',
          });
        }
      }
    }

    const matchCfg: MatchConfig = {
      playerName: 'Online DO',
      teamFormat: this.config.teamFormat,
      difficulty: this.config.difficulty,
      pointsPerSet: this.config.pointsPerSet,
      bestOf: this.config.bestOf,
      switchSides: this.config.switchSides,
      slots: slotSeeds,
      teamNames: {
        A: 'Time A (Praia)',
        B: 'Time B (Sol)',
      },
    };

    this.sim = new MatchSim(matchCfg);
    this.sim.spikeSlowMoEnabled = true;
    this.phase = 'playing';
    this.lastBroadcastPhase = '';
    this.lastBroadcastScoreKey = '';

    for (const m of this.members.values()) {
      const rt = this.clientsById.get(m.clientId);
      if (m.connected && rt) {
        this.sendRaw(rt.ws, {
          t: 'match_start',
          v: PROTOCOL_VERSION,
          yourPlayerId: `${m.team}-${m.slotIndex}`,
          initialState: this.sim.state,
          serverTick: this.sim.state.tick,
        });
      }
    }

    this.broadcastRoomState();
    this.startMatchLoop();
  }

  private startMatchLoop(): void {
    this.lastLoopMs = performance.now();
    this.accumulatorSec = 0;
    this.snapshotAccumSec = 0;

    this.loopTimer = setInterval(() => {
      const now = performance.now();
      const rawDt = Math.min(0.1, Math.max(0, (now - this.lastLoopMs) / 1000));
      this.lastLoopMs = now;
      this.accumulatorSec += rawDt;

      let steps = 0;
      while (this.accumulatorSec >= this.fixedDt && steps < 5) {
        this.stepAuthoritativeTick();
        this.accumulatorSec -= this.fixedDt;
        steps++;
        if (this.phase !== 'playing') break;
      }
      if (steps >= 5) {
        this.accumulatorSec = 0;
      }
    }, 16);
  }

  private stopMatchLoop(): void {
    if (this.loopTimer !== null) {
      clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
  }

  // --- Hibernation State Persistence & Recovery ---

  private async ensureLoaded(): Promise<void> {
    if (this.loaded) return;
    this.loaded = true;

    const saved = await this.ctx.storage.get<PersistedSalaMeta>('room_meta');
    if (saved) {
      this.code = saved.code;
      this.hostId = saved.hostId;
      this.config = { ...saved.config };
      this.maxWebSockets = saved.maxWebSockets ?? 8;
      this.members.clear();
      for (const m of saved.members) {
        this.members.set(m.clientId, { ...m });
      }
    }

    // Rehydrate runtime maps from any surviving hibernated WebSockets
    for (const ws of this.ctx.getWebSockets()) {
      const att = this.readAttachment(ws);
      if (att) {
        this.registerRuntimeSocket(ws, att);
      }
    }
  }

  private async persistMeta(): Promise<void> {
    const meta: PersistedSalaMeta = {
      code: this.code,
      hostId: this.hostId,
      config: { ...this.config },
      maxWebSockets: this.maxWebSockets,
      members: Array.from(this.members.values()),
    };
    await this.ctx.storage.put('room_meta', meta);
  }

  private async scheduleHibernateCleanupIfEmpty(): Promise<void> {
    if (this.getConnectedSocketCount() === 0 && this.getConnectedMemberCount() === 0) {
      this.stopMatchLoop();
      try {
        await this.ctx.storage.setAlarm(Date.now() + GAME_CONFIG.net.emptyRoomTtlMs);
      } catch {
        // ignore
      }
    }
  }

  private registerRuntimeSocket(ws: WebSocket, att: SalaSocketAttachment): RuntimeClient {
    const rt: RuntimeClient = {
      ws,
      clientId: att.clientId,
      name: att.name,
      authenticated: att.authenticated,
      inputQueue: new ClientInputQueue(),
      inputTimestamps: [],
      chatTimestamps: [],
      rttMs: 0,
    };
    this.clientsByWs.set(ws, rt);
    if (att.authenticated && att.clientId) {
      this.clientsById.set(att.clientId, rt);
    }
    return rt;
  }

  private ensureRuntimeSocket(ws: WebSocket): RuntimeClient {
    const existing = this.clientsByWs.get(ws);
    if (existing) return existing;
    const att = this.readAttachment(ws) ?? { clientId: '', name: '', authenticated: false };
    return this.registerRuntimeSocket(ws, att);
  }

  private writeAttachment(ws: WebSocket, att: SalaSocketAttachment): void {
    const hibWs = ws as WebSocket & { serializeAttachment?: (v: unknown) => void };
    hibWs.serializeAttachment?.(att);
  }

  private readAttachment(ws: WebSocket): SalaSocketAttachment | null {
    const hibWs = ws as WebSocket & { deserializeAttachment?: () => unknown };
    const raw = hibWs.deserializeAttachment?.();
    if (raw && typeof raw === 'object' && 'clientId' in raw) {
      return raw as SalaSocketAttachment;
    }
    return null;
  }

  // --- Helpers ---

  private getEffectiveMaxPlayers(): number {
    return Math.min(this.maxWebSockets, this.config.teamFormat * 2);
  }

  private getConnectedSocketCount(): number {
    return this.ctx.getWebSockets().length;
  }

  private getConnectedMemberCount(): number {
    let n = 0;
    for (const m of this.members.values()) {
      if (m.connected) n++;
    }
    return n;
  }

  private findMemberAtSlot(team: TeamId, slotIndex: number): PersistedMemberMeta | undefined {
    for (const m of this.members.values()) {
      if (m.team === team && m.slotIndex === slotIndex) return m;
    }
    return undefined;
  }

  private findFirstFreeSlot(ignoreClientId?: string): { team: TeamId; slotIndex: number } | null {
    for (let slotIndex = 0; slotIndex < this.config.teamFormat; slotIndex++) {
      for (const team of ['A', 'B'] as const) {
        const occ = this.findMemberAtSlot(team, slotIndex);
        if (!occ || occ.clientId === ignoreClientId) {
          return { team, slotIndex };
        }
      }
    }
    return null;
  }

  private transferHostIfNeeded(): void {
    const cur = this.members.get(this.hostId);
    if (cur && cur.connected) return;
    for (const m of this.members.values()) {
      if (m.connected) {
        this.hostId = m.clientId;
        return;
      }
    }
  }

  private allowInputMessage(client: RuntimeClient, nowMs = Date.now()): boolean {
    const cutoff = nowMs - 1000;
    while (client.inputTimestamps.length > 0 && client.inputTimestamps[0] < cutoff) {
      client.inputTimestamps.shift();
    }
    if (client.inputTimestamps.length >= SALA_MAX_INPUTS_PER_SEC) {
      return false;
    }
    client.inputTimestamps.push(nowMs);
    return true;
  }

  private allowChatMessage(client: RuntimeClient, nowMs = Date.now()): boolean {
    const cutoff = nowMs - 10_000;
    while (client.chatTimestamps.length > 0 && client.chatTimestamps[0] < cutoff) {
      client.chatTimestamps.shift();
    }
    if (client.chatTimestamps.length >= GAME_CONFIG.net.maxChatPer10Sec) {
      return false;
    }
    client.chatTimestamps.push(nowMs);
    return true;
  }

  private broadcastRoomState(): void {
    this.broadcast({
      t: 'room_state',
      v: PROTOCOL_VERSION,
      room: this.getRoomStatePayload(),
    });
  }

  private broadcast(msg: ServerMessage): void {
    const payload = JSON.stringify(msg);
    for (const m of this.members.values()) {
      if (!m.connected) continue;
      const rt = this.clientsById.get(m.clientId);
      if (rt) {
        try {
          rt.ws.send(payload);
        } catch {
          // ignore closed sockets
        }
      }
    }
  }

  private sendError(ws: WebSocket, code: string, message: string): void {
    this.sendRaw(ws, { t: 'error', v: PROTOCOL_VERSION, code, message });
  }

  private sendRaw(ws: WebSocket, payload: unknown): void {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // ignore closed socket
    }
  }

  private safeClose(ws: WebSocket, code: number, reason: string): void {
    try {
      ws.close(code, reason);
    } catch {
      // ignore
    }
  }
}

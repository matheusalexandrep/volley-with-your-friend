import { BotController } from '../src/ai/BotController';
import { GAME_CONFIG } from '../src/game/config';
import type {
  MatchConfig,
  PlayerInput,
  PlayerSlotSeed,
  TeamId,
} from '../src/game/types';
import {
  extractMatchSnapshot,
  PROTOCOL_VERSION,
  sanitizeChatText,
  type MatchConfigOnline,
  type PublicRoomSummary,
  type RoomPhase,
  type RoomSlotInfo,
  type RoomStatePayload,
  type ServerMessage,
} from '../src/net/protocol';
import { MatchSim } from '../src/sim/MatchSim';
import type { ClientSession } from './ClientSession';
import type { MatchParticipantSummary, OnlineMatchRecordInput } from './db/client';

const BOT_FILL_NAMES_A = ['Bot Léo', 'Bot Caio', 'Bot Bia', 'Bot Duda'];
const BOT_FILL_NAMES_B = ['Bot Vini', 'Bot Rafa', 'Bot Nina', 'Bot Téo'];

export interface RoomMember {
  clientId: string;
  name: string;
  team: TeamId;
  slotIndex: number;
  ready: boolean;
  connected: boolean;
  disconnectedAt: number | null;
  session: ClientSession | null;
}

export class Room {
  public readonly code: string;
  public hostId: string;
  public config: MatchConfigOnline;
  public phase: RoomPhase = 'lobby';
  public emptySince: number | null = null;

  private readonly members = new Map<string, RoomMember>();
  private readonly rematchVotes = new Set<string>();
  private sim: MatchSim | null = null;
  private botController = new BotController();

  private loopTimer: ReturnType<typeof setInterval> | null = null;
  private lastLoopMs = 0;
  private accumulatorSec = 0;
  private snapshotAccumSec = 0;

  private readonly fixedDt = 1 / GAME_CONFIG.tickRate;
  private readonly snapshotIntervalSec = 1 / GAME_CONFIG.net.snapshotRateHz;
  private readonly onMemberRemoved?: (clientId: string, code: string) => void;
  private readonly onMatchEnded?: (record: OnlineMatchRecordInput) => void;

  constructor(
    code: string,
    hostSession: ClientSession,
    config: MatchConfigOnline,
    onMemberRemoved?: (clientId: string, code: string) => void,
    onMatchEnded?: (record: OnlineMatchRecordInput) => void
  ) {
    this.code = code;
    this.hostId = hostSession.clientId;
    this.config = { ...config };
    this.onMemberRemoved = onMemberRemoved;
    this.onMatchEnded = onMatchEnded;
    this.addClient(hostSession);
  }

  public getConnectedCount(): number {
    let count = 0;
    for (const m of this.members.values()) {
      if (m.connected) count++;
    }
    return count;
  }

  public getMemberCount(): number {
    return this.members.size;
  }

  public hasClient(clientId: string): boolean {
    return this.members.has(clientId);
  }

  public isOpenForQuickMatch(): boolean {
    if (!this.config.isPublic || this.phase !== 'lobby') return false;
    return this.findFirstFreeSlot() !== null;
  }

  public getPublicSummary(): PublicRoomSummary {
    const host = this.members.get(this.hostId);
    let connectedHumans = 0;
    for (const m of this.members.values()) {
      if (m.connected) connectedHumans++;
    }
    return {
      code: this.code,
      hostName: host?.name ?? 'Host',
      teamFormat: this.config.teamFormat,
      pointsPerSet: this.config.pointsPerSet,
      bestOf: this.config.bestOf,
      difficulty: this.config.difficulty,
      fillWithBots: this.config.fillWithBots,
      humanCount: connectedHumans,
      maxPlayers: this.config.teamFormat * 2,
      phase: this.phase,
    };
  }

  public getPlayerId(team: TeamId, slotIndex: number): string {
    return `${team}-${slotIndex}`;
  }

  public addClient(session: ClientSession): { ok: true; reconnected: boolean } | { ok: false; code: string; message: string } {
    // Reconnection path for existing member
    const existing = this.members.get(session.clientId);
    if (existing) {
      existing.session = session;
      existing.connected = true;
      existing.disconnectedAt = null;
      existing.name = session.name;
      session.roomCode = this.code;
      session.inputQueue.reset();
      this.emptySince = null;

      const playerId = this.getPlayerId(existing.team, existing.slotIndex);
      if (this.phase === 'playing' && this.sim) {
        this.sim.setPlayerController(playerId, 'remote', existing.name);
        session.send({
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
      }
      this.broadcastRoomState();
      return { ok: true, reconnected: true };
    }

    if (this.phase !== 'lobby') {
      return {
        ok: false,
        code: 'MATCH_IN_PROGRESS',
        message: 'A partida desta sala já começou.',
      };
    }

    const freeSlot = this.findFirstFreeSlot();
    if (!freeSlot) {
      return {
        ok: false,
        code: 'ROOM_FULL',
        message: 'Esta sala já está lotada.',
      };
    }

    const member: RoomMember = {
      clientId: session.clientId,
      name: session.name,
      team: freeSlot.team,
      slotIndex: freeSlot.slotIndex,
      ready: false,
      connected: true,
      disconnectedAt: null,
      session,
    };

    this.members.set(session.clientId, member);
    session.roomCode = this.code;
    session.inputQueue.reset();
    this.emptySince = null;

    if (!this.members.has(this.hostId) || !this.members.get(this.hostId)?.connected) {
      this.hostId = session.clientId;
    }

    this.broadcastRoomState();
    return { ok: true, reconnected: false };
  }

  public removeClient(clientId: string, intentional: boolean, nowMs = Date.now()): void {
    const member = this.members.get(clientId);
    if (!member) return;

    const playerId = this.getPlayerId(member.team, member.slotIndex);
    if (member.session) {
      member.session.roomCode = null;
      member.session = null;
    }

    // During active match, accidental disconnect keeps slot reserved for reconnectGraceMs
    // and hands immediate control to a bot so the match continues smoothly.
    if (!intentional && this.phase === 'playing' && this.sim) {
      member.connected = false;
      member.disconnectedAt = nowMs;
      this.sim.setPlayerController(playerId, 'bot', `${member.name} (Bot)`);
      this.broadcast({
        t: 'player_left',
        v: PROTOCOL_VERSION,
        playerId,
        name: member.name,
      });
      this.transferHostIfNeeded();
      if (this.getConnectedCount() === 0) {
        this.emptySince = nowMs;
      }
      this.broadcastRoomState();
      return;
    }

    // Immediate removal in lobby, ended phase, or explicit leave_room
    this.members.delete(clientId);
    this.rematchVotes.delete(clientId);
    this.onMemberRemoved?.(clientId, this.code);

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

    if (this.getConnectedCount() === 0) {
      this.emptySince = nowMs;
      this.stopMatchLoop();
    } else {
      this.broadcastRoomState();
    }
  }

  public chooseSlot(
    clientId: string,
    team: TeamId,
    slotIndex: number
  ): { ok: true } | { ok: false; code: string; message: string } {
    if (this.phase !== 'lobby') {
      return { ok: false, code: 'NOT_IN_LOBBY', message: 'Só é possível trocar de posição no lobby.' };
    }
    const member = this.members.get(clientId);
    if (!member) return { ok: false, code: 'NOT_IN_ROOM', message: 'Jogador não está na sala.' };
    if (slotIndex < 0 || slotIndex >= this.config.teamFormat) {
      return { ok: false, code: 'INVALID_SLOT', message: 'Posição inválida para o formato atual.' };
    }
    for (const other of this.members.values()) {
      if (other.clientId !== clientId && other.team === team && other.slotIndex === slotIndex) {
        return { ok: false, code: 'SLOT_TAKEN', message: 'Esta posição já está ocupada.' };
      }
    }

    member.team = team;
    member.slotIndex = slotIndex;
    this.broadcastRoomState();
    return { ok: true };
  }

  public setReady(clientId: string, ready: boolean): { ok: true } | { ok: false; code: string; message: string } {
    if (this.phase !== 'lobby') {
      return { ok: false, code: 'NOT_IN_LOBBY', message: 'Pronto só pode ser alterado no lobby.' };
    }
    const member = this.members.get(clientId);
    if (!member) return { ok: false, code: 'NOT_IN_ROOM', message: 'Jogador não está na sala.' };
    member.ready = ready;
    this.broadcastRoomState();
    return { ok: true };
  }

  public updateConfig(
    clientId: string,
    newConfig: MatchConfigOnline
  ): { ok: true } | { ok: false; code: string; message: string } {
    if (this.phase !== 'lobby') {
      return { ok: false, code: 'NOT_IN_LOBBY', message: 'Configuração só pode mudar no lobby.' };
    }
    if (clientId !== this.hostId) {
      return { ok: false, code: 'NOT_HOST', message: 'Apenas o host pode alterar as configurações da sala.' };
    }
    const maxSlots = newConfig.teamFormat * 2;
    if (this.members.size > maxSlots) {
      return {
        ok: false,
        code: 'TOO_MANY_PLAYERS',
        message: `Há ${this.members.size} jogadores na sala; escolha um formato maior.`,
      };
    }

    const prevFormat = this.config.teamFormat;
    this.config = { ...newConfig };
    // Auto-enable bot fill when expanding team size with open slots (e.g., 2 humans switching 1v1 -> 2v2)
    if (this.config.teamFormat > prevFormat && this.members.size < this.config.teamFormat * 2) {
      this.config.fillWithBots = true;
    }

    // Reposition any member whose slotIndex exceeds the new teamFormat
    const displaced: RoomMember[] = [];
    for (const m of this.members.values()) {
      if (m.slotIndex >= this.config.teamFormat) {
        displaced.push(m);
      }
    }
    for (const m of displaced) {
      const free = this.findFirstFreeSlot(m.clientId);
      if (free) {
        m.team = free.team;
        m.slotIndex = free.slotIndex;
      }
    }

    this.broadcastRoomState();
    return { ok: true };
  }

  public startMatch(
    clientId: string
  ): { ok: true } | { ok: false; code: string; message: string } {
    if (this.phase !== 'lobby') {
      return { ok: false, code: 'ALREADY_STARTED', message: 'A partida já está em andamento.' };
    }
    if (clientId !== this.hostId) {
      return { ok: false, code: 'NOT_HOST', message: 'Apenas o host pode iniciar a partida.' };
    }

    const hostMember = this.members.get(clientId);
    if (hostMember) {
      hostMember.ready = true;
    }

    const connectedMembers = Array.from(this.members.values()).filter((m) => m.connected);
    if (connectedMembers.length === 0) {
      return { ok: false, code: 'NO_PLAYERS', message: 'Sem jogadores conectados.' };
    }
    const notReady = connectedMembers.filter((m) => m.clientId !== this.hostId && !m.ready);
    if (notReady.length > 0) {
      return {
        ok: false,
        code: 'NOT_ALL_READY',
        message: 'Todos os jogadores precisam marcar "Pronto" antes de iniciar.',
      };
    }

    const totalSlots = this.config.teamFormat * 2;
    if (!this.config.fillWithBots && connectedMembers.length < totalSlots) {
      return {
        ok: false,
        code: 'SLOTS_OPEN',
        message: 'Ative "🤖 +Bots" ou aguarde todos os slots serem preenchidos.',
      };
    }

    this.beginAuthoritativeMatch();
    return { ok: true };
  }

  public handleChat(session: ClientSession, rawText: string): { ok: true } | { ok: false; code: string; message: string } {
    if (!session.allowChatMessage()) {
      return { ok: false, code: 'RATE_LIMITED', message: 'Aguarde um instante antes de enviar outra mensagem.' };
    }
    const text = sanitizeChatText(rawText);
    if (!text) return { ok: true };

    this.broadcast({
      t: 'chat',
      v: PROTOCOL_VERSION,
      message: {
        senderId: session.clientId,
        senderName: session.name,
        text,
        timestamp: Date.now(),
      },
    });
    return { ok: true };
  }

  public requestRematch(clientId: string): { ok: true } | { ok: false; code: string; message: string } {
    if (this.phase !== 'ended') {
      return { ok: false, code: 'MATCH_NOT_ENDED', message: 'A partida ainda não terminou.' };
    }
    if (!this.members.has(clientId)) {
      return { ok: false, code: 'NOT_IN_ROOM', message: 'Jogador não está na sala.' };
    }

    this.rematchVotes.add(clientId);
    const connectedIds = Array.from(this.members.values())
      .filter((m) => m.connected)
      .map((m) => m.clientId);

    if (connectedIds.length > 0 && connectedIds.every((id) => this.rematchVotes.has(id))) {
      this.beginAuthoritativeMatch();
    } else {
      this.broadcastRoomState();
    }
    return { ok: true };
  }

  /** Periodic cleanup for expired reconnect grace timers */
  public sweepExpiredMembers(nowMs = Date.now()): void {
    const expired: string[] = [];
    for (const m of this.members.values()) {
      if (
        !m.connected &&
        m.disconnectedAt !== null &&
        nowMs - m.disconnectedAt >= GAME_CONFIG.net.reconnectGraceMs
      ) {
        expired.push(m.clientId);
      }
    }
    for (const id of expired) {
      this.members.delete(id);
      this.rematchVotes.delete(id);
      this.onMemberRemoved?.(id, this.code);
    }
    if (expired.length > 0) {
      this.broadcastRoomState();
    }
  }

  public getRoomStatePayload(): RoomStatePayload {
    const slots: RoomSlotInfo[] = [];
    for (const team of ['A', 'B'] as const) {
      for (let slotIndex = 0; slotIndex < this.config.teamFormat; slotIndex++) {
        const playerId = this.getPlayerId(team, slotIndex);
        const member = this.findMemberAtSlot(team, slotIndex);
        if (member) {
          slots.push({
            team,
            slotIndex,
            playerId,
            clientId: member.clientId,
            name: member.name,
            isBot: false,
            ready: member.ready,
            connected: member.connected,
            rttMs: member.session?.rttMs ?? 0,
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

  public dispose(): void {
    this.stopMatchLoop();
    this.members.clear();
  }

  /** Exposed for deterministic tests to step the authoritative room directly */
  public stepAuthoritativeTick(): void {
    if (!this.sim || this.phase !== 'playing') return;

    const inputs = new Map<string, PlayerInput>();

    // Collect human inputs from connected client queues
    for (const m of this.members.values()) {
      if (m.connected && m.session) {
        const pid = this.getPlayerId(m.team, m.slotIndex);
        inputs.set(pid, m.session.inputQueue.consumeForTick());
      }
    }

    const inChargeSlowMo = Boolean(this.sim.state.spikeCharge?.useSlowMo);
    const simDt = inChargeSlowMo
      ? this.fixedDt * GAME_CONFIG.touch.spike.spikeSlowMoTimeScale
      : this.fixedDt;

    // Bots fill remaining slots (and temporarily disconnected human slots)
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
    // During active spike charge, send at ~30 Hz so defenders see the ground marker smoothly without saturating WS
    const targetSnapInterval =
      this.sim.state.spikeCharge !== null
        ? Math.min(this.snapshotIntervalSec, 1 / 30)
        : this.snapshotIntervalSec;
    if (this.snapshotAccumSec >= targetSnapInterval - 1e-6 || events.length > 0) {
      this.snapshotAccumSec = 0;
      const snap = extractMatchSnapshot(this.sim.state);
      for (const m of this.members.values()) {
        if (m.connected && m.session) {
          m.session.send({
            t: 'snapshot',
            v: PROTOCOL_VERSION,
            tick: snap.tick,
            lastProcessedSeq: m.session.inputQueue.lastProcessedSeq,
            state: snap,
          });
        }
      }
    }

    if (this.sim.state.phase === 'match_over') {
      this.phase = 'ended';
      this.rematchVotes.clear();
      this.stopMatchLoop();
      const finalState = this.sim.state;
      const participants: MatchParticipantSummary[] = [];
      for (const team of ['A', 'B'] as const) {
        for (let slotIndex = 0; slotIndex < this.config.teamFormat; slotIndex++) {
          const member = this.findMemberAtSlot(team, slotIndex);
          const playerId = this.getPlayerId(team, slotIndex);
          if (member) {
            participants.push({
              clientId: member.clientId,
              playerId,
              name: member.name,
              team,
              isBot: false,
            });
          } else {
            const pState = finalState.players.find((p) => p.id === playerId);
            participants.push({
              clientId: null,
              playerId,
              name: pState?.name ?? 'Bot',
              team,
              isBot: true,
            });
          }
        }
      }
      this.onMatchEnded?.({
        roomCode: this.code,
        finalState,
        participants,
      });
      this.broadcast({
        t: 'match_end',
        v: PROTOCOL_VERSION,
        finalState,
        rematchVotes: [],
      });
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
          m.session?.inputQueue.reset();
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
      playerName: 'Online',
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
    // Shared 0.5x spike slow-mo applies to ALL players in the room (attacker & defenders)
    this.sim.spikeSlowMoEnabled = true;
    this.phase = 'playing';

    for (const m of this.members.values()) {
      if (m.connected && m.session) {
        m.session.send({
          t: 'match_start',
          v: PROTOCOL_VERSION,
          yourPlayerId: this.getPlayerId(m.team, m.slotIndex),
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

    // 16ms timer with performance.now() fixed-timestep accumulator (60 Hz authoritative sim, low CPU/WS overhead)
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

  private findMemberAtSlot(team: TeamId, slotIndex: number): RoomMember | undefined {
    for (const m of this.members.values()) {
      if (m.team === team && m.slotIndex === slotIndex) return m;
    }
    return undefined;
  }

  private findFirstFreeSlot(ignoreClientId?: string): { team: TeamId; slotIndex: number } | null {
    // Balance teams: count current members on A vs B
    let countA = 0;
    let countB = 0;
    for (const m of this.members.values()) {
      if (m.clientId === ignoreClientId) continue;
      if (m.team === 'A') countA++;
      else countB++;
    }
    const order: TeamId[] = countA <= countB ? ['A', 'B'] : ['B', 'A'];
    for (const team of order) {
      for (let slotIndex = 0; slotIndex < this.config.teamFormat; slotIndex++) {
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

  public broadcastRoomState(): void {
    this.broadcast({
      t: 'room_state',
      v: PROTOCOL_VERSION,
      room: this.getRoomStatePayload(),
    });
  }

  private broadcast(msg: ServerMessage): void {
    for (const m of this.members.values()) {
      if (m.connected && m.session) {
        m.session.send(msg);
      }
    }
  }
}

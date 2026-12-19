import { GAME_CONFIG } from '../game/config';
import type { MatchState, TeamId } from '../game/types';
import {
  decodeCompactSnapshot,
  encodeCompactInput,
  type CompactSnapshotWire,
} from './compactCodec';
import type { ConnectionStatus, NetClientCallbacks, NetSimSettings } from './NetClient';
import type { OnlineTransport } from './P2PMesh';
import {
  PROTOCOL_VERSION,
  type InputCommand,
  type MatchConfigOnline,
  type ServerMessage,
} from './protocol';

export type NetMode = 'ws' | 'webrtc';

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateSalaCode(length = 5): string {
  let out = '';
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(length);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < length; i++) {
      out += ROOM_ALPHABET[bytes[i] % ROOM_ALPHABET.length];
    }
    return out;
  }
  for (let i = 0; i < length; i++) {
    out += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
  }
  return out;
}

/**
 * Resolves active multiplayer transport mode behind the `VITE_NET_MODE=ws|webrtc` flag.
 * Also supports `?net=ws` / `?net=webrtc` query override for side-by-side preview benchmarking.
 */
export function resolveNetMode(): NetMode {
  if (typeof window !== 'undefined' && window.location?.search) {
    const q = new URLSearchParams(window.location.search).get('net')?.trim().toLowerCase();
    if (q === 'ws' || q === 'webrtc') return q;
  }
  const envVal = (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_NET_MODE?.trim()
    .toLowerCase();
  if (envVal === 'ws') return 'ws';
  if (envVal === 'webrtc') return 'webrtc';
  return 'webrtc';
}

/**
 * Resolves base WebSocket origin for the per-room Durable Object Worker (`worker-sala`).
 * Uses `VITE_SALA_WS_URL` (or `?sala=...` override for preview tests), falling back to localhost/origin.
 */
export function resolveSalaBaseUrl(): string {
  if (typeof window !== 'undefined' && window.location?.search) {
    const q = new URLSearchParams(window.location.search).get('sala')?.trim();
    if (q && /^wss?:\/\//i.test(q)) {
      return q.replace(/\/+$/, '');
    }
  }
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const salaUrl = env?.VITE_SALA_WS_URL?.trim();
  if (salaUrl) {
    return salaUrl.replace(/\/+$/, '');
  }
  const wsUrl = env?.VITE_WS_URL?.trim();
  if (wsUrl) {
    return wsUrl.replace(/\/ws\/?$/, '').replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined' && window.location) {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}`;
  }
  return `ws://localhost:${GAME_CONFIG.net.defaultServerPort}`;
}

/**
 * Dedicated per-room WebSocket client connecting directly to `/sala/:codigo`
 * on the Cloudflare Durable Object (`Sala`) with:
 * - Compact tuple wire messages (`in_c` at 25-30 Hz, `snap_c` at 25 Hz)
 * - Immediate edge-action flushing (jump/dive/touch never delayed)
 * - Exponential-backoff auto-reconnection to the exact room code & clientId
 */
export class SalaClient implements OnlineTransport {
  public readonly transportKind = 'server' as const;
  public rttMs = 0;
  public simSettings: NetSimSettings = { latencyMs: 0, lossPercent: 0 };

  private readonly baseUrl: string;
  private readonly clientId: string;
  private playerName: string;
  private callbacks: NetClientCallbacks;

  private ws: WebSocket | null = null;
  private currentRoomCode: string | null = null;
  private pendingCreateConfig: MatchConfigOnline | null = null;
  private pendingJoinCode: string | null = null;
  private status: ConnectionStatus = 'disconnected';
  private intentionalClose = false;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private delayedTimers = new Set<ReturnType<typeof setTimeout>>();

  // Compact 25-30 Hz outbound input pacing
  private lastInputSendMs = 0;
  private readonly minInputIntervalMs = 33; // ~30 Hz max steady send rate
  private bufferedInputs: InputCommand[] = [];

  // Base MatchState used to inflate compact `snap_c` snapshots
  private baseMatchState: MatchState | null = null;

  // Telemetry windows
  private packetSizes: number[] = [];
  private snapshotTimes: number[] = [];
  private rttSamples: number[] = [];

  constructor(
    clientId: string,
    playerName: string,
    callbacks: NetClientCallbacks = {},
    baseUrl = resolveSalaBaseUrl()
  ) {
    this.clientId = clientId;
    this.playerName = playerName;
    this.callbacks = callbacks;
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  public getStatus(): ConnectionStatus {
    return this.status;
  }

  public getCurrentRoomCode(): string | null {
    return this.currentRoomCode;
  }

  public setPlayerName(name: string): void {
    this.playerName = name;
  }

  public setNetSim(settings: NetSimSettings): void {
    this.simSettings = {
      latencyMs: Math.max(0, Math.min(500, settings.latencyMs)),
      lossPercent: Math.max(0, Math.min(40, settings.lossPercent)),
    };
  }

  public getRttSamples(): number[] {
    return [...this.rttSamples];
  }

  public getSnapshotsPerSec(nowMs = performance.now()): number {
    const cutoff = nowMs - 1000;
    while (this.snapshotTimes.length > 0 && this.snapshotTimes[0] < cutoff) {
      this.snapshotTimes.shift();
    }
    return this.snapshotTimes.length;
  }

  public getAvgPacketBytes(): number {
    if (this.packetSizes.length === 0) return 0;
    let sum = 0;
    for (const s of this.packetSizes) sum += s;
    return Math.round(sum / this.packetSizes.length);
  }

  // --- Room Lifecycle ---

  public createRoom(config: MatchConfigOnline): void {
    const code = generateSalaCode(5);
    this.pendingCreateConfig = { ...config };
    this.pendingJoinCode = null;
    this.connectToRoom(code);
  }

  public joinRoom(code: string): void {
    const clean = code.trim().toUpperCase();
    this.pendingCreateConfig = null;
    this.pendingJoinCode = clean;
    this.connectToRoom(clean);
  }

  public quickMatch(): void {
    this.pendingCreateConfig = null;
    this.pendingJoinCode = 'QUICK1';
    this.connectToRoom('QUICK1');
  }

  public leaveRoom(): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.sendJson({ t: 'leave_room', v: PROTOCOL_VERSION });
    }
    this.disconnect();
  }

  public disconnect(): void {
    this.intentionalClose = true;
    this.currentRoomCode = null;
    this.pendingCreateConfig = null;
    this.pendingJoinCode = null;
    this.baseMatchState = null;
    this.bufferedInputs = [];
    this.clearTimers();
    if (this.ws) {
      try {
        this.ws.close(1000, 'Client disconnect');
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.setStatus('disconnected');
  }

  public chooseSlot(team: TeamId, slotIndex: number): void {
    this.sendJson({ t: 'choose_slot', v: PROTOCOL_VERSION, team, slotIndex });
  }

  public setReady(ready: boolean): void {
    this.sendJson({ t: 'set_ready', v: PROTOCOL_VERSION, ready });
  }

  public updateRoomConfig(config: MatchConfigOnline): void {
    this.sendJson({ t: 'update_room_config', v: PROTOCOL_VERSION, config });
  }

  public startMatch(): void {
    this.sendJson({ t: 'start_match', v: PROTOCOL_VERSION });
  }

  public sendChat(text: string): void {
    this.sendJson({ t: 'chat', v: PROTOCOL_VERSION, text });
  }

  public requestRematch(): void {
    this.sendJson({ t: 'request_rematch', v: PROTOCOL_VERSION });
  }

  /**
   * Sends compact client inputs at 25-30 Hz while flushing edge actions immediately
   * so jumps, dives, spikes, and sets have zero local queue delay.
   */
  public sendInputs(inputs: InputCommand[]): void {
    if (inputs.length === 0) return;
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

    for (const cmd of inputs) {
      if (!this.bufferedInputs.some((c) => c.seq === cmd.seq)) {
        this.bufferedInputs.push(cmd);
      }
    }
    while (this.bufferedInputs.length > 6) {
      this.bufferedInputs.shift();
    }

    const hasEdge = inputs.some(
      (c) =>
        c.input.jump ||
        c.input.dive ||
        c.input.primaryAction ||
        c.input.secondaryAction
    );
    const now = performance.now();
    if (!hasEdge && now - this.lastInputSendMs < this.minInputIntervalMs) {
      return;
    }

    this.lastInputSendMs = now;
    const batch = this.bufferedInputs;
    this.bufferedInputs = [];

    if (this.simSettings.lossPercent > 0 && Math.random() * 100 < this.simSettings.lossPercent) {
      return;
    }

    const compactPayload = {
      t: 'in_c',
      v: PROTOCOL_VERSION,
      i: batch.map(encodeCompactInput),
    };

    const halfDelay = this.simSettings.latencyMs * 0.5;
    if (halfDelay > 0) {
      const t = setTimeout(() => {
        this.delayedTimers.delete(t);
        this.sendJson(compactPayload);
      }, halfDelay);
      this.delayedTimers.add(t);
    } else {
      this.sendJson(compactPayload);
    }
  }

  // --- Internal WebSocket Connection ---

  private connectToRoom(code: string): void {
    this.clearTimers();
    if (this.ws) {
      this.intentionalClose = true;
      try {
        this.ws.close(1000, 'Switching room');
      } catch {
        // ignore
      }
      this.ws = null;
    }

    this.intentionalClose = false;
    this.currentRoomCode = code;
    this.reconnectAttempts = 0;
    this.rttSamples = [];
    this.openSocket();
  }

  private openSocket(): void {
    if (!this.currentRoomCode) return;
    const wsUrl = `${this.baseUrl}/sala/${encodeURIComponent(this.currentRoomCode)}`;
    this.setStatus(this.reconnectAttempts > 0 ? 'reconnecting' : 'connecting');

    let ws: WebSocket;
    try {
      ws = new WebSocket(wsUrl);
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;

    ws.onopen = () => {
      this.reconnectAttempts = 0;
      this.sendJson({
        t: 'hello',
        v: PROTOCOL_VERSION,
        clientId: this.clientId,
        name: this.playerName,
        protocolVersion: PROTOCOL_VERSION,
      });
      this.startPingLoop();
    };

    ws.onmessage = (event) => {
      if (typeof event.data !== 'string') return;
      this.recordPacketSize(event.data.length);

      let raw: Record<string, unknown>;
      try {
        raw = JSON.parse(event.data) as Record<string, unknown>;
      } catch {
        return;
      }
      if (!raw || typeof raw.t !== 'string') return;

      // Simulated inbound loss for F1 network testing
      if ((raw.t === 'snap_c' || raw.t === 'snapshot') && this.simSettings.lossPercent > 0) {
        if (Math.random() * 100 < this.simSettings.lossPercent) return;
      }

      const halfDelay = this.simSettings.latencyMs * 0.5;
      if (halfDelay > 0 && (raw.t === 'snap_c' || raw.t === 'snapshot' || raw.t === 'events' || raw.t === 'pong')) {
        const t = setTimeout(() => {
          this.delayedTimers.delete(t);
          this.handleIncoming(raw);
        }, halfDelay);
        this.delayedTimers.add(t);
      } else {
        this.handleIncoming(raw);
      }
    };

    ws.onclose = (ev) => {
      this.stopPingLoop();
      if (this.ws === ws) {
        this.ws = null;
      }
      // Do not auto-reconnect on permanent room rejection (version mismatch, room full, match in progress)
      if (ev.code === 4001 || ev.code === 4002 || ev.code === 4003) {
        this.currentRoomCode = null;
        this.setStatus('disconnected');
        return;
      }
      if (!this.intentionalClose && this.currentRoomCode) {
        this.scheduleReconnect();
      } else {
        this.setStatus('disconnected');
      }
    };

    ws.onerror = () => {
      // onclose handles backoff reconnection cleanly
    };
  }

  private handleIncoming(raw: Record<string, unknown>): void {
    // Fast-path compact snapshot (`snap_c`)
    if (raw.t === 'snap_c') {
      if (!this.baseMatchState) return;
      const now = performance.now();
      this.snapshotTimes.push(now);
      const tick = Number(raw.tick ?? 0);
      const seq = Number(raw.seq ?? -1);
      const wire = raw.s as CompactSnapshotWire;
      const snap = decodeCompactSnapshot(wire, this.baseMatchState);
      this.callbacks.onSnapshot?.(tick, seq, snap, now);
      return;
    }

    const msg = raw as unknown as ServerMessage;
    switch (msg.t) {
      case 'welcome':
        this.setStatus('connected');
        this.callbacks.onWelcome?.(msg.clientId, msg.serverTime);
        if (this.pendingCreateConfig) {
          const cfg = this.pendingCreateConfig;
          this.pendingCreateConfig = null;
          this.sendJson({ t: 'create_room', v: PROTOCOL_VERSION, config: cfg });
        } else if (this.pendingJoinCode) {
          const code = this.pendingJoinCode;
          this.pendingJoinCode = null;
          this.sendJson({ t: 'join_room', v: PROTOCOL_VERSION, code });
        }
        break;
      case 'error':
        this.callbacks.onError?.(msg.code, msg.message);
        break;
      case 'room_state':
        this.callbacks.onRoomState?.(msg.room);
        break;
      case 'match_start':
        this.baseMatchState = structuredClone(msg.initialState);
        this.callbacks.onMatchStart?.(msg.yourPlayerId, msg.initialState, msg.serverTick);
        break;
      case 'snapshot': {
        const now = performance.now();
        this.snapshotTimes.push(now);
        this.callbacks.onSnapshot?.(msg.tick, msg.lastProcessedSeq, msg.state, now);
        break;
      }
      case 'events':
        this.callbacks.onEvents?.(msg.tick, msg.events);
        break;
      case 'pong': {
        const sample = Math.max(1, Math.round(performance.now() - msg.clientTime));
        this.rttSamples.push(sample);
        if (this.rttSamples.length > 50) this.rttSamples.shift();
        this.rttMs = this.rttMs === 0 ? sample : Math.round(this.rttMs * 0.65 + sample * 0.35);
        break;
      }
      case 'player_left':
        this.callbacks.onPlayerLeft?.(msg.playerId, msg.name);
        break;
      case 'player_reconnected':
        this.callbacks.onPlayerReconnected?.(msg.playerId, msg.name);
        break;
      case 'match_end':
        this.callbacks.onMatchEnd?.(msg.finalState, msg.rematchVotes);
        break;
      case 'chat':
        this.callbacks.onChat?.(msg.message);
        break;
      case 'rtc_signal':
        this.callbacks.onRtcSignal?.(msg.fromClientId, msg.signal);
        break;
      case 'rooms_list':
        this.callbacks.onRoomsList?.(msg.rooms);
        break;
    }
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    const sendPing = () => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.sendJson({ t: 'ping', v: PROTOCOL_VERSION, clientTime: performance.now() });
      }
    };
    sendPing();
    this.pingTimer = setInterval(sendPing, GAME_CONFIG.net.clientPingIntervalMs);
  }

  private stopPingLoop(): void {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private scheduleReconnect(): void {
    this.clearTimers();
    this.setStatus('reconnecting');
    const delay = Math.min(
      GAME_CONFIG.net.reconnectMaxMs,
      GAME_CONFIG.net.reconnectBaseMs * Math.pow(1.8, this.reconnectAttempts)
    );
    this.reconnectAttempts++;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.intentionalClose && this.currentRoomCode) {
        this.openSocket();
      }
    }, delay);
  }

  private clearTimers(): void {
    this.stopPingLoop();
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    for (const t of this.delayedTimers) clearTimeout(t);
    this.delayedTimers.clear();
  }

  private sendJson(payload: unknown): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify(payload));
    } catch {
      // ignore mid-close errors
    }
  }

  private recordPacketSize(bytes: number): void {
    this.packetSizes.push(bytes);
    if (this.packetSizes.length > 40) this.packetSizes.shift();
  }

  private setStatus(next: ConnectionStatus): void {
    if (this.status === next) return;
    this.status = next;
    this.callbacks.onStatusChange?.(next);
  }
}

import { GAME_CONFIG } from '../game/config';
import type { MatchState, SimEvent } from '../game/types';
import { decodeMessage, encodeMessage } from './codec';
import {
  PROTOCOL_VERSION,
  type ChatBroadcast,
  type ClientMessage,
  type InputCommand,
  type MatchConfigOnline,
  type MatchSnapshot,
  type PublicRoomSummary,
  type RoomStatePayload,
  type RtcSignalPayload,
  type ServerMessage,
} from './protocol';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

export interface NetSimSettings {
  latencyMs: number;
  lossPercent: number;
}

export interface NetClientCallbacks {
  onStatusChange?: (status: ConnectionStatus) => void;
  onWelcome?: (clientId: string, serverTime: number) => void;
  onError?: (code: string, message: string) => void;
  onRoomState?: (room: RoomStatePayload) => void;
  onRoomsList?: (rooms: PublicRoomSummary[]) => void;
  onMatchStart?: (yourPlayerId: string, initialState: MatchState, serverTick: number) => void;
  onSnapshot?: (tick: number, lastProcessedSeq: number, state: MatchSnapshot, receivedAtMs: number) => void;
  onEvents?: (tick: number, events: SimEvent[]) => void;
  onMatchEnd?: (finalState: MatchState, rematchVotes: string[]) => void;
  onPlayerLeft?: (playerId: string, name: string) => void;
  onPlayerReconnected?: (playerId: string, name: string) => void;
  onChat?: (message: ChatBroadcast) => void;
  onRtcSignal?: (fromClientId: string, signal: RtcSignalPayload) => void;
}

export function resolveDefaultWsUrl(): string {
  const envUrl = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_WS_URL;
  if (envUrl && envUrl.trim().length > 0) {
    return envUrl.trim();
  }
  if (typeof window !== 'undefined' && window.location) {
    const isHttps = window.location.protocol === 'https:';
    const proto = isHttps ? 'wss:' : 'ws:';
    // In Vite dev (localhost:5173), `/ws` is proxied directly to ws://localhost:8080
    return `${proto}//${window.location.host}/ws`;
  }
  return `ws://localhost:${GAME_CONFIG.net.defaultServerPort}`;
}

export class NetClient {
  public readonly transportKind = 'server' as const;
  private ws: WebSocket | null = null;
  private readonly url: string;
  private clientId: string;
  private playerName: string;
  private callbacks: NetClientCallbacks;

  private status: ConnectionStatus = 'disconnected';
  private intentionalClose = false;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;

  public rttMs = 0;
  public simSettings: NetSimSettings = { latencyMs: 0, lossPercent: 0 };

  // Telemetry windows
  private packetSizes: number[] = [];
  private snapshotTimes: number[] = [];
  private delayedTimers = new Set<ReturnType<typeof setTimeout>>();

  constructor(
    clientId: string,
    playerName: string,
    callbacks: NetClientCallbacks = {},
    url = resolveDefaultWsUrl()
  ) {
    this.clientId = clientId;
    this.playerName = playerName;
    this.callbacks = callbacks;
    this.url = url;
  }

  public getStatus(): ConnectionStatus {
    return this.status;
  }

  public getClientId(): string {
    return this.clientId;
  }

  public setPlayerName(name: string): void {
    this.playerName = name;
  }

  public setCallbacks(callbacks: NetClientCallbacks): void {
    this.callbacks = { ...this.callbacks, ...callbacks };
  }

  public setNetSim(settings: NetSimSettings): void {
    this.simSettings = {
      latencyMs: Math.max(0, Math.min(500, settings.latencyMs)),
      lossPercent: Math.max(0, Math.min(40, settings.lossPercent)),
    };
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

  public connect(): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.intentionalClose = false;
    this.setStatus(this.reconnectAttempts > 0 ? 'reconnecting' : 'connecting');

    try {
      this.ws = new WebSocket(this.url);
    } catch {
      this.scheduleReconnect();
      return;
    }

    this.ws.addEventListener('open', () => {
      this.reconnectAttempts = 0;
      this.setStatus('connected');
      this.sendRaw({
        t: 'hello',
        v: PROTOCOL_VERSION,
        clientId: this.clientId,
        name: this.playerName,
        protocolVersion: PROTOCOL_VERSION,
      });
      this.startPingLoop();
    });

    this.ws.addEventListener('message', (ev) => {
      const decoded = decodeMessage(ev.data as string | ArrayBuffer);
      if (!decoded) return;
      this.recordPacketSize(decoded.byteLength);

      const msg = decoded.data as ServerMessage;
      if (!msg || typeof msg.t !== 'string') return;

      // Apply simulated inbound latency/loss only to realtime snapshots/inputs (keep control reliable or delayed)
      const isRealtime = msg.t === 'snapshot';
      if (isRealtime && this.simSettings.lossPercent > 0) {
        if (Math.random() * 100 < this.simSettings.lossPercent) return;
      }

      const halfDelay = this.simSettings.latencyMs * 0.5;
      if (halfDelay > 0 && (msg.t === 'snapshot' || msg.t === 'events' || msg.t === 'pong')) {
        const t = setTimeout(() => {
          this.delayedTimers.delete(t);
          this.dispatchMessage(msg);
        }, halfDelay);
        this.delayedTimers.add(t);
      } else {
        this.dispatchMessage(msg);
      }
    });

    this.ws.addEventListener('close', () => {
      this.stopPingLoop();
      this.ws = null;
      if (!this.intentionalClose) {
        this.scheduleReconnect();
      } else {
        this.setStatus('disconnected');
      }
    });

    this.ws.addEventListener('error', () => {
      // Close event handles reconnect
    });
  }

  public disconnect(): void {
    this.intentionalClose = true;
    this.stopPingLoop();
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    for (const t of this.delayedTimers) clearTimeout(t);
    this.delayedTimers.clear();
    if (this.ws) {
      try {
        this.ws.close(1000, 'Client disconnected');
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.reconnectAttempts = 0;
    this.setStatus('disconnected');
  }

  // --- High-level Client Actions ---

  public createRoom(config: MatchConfigOnline): void {
    this.sendRaw({ t: 'create_room', v: PROTOCOL_VERSION, config });
  }

  public joinRoom(code: string): void {
    this.sendRaw({ t: 'join_room', v: PROTOCOL_VERSION, code: code.trim().toUpperCase() });
  }

  public leaveRoom(): void {
    this.sendRaw({ t: 'leave_room', v: PROTOCOL_VERSION });
  }

  public quickMatch(): void {
    this.sendRaw({ t: 'quick_match', v: PROTOCOL_VERSION });
  }

  public listRooms(): void {
    this.sendRaw({ t: 'list_rooms', v: PROTOCOL_VERSION });
  }

  public chooseSlot(team: 'A' | 'B', slotIndex: number): void {
    this.sendRaw({ t: 'choose_slot', v: PROTOCOL_VERSION, team, slotIndex });
  }

  public setReady(ready: boolean): void {
    this.sendRaw({ t: 'set_ready', v: PROTOCOL_VERSION, ready });
  }

  public updateRoomConfig(config: MatchConfigOnline): void {
    this.sendRaw({ t: 'update_room_config', v: PROTOCOL_VERSION, config });
  }

  public startMatch(): void {
    this.sendRaw({ t: 'start_match', v: PROTOCOL_VERSION });
  }

  public sendChat(text: string): void {
    this.sendRaw({ t: 'chat', v: PROTOCOL_VERSION, text });
  }

  public requestRematch(): void {
    this.sendRaw({ t: 'request_rematch', v: PROTOCOL_VERSION });
  }

  public sendRtcSignal(toClientId: string, signal: RtcSignalPayload): void {
    this.sendRaw({ t: 'rtc_signal', v: PROTOCOL_VERSION, toClientId, signal });
  }

  public sendInputs(inputs: InputCommand[]): void {
    if (inputs.length === 0) return;

    // Optional simulated outbound packet loss
    if (this.simSettings.lossPercent > 0 && Math.random() * 100 < this.simSettings.lossPercent) {
      return;
    }

    const msg: ClientMessage = { t: 'input', v: PROTOCOL_VERSION, inputs };
    const halfDelay = this.simSettings.latencyMs * 0.5;
    if (halfDelay > 0) {
      const t = setTimeout(() => {
        this.delayedTimers.delete(t);
        this.sendRaw(msg);
      }, halfDelay);
      this.delayedTimers.add(t);
    } else {
      this.sendRaw(msg);
    }
  }

  private sendRaw(msg: ClientMessage): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(encodeMessage(msg));
    } catch {
      // ignore send errors on closing socket
    }
  }

  private dispatchMessage(msg: ServerMessage): void {
    switch (msg.t) {
      case 'welcome':
        this.callbacks.onWelcome?.(msg.clientId, msg.serverTime);
        break;
      case 'error':
        this.callbacks.onError?.(msg.code, msg.message);
        break;
      case 'room_state':
        this.callbacks.onRoomState?.(msg.room);
        break;
      case 'rooms_list':
        this.callbacks.onRoomsList?.(msg.rooms);
        break;
      case 'match_start':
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
        const sampleRtt = Math.max(0, performance.now() - msg.clientTime);
        this.rttMs = this.rttMs === 0 ? Math.round(sampleRtt) : Math.round(this.rttMs * 0.7 + sampleRtt * 0.3);
        break;
      }
      case 'match_end':
        this.callbacks.onMatchEnd?.(msg.finalState, msg.rematchVotes);
        break;
      case 'player_left':
        this.callbacks.onPlayerLeft?.(msg.playerId, msg.name);
        break;
      case 'player_reconnected':
        this.callbacks.onPlayerReconnected?.(msg.playerId, msg.name);
        break;
      case 'chat':
        this.callbacks.onChat?.(msg.message);
        break;
      case 'rtc_signal':
        this.callbacks.onRtcSignal?.(msg.fromClientId, msg.signal);
        break;
    }
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    const sendPing = () => {
      this.sendRaw({ t: 'ping', v: PROTOCOL_VERSION, clientTime: performance.now() });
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
    if (this.reconnectTimer !== null) return;
    this.setStatus('reconnecting');
    const delay = Math.min(
      GAME_CONFIG.net.reconnectMaxMs,
      GAME_CONFIG.net.reconnectBaseMs * Math.pow(2, this.reconnectAttempts)
    );
    this.reconnectAttempts++;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.intentionalClose) {
        this.connect();
      }
    }, delay);
  }

  private setStatus(status: ConnectionStatus): void {
    if (this.status === status) return;
    this.status = status;
    this.callbacks.onStatusChange?.(status);
  }

  private recordPacketSize(bytes: number): void {
    this.packetSizes.push(bytes);
    if (this.packetSizes.length > 40) {
      this.packetSizes.shift();
    }
  }
}

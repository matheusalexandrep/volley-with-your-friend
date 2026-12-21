import type { MatchState, SimEvent } from '../game/types';
import {
  decodeCompactInput,
  decodeCompactSnapshot,
  encodeCompactInput,
  type CompactInputTuple,
  type CompactSnapshotWire,
} from './compactCodec';
import type { ConnectionStatus, NetSimSettings } from './NetClient';
import {
  sanitizePlayerInput,
  type InputCommand,
  type MatchSnapshot,
  type RoomStatePayload,
  type RtcSignalPayload,
} from './protocol';

export type P2PPeerState = 'connecting' | 'connected' | 'failed';

/**
 * Common transport interface consumed by OnlineSession, implemented by both
 * NetClient (Cloudflare server fallback) and P2PMesh (direct WebRTC Guest).
 */
export interface OnlineTransport {
  readonly transportKind: 'server' | 'p2p_guest' | 'p2p_host';
  rttMs: number;
  simSettings: NetSimSettings;
  getStatus(): ConnectionStatus;
  getSnapshotsPerSec(nowMs?: number): number;
  getAvgPacketBytes(): number;
  sendInputs(inputs: InputCommand[]): void;
}

/** Messages exchanged directly over WebRTC DataChannels (Host <-> Guests) */
export type P2PMessage =
  | { t: 'p2p_ping'; clientTime: number }
  | { t: 'p2p_pong'; clientTime: number }
  | { t: 'p2p_input'; inputs: InputCommand[] }
  | { t: 'p2p_in_c'; i: CompactInputTuple[] }
  | {
      t: 'p2p_match_start';
      yourPlayerId: string;
      initialState: MatchState;
      serverTick: number;
    }
  | {
      t: 'p2p_snapshot';
      tick: number;
      lastProcessedSeq: number;
      state: MatchSnapshot;
    }
  | {
      t: 'p2p_snap_c';
      tick: number;
      seq: number;
      s: CompactSnapshotWire;
    }
  | { t: 'p2p_events'; tick: number; events: SimEvent[] }
  | { t: 'p2p_match_end'; finalState: MatchState }
  | { t: 'p2p_rematch_vote' }
  | { t: 'p2p_rematch_status'; votes: string[] }
  | { t: 'p2p_return_lobby' };

export interface P2PMeshCallbacks {
  sendSignal(toClientId: string, signal: RtcSignalPayload): void;
  onPeerStatesChanged?(states: Map<string, P2PPeerState>): void;
  // Host-side callbacks (messages coming from Guests)
  onGuestInputs?(fromClientId: string, inputs: InputCommand[]): void;
  onGuestRematchVote?(fromClientId: string): void;
  onGuestDisconnected?(clientId: string): void;
  // Guest-side callbacks (messages coming from Host)
  onHostMatchStart?(yourPlayerId: string, initialState: MatchState, serverTick: number): void;
  onHostSnapshot?(
    tick: number,
    lastProcessedSeq: number,
    state: MatchSnapshot,
    receivedAtMs: number
  ): void;
  onHostEvents?(tick: number, events: SimEvent[]): void;
  onHostMatchEnd?(finalState: MatchState): void;
  onHostRematchStatus?(votes: string[]): void;
  onHostReturnLobby?(): void;
  onHostDisconnected?(): void;
}

interface PeerLink {
  peerId: string;
  pc: RTCPeerConnection;
  reliable: RTCDataChannel | null;
  realtime: RTCDataChannel | null;
  state: P2PPeerState;
  remoteDescSet: boolean;
  pendingCandidates: RTCIceCandidateInit[];
  rttMs: number;
}

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

/**
 * Star-topology WebRTC P2P mesh (Host <-> Guests) using two DataChannels per link:
 * - `reliable` (ordered TCP-like) for match_start, SimEvents, match_end, rematch votes
 * - `realtime` (unordered, maxRetransmits: 0 -> pure UDP!) for 60Hz inputs & 30Hz snapshots
 *
 * Keeps signaling inside the existing Cloudflare Worker lobby while routing live gameplay
 * packets directly Brazil <-> Brazil (~15-50 ms RTT).
 */
export class P2PMesh implements OnlineTransport {
  public readonly transportKind = 'p2p_guest' as const;
  public rttMs = 0;
  public simSettings: NetSimSettings = { latencyMs: 0, lossPercent: 0 };

  private readonly myClientId: string;
  private readonly callbacks: P2PMeshCallbacks;
  private readonly peers = new Map<string, PeerLink>();

  private role: 'idle' | 'host' | 'guest' = 'idle';
  private hostClientId: string | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private snapshotTimes: number[] = [];
  private packetSizes: number[] = [];
  private delayedTimers = new Set<ReturnType<typeof setTimeout>>();
  private baseMatchState: MatchState | null = null;
  private lastInputSendMs = 0;
  private readonly minInputIntervalMs = 33; // ~30 Hz steady UDP input rate; edge actions flush immediately
  private bufferedInputs: InputCommand[] = [];
  private lastReceivedSnapTick = -1;
  private lastNotifiedPeerSig = '';

  constructor(myClientId: string, callbacks: P2PMeshCallbacks) {
    this.myClientId = myClientId;
    this.callbacks = callbacks;
  }

  public static isSupported(): boolean {
    return typeof RTCPeerConnection !== 'undefined';
  }

  public getRole(): 'idle' | 'host' | 'guest' {
    return this.role;
  }

  public getStatus(): ConnectionStatus {
    if (this.role === 'host') return 'connected';
    if (this.role === 'guest' && this.hostClientId) {
      const link = this.peers.get(this.hostClientId);
      if (link?.state === 'connected') return 'connected';
      if (link?.state === 'connecting') return 'connecting';
    }
    return 'disconnected';
  }

  public getPeerStates(): Map<string, P2PPeerState> {
    const out = new Map<string, P2PPeerState>();
    for (const [id, p] of this.peers) {
      out.set(id, p.state);
    }
    return out;
  }

  public getPeerRtt(clientId: string): number {
    return this.peers.get(clientId)?.rttMs ?? 0;
  }

  public isPeerConnected(clientId: string): boolean {
    const link = this.peers.get(clientId);
    return Boolean(
      link &&
        link.state === 'connected' &&
        link.reliable?.readyState === 'open' &&
        link.realtime?.readyState === 'open'
    );
  }

  /** True if Host can start P2P immediately (either solo vs bots, or all human guests have open DataChannels). */
  public canStartP2PMatch(room: RoomStatePayload): boolean {
    if (!P2PMesh.isSupported()) return false;
    if (room.hostId !== this.myClientId) return false;
    const remoteHumans = room.slots.filter(
      (s) => !s.isBot && s.clientId && s.clientId !== this.myClientId && s.connected
    );
    return remoteHumans.every((s) => this.isPeerConnected(s.clientId!));
  }

  /** Synchronizes WebRTC peer links whenever the room's lobby roster changes */
  public syncWithRoom(room: RoomStatePayload | null): void {
    if (!room || !P2PMesh.isSupported()) {
      this.reset();
      return;
    }

    const isHost = room.hostId === this.myClientId;
    const nextRole = isHost ? 'host' : 'guest';

    // If role or host changed (e.g., host transferred), rebuild links cleanly
    if (this.role !== nextRole || (!isHost && this.hostClientId !== room.hostId)) {
      this.reset();
      this.role = nextRole;
      this.hostClientId = room.hostId;
    }

    if (isHost) {
      this.hostClientId = this.myClientId;
      const desiredGuests = new Set<string>();
      for (const slot of room.slots) {
        if (!slot.isBot && slot.clientId && slot.clientId !== this.myClientId && slot.connected) {
          desiredGuests.add(slot.clientId);
        }
      }

      // Close stale peer links for guests who left
      for (const peerId of Array.from(this.peers.keys())) {
        if (!desiredGuests.has(peerId)) {
          this.closePeer(peerId);
        }
      }

      // Initiate WebRTC offer to every newly joined guest
      for (const guestId of desiredGuests) {
        if (!this.peers.has(guestId)) {
          void this.initiateConnectionAsHost(guestId);
        }
      }
      this.stopPingLoop();
    } else {
      // Guest waits for Host's offer and keeps a direct P2P ping loop once connected
      this.hostClientId = room.hostId;
      for (const peerId of Array.from(this.peers.keys())) {
        if (peerId !== room.hostId) {
          this.closePeer(peerId);
        }
      }
    }

    this.notifyPeerStates();
  }

  /** Handles incoming WebRTC offer/answer/ICE relayed via the Cloudflare Worker lobby */
  public async handleSignal(fromClientId: string, signal: RtcSignalPayload): Promise<void> {
    if (!P2PMesh.isSupported()) return;

    if (signal.type === 'offer') {
      // Guest receiving Host's offer
      this.role = 'guest';
      this.hostClientId = fromClientId;
      this.closePeer(fromClientId);
      const link = this.createPeerLink(fromClientId);

      link.pc.ondatachannel = (ev) => {
        const ch = ev.channel;
        if (ch.label === 'reliable') {
          link.reliable = ch;
          this.bindChannel(link, ch, 'reliable');
        } else if (ch.label === 'realtime') {
          link.realtime = ch;
          this.bindChannel(link, ch, 'realtime');
        }
      };

      try {
        await link.pc.setRemoteDescription({ type: 'offer', sdp: signal.sdp });
        link.remoteDescSet = true;
        await this.flushCandidates(link);
        const answer = await link.pc.createAnswer();
        await link.pc.setLocalDescription(answer);
        if (answer.sdp) {
          this.callbacks.sendSignal(fromClientId, { type: 'answer', sdp: answer.sdp });
        }
      } catch (err) {
        console.warn('[VWYF P2P] Failed to handle offer:', err);
        link.state = 'failed';
        this.notifyPeerStates();
      }
      return;
    }

    const link = this.peers.get(fromClientId);
    if (!link) return;

    if (signal.type === 'answer') {
      try {
        if (link.pc.signalingState === 'have-local-offer') {
          await link.pc.setRemoteDescription({ type: 'answer', sdp: signal.sdp });
          link.remoteDescSet = true;
          await this.flushCandidates(link);
        }
      } catch (err) {
        console.warn('[VWYF P2P] Failed to apply answer:', err);
        link.state = 'failed';
        this.notifyPeerStates();
      }
      return;
    }

    if (signal.type === 'candidate') {
      const cand: RTCIceCandidateInit = {
        candidate: signal.candidate,
        sdpMid: signal.sdpMid ?? undefined,
        sdpMLineIndex: signal.sdpMLineIndex ?? undefined,
      };
      if (!link.remoteDescSet) {
        link.pendingCandidates.push(cand);
      } else {
        try {
          await link.pc.addIceCandidate(cand);
        } catch {
          // Ignore benign race candidates
        }
      }
    }
  }

  // --- Sending helpers ---

  public sendToPeer(peerId: string, msg: P2PMessage, channel: 'reliable' | 'realtime'): boolean {
    const link = this.peers.get(peerId);
    if (!link) return false;
    const ch = channel === 'realtime' ? link.realtime : link.reliable;
    if (!ch || ch.readyState !== 'open') return false;
    // Drop stale realtime UDP packets if SCTP send buffer is congested (prevents bufferbloat & burst floods)
    if (channel === 'realtime' && ch.bufferedAmount > 3072 && msg.t !== 'p2p_ping' && msg.t !== 'p2p_pong') {
      return false;
    }
    try {
      ch.send(JSON.stringify(msg));
      return true;
    } catch {
      return false;
    }
  }

  public broadcastToGuests(msg: P2PMessage, channel: 'reliable' | 'realtime'): void {
    const payload = JSON.stringify(msg);
    for (const link of this.peers.values()) {
      const ch = channel === 'realtime' ? link.realtime : link.reliable;
      if (ch && ch.readyState === 'open') {
        if (channel === 'realtime' && ch.bufferedAmount > 3072) continue;
        try {
          ch.send(payload);
        } catch {
          // ignore mid-close errors
        }
      }
    }
  }

  public sendToHost(msg: P2PMessage, channel: 'reliable' | 'realtime'): boolean {
    if (!this.hostClientId) return false;
    return this.sendToPeer(this.hostClientId, msg, channel);
  }

  public sendInputs(inputs: InputCommand[]): void {
    if (inputs.length === 0) return;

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
    const msg: P2PMessage = { t: 'p2p_in_c', i: batch.map(encodeCompactInput) };
    const halfDelay = this.simSettings.latencyMs * 0.5;
    if (halfDelay > 0) {
      const t = setTimeout(() => {
        this.delayedTimers.delete(t);
        this.sendToHost(msg, 'realtime');
      }, halfDelay);
      this.delayedTimers.add(t);
    } else {
      this.sendToHost(msg, 'realtime');
    }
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

  public reset(): void {
    this.stopPingLoop();
    for (const t of this.delayedTimers) clearTimeout(t);
    this.delayedTimers.clear();
    for (const peerId of Array.from(this.peers.keys())) {
      this.closePeer(peerId);
    }
    this.role = 'idle';
    this.hostClientId = null;
    this.baseMatchState = null;
    this.bufferedInputs = [];
    this.rttMs = 0;
    this.snapshotTimes = [];
    this.packetSizes = [];
    this.lastReceivedSnapTick = -1;
    this.notifyPeerStates();
  }

  // --- Internal WebRTC lifecycle ---

  private async initiateConnectionAsHost(guestId: string): Promise<void> {
    const link = this.createPeerLink(guestId);
    link.reliable = link.pc.createDataChannel('reliable', { ordered: true });
    link.realtime = link.pc.createDataChannel('realtime', {
      ordered: false,
      maxRetransmits: 0,
    });
    this.bindChannel(link, link.reliable, 'reliable');
    this.bindChannel(link, link.realtime, 'realtime');

    try {
      const offer = await link.pc.createOffer();
      await link.pc.setLocalDescription(offer);
      if (offer.sdp) {
        this.callbacks.sendSignal(guestId, { type: 'offer', sdp: offer.sdp });
      }
    } catch (err) {
      console.warn('[VWYF P2P] Failed to create offer:', err);
      link.state = 'failed';
      this.notifyPeerStates();
    }
  }

  private createPeerLink(peerId: string): PeerLink {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    const link: PeerLink = {
      peerId,
      pc,
      reliable: null,
      realtime: null,
      state: 'connecting',
      remoteDescSet: false,
      pendingCandidates: [],
      rttMs: 0,
    };

    pc.onicecandidate = (ev) => {
      if (ev.candidate && ev.candidate.candidate) {
        this.callbacks.sendSignal(peerId, {
          type: 'candidate',
          candidate: ev.candidate.candidate,
          sdpMid: ev.candidate.sdpMid,
          sdpMLineIndex: ev.candidate.sdpMLineIndex,
        });
      }
    };

    pc.onconnectionstatechange = () => {
      const st = pc.connectionState;
      if (st === 'failed' || st === 'closed' || st === 'disconnected') {
        const wasConnected = link.state === 'connected';
        link.state = 'failed';
        this.notifyPeerStates();
        if (wasConnected) {
          if (this.role === 'host') {
            this.callbacks.onGuestDisconnected?.(peerId);
          } else if (this.role === 'guest' && peerId === this.hostClientId) {
            this.callbacks.onHostDisconnected?.();
          }
        }
      }
    };

    this.peers.set(peerId, link);
    return link;
  }

  private bindChannel(
    link: PeerLink,
    ch: RTCDataChannel,
    kind: 'reliable' | 'realtime'
  ): void {
    ch.onopen = () => {
      if (
        link.reliable?.readyState === 'open' &&
        link.realtime?.readyState === 'open'
      ) {
        link.state = 'connected';
        this.notifyPeerStates();
        if (this.role === 'guest') {
          this.startGuestPingLoop();
        }
      }
    };

    ch.onclose = () => {
      if (link.state === 'connected') {
        link.state = 'failed';
        this.notifyPeerStates();
        if (this.role === 'host') {
          this.callbacks.onGuestDisconnected?.(link.peerId);
        } else if (this.role === 'guest' && link.peerId === this.hostClientId) {
          this.callbacks.onHostDisconnected?.();
        }
      }
    };

    ch.onmessage = (ev) => {
      if (typeof ev.data !== 'string') return;
      this.recordPacketSize(ev.data.length);
      let msg: P2PMessage;
      try {
        msg = JSON.parse(ev.data) as P2PMessage;
      } catch {
        return;
      }
      if (!msg || typeof msg.t !== 'string') return;

      // Simulated inbound loss/latency for F1 network testing
      if (
        kind === 'realtime' &&
        (msg.t === 'p2p_snapshot' || msg.t === 'p2p_snap_c') &&
        this.simSettings.lossPercent > 0
      ) {
        if (Math.random() * 100 < this.simSettings.lossPercent) return;
      }
      const halfDelay = this.simSettings.latencyMs * 0.5;
      if (
        halfDelay > 0 &&
        (msg.t === 'p2p_snapshot' ||
          msg.t === 'p2p_snap_c' ||
          msg.t === 'p2p_events' ||
          msg.t === 'p2p_pong')
      ) {
        const t = setTimeout(() => {
          this.delayedTimers.delete(t);
          this.dispatchP2PMessage(link, msg);
        }, halfDelay);
        this.delayedTimers.add(t);
      } else {
        this.dispatchP2PMessage(link, msg);
      }
    };
  }

  private dispatchP2PMessage(link: PeerLink, msg: P2PMessage): void {
    switch (msg.t) {
      case 'p2p_ping': {
        this.sendToPeer(link.peerId, { t: 'p2p_pong', clientTime: msg.clientTime }, 'realtime');
        break;
      }
      case 'p2p_pong': {
        const sample = Math.max(1, Math.round(performance.now() - msg.clientTime));
        link.rttMs = link.rttMs === 0 ? sample : Math.round(link.rttMs * 0.65 + sample * 0.35);
        if (this.role === 'guest' && link.peerId === this.hostClientId) {
          this.rttMs = link.rttMs;
        }
        break;
      }
      case 'p2p_input': {
        if (this.role === 'host') {
          this.callbacks.onGuestInputs?.(link.peerId, msg.inputs);
        }
        break;
      }
      case 'p2p_in_c': {
        if (this.role === 'host' && Array.isArray(msg.i)) {
          const decoded: InputCommand[] = [];
          for (const tup of msg.i) {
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
            this.callbacks.onGuestInputs?.(link.peerId, decoded);
          }
        }
        break;
      }
      case 'p2p_match_start': {
        if (this.role === 'guest') {
          this.baseMatchState = structuredClone(msg.initialState);
          this.lastReceivedSnapTick = -1;
          this.snapshotTimes = [];
          this.callbacks.onHostMatchStart?.(msg.yourPlayerId, msg.initialState, msg.serverTick);
        }
        break;
      }
      case 'p2p_snapshot': {
        if (this.role === 'guest') {
          if (msg.tick <= this.lastReceivedSnapTick) break;
          this.lastReceivedSnapTick = msg.tick;
          const now = performance.now();
          this.snapshotTimes.push(now);
          this.callbacks.onHostSnapshot?.(msg.tick, msg.lastProcessedSeq, msg.state, now);
        }
        break;
      }
      case 'p2p_snap_c': {
        if (this.role === 'guest' && this.baseMatchState) {
          if (msg.tick <= this.lastReceivedSnapTick) break;
          this.lastReceivedSnapTick = msg.tick;
          const now = performance.now();
          this.snapshotTimes.push(now);
          const inflated = decodeCompactSnapshot(msg.s, this.baseMatchState);
          this.callbacks.onHostSnapshot?.(msg.tick, msg.seq, inflated, now);
        }
        break;
      }
      case 'p2p_events': {
        if (this.role === 'guest') {
          this.callbacks.onHostEvents?.(msg.tick, msg.events);
        }
        break;
      }
      case 'p2p_match_end': {
        if (this.role === 'guest') {
          this.callbacks.onHostMatchEnd?.(msg.finalState);
        }
        break;
      }
      case 'p2p_rematch_vote': {
        if (this.role === 'host') {
          this.callbacks.onGuestRematchVote?.(link.peerId);
        }
        break;
      }
      case 'p2p_rematch_status': {
        if (this.role === 'guest') {
          this.callbacks.onHostRematchStatus?.(msg.votes);
        }
        break;
      }
      case 'p2p_return_lobby': {
        if (this.role === 'guest') {
          this.callbacks.onHostReturnLobby?.();
        }
        break;
      }
    }
  }

  private async flushCandidates(link: PeerLink): Promise<void> {
    const queued = link.pendingCandidates.splice(0, link.pendingCandidates.length);
    for (const c of queued) {
      try {
        await link.pc.addIceCandidate(c);
      } catch {
        // ignore
      }
    }
  }

  private startGuestPingLoop(): void {
    this.stopPingLoop();
    const send = () => {
      this.sendToHost({ t: 'p2p_ping', clientTime: performance.now() }, 'realtime');
    };
    send();
    this.pingTimer = setInterval(send, 1000);
  }

  private stopPingLoop(): void {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private closePeer(peerId: string): void {
    const link = this.peers.get(peerId);
    if (!link) return;
    this.peers.delete(peerId);
    try {
      link.reliable?.close();
    } catch {
      // ignore
    }
    try {
      link.realtime?.close();
    } catch {
      // ignore
    }
    try {
      link.pc.close();
    } catch {
      // ignore
    }
  }

  private notifyPeerStates(): void {
    const states = this.getPeerStates();
    const sig = Array.from(states.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([id, st]) => `${id}:${st}`)
      .join('|');
    if (sig === this.lastNotifiedPeerSig) return;
    this.lastNotifiedPeerSig = sig;
    this.callbacks.onPeerStatesChanged?.(states);
  }

  private recordPacketSize(bytes: number): void {
    this.packetSizes.push(bytes);
    if (this.packetSizes.length > 40) this.packetSizes.shift();
  }
}

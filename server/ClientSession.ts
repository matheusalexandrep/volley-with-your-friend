import { GAME_CONFIG } from '../src/game/config';
import { createEmptyInput, type PlayerInput } from '../src/game/types';
import { encodeMessage } from '../src/net/codec';
import {
  PROTOCOL_VERSION,
  sanitizePlayerInput,
  type InputCommand,
  type ServerMessage,
} from '../src/net/protocol';

/** Minimal WebSocket interface shared by Node `ws` and Cloudflare Workers `WebSocket`. */
export interface SocketLike {
  readonly readyState: number;
  send(data: string | Uint8Array): void;
  close(code?: number, reason?: string): void;
  terminate?(): void;
  ping?(): void;
}

const WS_OPEN = 1;

/**
 * Pure, testable input queue that deduplicates redundant client input packets,
 * handles out-of-order delivery, never duplicates edge actions on missing packets,
 * and never drops edge actions when catching up after a burst.
 */
export class ClientInputQueue {
  public lastProcessedSeq = -1;
  private pending = new Map<number, InputCommand>();
  private lastContinuousInput: PlayerInput = createEmptyInput();

  public reset(): void {
    this.lastProcessedSeq = -1;
    this.pending.clear();
    this.lastContinuousInput = createEmptyInput();
  }

  /** Accepts a redundant batch of inputs (typically the latest 3 commands) */
  public enqueueBatch(commands: InputCommand[]): void {
    for (const cmd of commands) {
      if (cmd.seq <= this.lastProcessedSeq) continue;
      if (this.pending.has(cmd.seq)) continue;
      this.pending.set(cmd.seq, {
        seq: cmd.seq,
        tick: cmd.tick,
        input: sanitizePlayerInput(cmd.input),
      });
    }

    // Cap buffer to prevent unbounded memory on extreme client burst
    if (this.pending.size > 30) {
      const sortedSeqs = Array.from(this.pending.keys()).sort((a, b) => a - b);
      const dropCount = sortedSeqs.length - 30;
      for (let i = 0; i < dropCount; i++) {
        this.pending.delete(sortedSeqs[i]);
      }
    }
  }

  /**
   * Produces the PlayerInput for a single authoritative 60 Hz tick.
   * Each `seq` is consumed strictly once. Edge triggers are preserved across catch-up
   * and cleared when repeating continuous state during packet starvation.
   */
  public consumeForTick(): PlayerInput {
    if (this.pending.size === 0) {
      // No fresh packet arrived: hold movement & held triggers, NEVER re-fire edge actions
      return {
        moveX: this.lastContinuousInput.moveX,
        moveZ: this.lastContinuousInput.moveZ,
        jump: false,
        dive: false,
        primaryAction: false,
        primaryHeld: this.lastContinuousInput.primaryHeld,
        secondaryAction: false,
        secondaryHeld: this.lastContinuousInput.secondaryHeld,
        aimX: this.lastContinuousInput.aimX,
        aimDepth: this.lastContinuousInput.aimDepth,
        setTargetX: this.lastContinuousInput.setTargetX,
        setTargetZ: this.lastContinuousInput.setTargetZ,
      };
    }

    const sortedSeqs = Array.from(this.pending.keys()).sort((a, b) => a - b);
    // Normally consume 1 command per tick; if queue backed up (> 4), catch up gently (up to 2)
    const takeCount = sortedSeqs.length > 4 ? 2 : 1;

    let mergedJump = false;
    let mergedDive = false;
    let mergedPrimary = false;
    let mergedSecondary = false;
    let latest: PlayerInput = this.lastContinuousInput;

    for (let i = 0; i < takeCount; i++) {
      const seq = sortedSeqs[i];
      const cmd = this.pending.get(seq)!;
      this.pending.delete(seq);
      if (seq > this.lastProcessedSeq) {
        this.lastProcessedSeq = seq;
      }
      latest = cmd.input;
      mergedJump = mergedJump || cmd.input.jump;
      mergedDive = mergedDive || cmd.input.dive;
      mergedPrimary = mergedPrimary || cmd.input.primaryAction;
      mergedSecondary = mergedSecondary || cmd.input.secondaryAction;
    }

    this.lastContinuousInput = { ...latest };

    return {
      moveX: latest.moveX,
      moveZ: latest.moveZ,
      jump: mergedJump,
      dive: mergedDive,
      primaryAction: mergedPrimary,
      primaryHeld: latest.primaryHeld,
      secondaryAction: mergedSecondary,
      secondaryHeld: latest.secondaryHeld,
      aimX: latest.aimX,
      aimDepth: latest.aimDepth,
      setTargetX: latest.setTargetX,
      setTargetZ: latest.setTargetZ,
    };
  }

  public getPendingCount(): number {
    return this.pending.size;
  }
}

export class ClientSession {
  public readonly ws: SocketLike;
  public clientId = '';
  public name = 'Jogador';
  public authenticated = false;
  public roomCode: string | null = null;
  public rttMs = 0;
  public lastActivityAt = Date.now();
  public readonly inputQueue = new ClientInputQueue();

  private inputTimestamps: number[] = [];
  private chatTimestamps: number[] = [];

  constructor(ws: SocketLike) {
    this.ws = ws;
  }

  public send(msg: ServerMessage): void {
    if (this.ws.readyState !== WS_OPEN) return;
    try {
      this.ws.send(encodeMessage(msg));
    } catch {
      // Socket closed mid-send
    }
  }

  public sendError(code: string, message: string): void {
    this.send({
      t: 'error',
      v: PROTOCOL_VERSION,
      code,
      message,
    });
  }

  public allowInputPacket(nowMs = Date.now()): boolean {
    const cutoff = nowMs - 1000;
    while (this.inputTimestamps.length > 0 && this.inputTimestamps[0] < cutoff) {
      this.inputTimestamps.shift();
    }
    if (this.inputTimestamps.length >= GAME_CONFIG.net.maxInputsPerSec) {
      return false;
    }
    this.inputTimestamps.push(nowMs);
    return true;
  }

  public allowChatMessage(nowMs = Date.now()): boolean {
    const cutoff = nowMs - 10000;
    while (this.chatTimestamps.length > 0 && this.chatTimestamps[0] < cutoff) {
      this.chatTimestamps.shift();
    }
    if (this.chatTimestamps.length >= GAME_CONFIG.net.maxChatPer10Sec) {
      return false;
    }
    this.chatTimestamps.push(nowMs);
    return true;
  }
}

import { describe, expect, it } from 'vitest';
import type { WebSocket } from 'ws';
import { ClientSession } from '../../server/ClientSession';
import { DEFAULT_ONLINE_CONFIG, RoomManager } from '../../server/RoomManager';
import { P2PHostSession } from '../core/GameSession';
import { GAME_CONFIG } from '../game/config';
import { createEmptyInput } from '../game/types';
import { decodeCompactSnapshot } from '../net/compactCodec';
import type { P2PMesh, P2PMessage } from '../net/P2PMesh';
import type { ServerMessage } from '../net/protocol';

function createMockSession(clientId: string, name: string): {
  session: ClientSession;
  sent: ServerMessage[];
} {
  const sent: ServerMessage[] = [];
  const fakeWs = {
    readyState: 1,
    OPEN: 1,
    send: (raw: string) => {
      sent.push(JSON.parse(raw) as ServerMessage);
    },
    terminate: () => {},
  } as unknown as WebSocket;

  const session = new ClientSession(fakeWs);
  session.clientId = clientId;
  session.name = name;
  session.authenticated = true;
  return { session, sent };
}

describe('Room & RoomManager Lifecycle', () => {
  it('handles join/leave, slot switching, host transfer, bot fill, ready check, and reconnection', () => {
    const manager = new RoomManager();
    const alice = createMockSession('client-alice', 'Alice');
    const bob = createMockSession('client-bob', 'Bob');

    const room = manager.createRoom(alice.session, {
      ...DEFAULT_ONLINE_CONFIG,
      teamFormat: 2,
      fillWithBots: true,
    });

    // Valid 5-char unambiguous room code
    expect(room.code).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{5}$/);
    expect(room.hostId).toBe('client-alice');

    // Bob joins room
    const joined = manager.joinRoom(bob.session, room.code);
    expect(joined.ok).toBe(true);
    expect(room.getConnectedCount()).toBe(2);

    // Bob chooses Team B slot 1
    expect(room.chooseSlot('client-bob', 'B', 1).ok).toBe(true);

    // Non-host cannot start
    const nonHostStart = room.startMatch('client-bob');
    expect(nonHostStart.ok).toBe(false);

    // Host cannot start until all connected humans are ready
    expect(room.setReady('client-alice', true).ok).toBe(true);
    const notReadyStart = room.startMatch('client-alice');
    expect(notReadyStart.ok).toBe(false);
    if (!notReadyStart.ok) expect(notReadyStart.code).toBe('NOT_ALL_READY');

    // Bob marks ready -> Host starts match -> bots fill remaining 2 slots!
    expect(room.setReady('client-bob', true).ok).toBe(true);
    const started = room.startMatch('client-alice');
    expect(started.ok).toBe(true);
    expect(room.phase).toBe('playing');

    const sim = room.getSim()!;
    const botPlayers = sim.state.players.filter((p) => p.controller === 'bot');
    const humanPlayers = sim.state.players.filter((p) => p.controller === 'remote');
    expect(botPlayers.length).toBe(2);
    expect(humanPlayers.length).toBe(2);

    // Alice drops connection unexpectedly -> host transfers to Bob & Bot takes over Alice's slot!
    room.removeClient('client-alice', false);
    expect(room.hostId).toBe('client-bob');
    const alicePlayerAfterDrop = sim.state.players.find((p) => p.id === 'A-0')!;
    expect(alicePlayerAfterDrop.controller).toBe('bot');

    // Alice reconnects with same clientId -> reclaims exact same slot A-0!
    const aliceReconnected = createMockSession('client-alice', 'Alice');
    const recRoom = manager.tryReconnect(aliceReconnected.session);
    expect(recRoom).toBe(room);
    expect(sim.state.players.find((p) => p.id === 'A-0')!.controller).toBe('remote');
    expect(aliceReconnected.sent.some((m) => m.t === 'match_start' && m.yourPlayerId === 'A-0')).toBe(true);

    // Both leave intentionally -> room swept after emptyRoomTtlMs
    const now = Date.now();
    room.removeClient('client-alice', true, now);
    room.removeClient('client-bob', true, now);
    expect(room.getConnectedCount()).toBe(0);
    manager.sweep(now + GAME_CONFIG.net.emptyRoomTtlMs + 100);
    expect(manager.getRoomCount()).toBe(0);
  });

  it('allows two humans on the same team (A-0 & A-1) to expand 1v1->2v2, preserve ready, and start in Room & P2PHostSession', () => {
    const manager = new RoomManager();
    const alice = createMockSession('client-alice', 'Alice');
    const bob = createMockSession('client-bob', 'Bob');

    // Start in 1v1 with fillWithBots=false
    const room = manager.createRoom(alice.session, {
      ...DEFAULT_ONLINE_CONFIG,
      teamFormat: 1,
      fillWithBots: false,
    });
    expect(manager.joinRoom(bob.session, room.code).ok).toBe(true);
    expect(room.setReady('client-bob', true).ok).toBe(true);

    // Host expands 1v1 -> 2v2: auto-enables fillWithBots and preserves Bob's ready state
    const cfgRes = room.updateConfig('client-alice', {
      ...room.config,
      teamFormat: 2,
    });
    expect(cfgRes.ok).toBe(true);
    expect(room.config.fillWithBots).toBe(true);

    // Bob moves onto Alice's team (A-1) and keeps ready=true
    expect(room.chooseSlot('client-bob', 'A', 1).ok).toBe(true);
    const payloadBeforeStart = room.getRoomStatePayload();
    const bobSlot = payloadBeforeStart.slots.find((s) => s.clientId === 'client-bob')!;
    expect(bobSlot.team).toBe('A');
    expect(bobSlot.slotIndex).toBe(1);
    expect(bobSlot.ready).toBe(true);

    // Verify P2PHostSession also launches cleanly with A-0 (local) + A-1 (remote) vs B-0 & B-1 (bots)
    const sentToPeers: Array<{ peerId: string; msg: P2PMessage }> = [];
    const fakeMesh = {
      sendToPeer: (peerId: string, msg: P2PMessage) => {
        sentToPeers.push({ peerId, msg });
      },
      broadcastToGuests: () => {},
      getPeerRtt: () => 25,
    } as unknown as P2PMesh;
    const p2pHost = new P2PHostSession(fakeMesh, payloadBeforeStart, 'client-alice');
    expect(p2pHost.localPlayerId).toBe('A-0');
    const startMsg = sentToPeers.find((e) => e.peerId === 'client-bob' && e.msg.t === 'p2p_match_start');
    expect(startMsg).toBeDefined();
    if (startMsg && startMsg.msg.t === 'p2p_match_start') {
      expect(startMsg.msg.yourPlayerId).toBe('A-1');
    }
    for (let i = 0; i < 30; i++) {
      p2pHost.step(1 / 60, createEmptyInput());
    }
    const compactSnaps = sentToPeers.filter((e) => e.peerId === 'client-bob' && e.msg.t === 'p2p_snap_c');
    expect(compactSnaps.length).toBeGreaterThan(5);
    const lastSnap = compactSnaps.at(-1)!.msg;
    expect(JSON.stringify(lastSnap).length).toBeLessThan(950);
    if (lastSnap.t === 'p2p_snap_c' && startMsg && startMsg.msg.t === 'p2p_match_start') {
      const inflated = decodeCompactSnapshot(lastSnap.s, startMsg.msg.initialState);
      expect(inflated.tick).toBe(lastSnap.tick);
      expect(inflated.players.length).toBe(4);
    }
    const p2pState = p2pHost.getRenderState();
    expect(p2pState.players.find((p) => p.id === 'A-0')!.controller).toBe('local');
    expect(p2pState.players.find((p) => p.id === 'A-1')!.controller).toBe('remote');
    expect(p2pState.players.find((p) => p.id === 'B-0')!.controller).toBe('bot');
    expect(p2pState.players.find((p) => p.id === 'B-1')!.controller).toBe('bot');

    // Host starts authoritative Room match WITHOUT separately calling setReady on host
    const started = room.startMatch('client-alice');
    expect(started.ok).toBe(true);
    expect(room.phase).toBe('playing');

    const sim = room.getSim()!;
    expect(sim.state.players.find((p) => p.id === 'A-0')!.controller).toBe('remote');
    expect(sim.state.players.find((p) => p.id === 'A-1')!.controller).toBe('remote');
    expect(sim.state.players.find((p) => p.id === 'B-0')!.controller).toBe('bot');
    expect(sim.state.players.find((p) => p.id === 'B-1')!.controller).toBe('bot');

    for (let i = 0; i < 60; i++) {
      room.stepAuthoritativeTick();
    }
    expect(sim.state.tick).toBe(60);

    room.dispose();
  });

  it('caps P2PHostSession snapshot flush rate to <= 32 Hz even during 10 FPS multi-tick catch-up frames', () => {
    const manager = new RoomManager();
    const alice = createMockSession('client-alice', 'Alice');
    const bob = createMockSession('client-bob', 'Bob');
    const room = manager.createRoom(alice.session, { ...DEFAULT_ONLINE_CONFIG, teamFormat: 2 });
    manager.joinRoom(bob.session, room.code);
    room.setReady('client-bob', true);

    const sentSnaps: number[] = [];
    const fakeMesh = {
      sendToPeer: (_peerId: string, msg: P2PMessage) => {
        if (msg.t === 'p2p_snap_c') sentSnaps.push(msg.tick);
        return true;
      },
      broadcastToGuests: () => {},
      getPeerRtt: () => 25,
      getAvgPacketBytes: () => 520,
      simSettings: { latencyMs: 0, lossPercent: 0 },
    } as unknown as P2PMesh;

    const p2pHost = new P2PHostSession(fakeMesh, room.getRoomStatePayload(), 'client-alice');
    // Activate frame-flush mode (as onRenderFrame does in browser)
    p2pHost.flushSnapshots(1000);

    // Simulate 1 full second at 10 FPS (10 frames × 5 fixed catch-up ticks per frame = 50 ticks)
    for (let frame = 0; frame < 10; frame++) {
      const nowMs = 1100 + frame * 100;
      for (let sub = 0; sub < 5; sub++) {
        p2pHost.step(1 / 60, createEmptyInput(), 1 / 60);
      }
      p2pHost.flushSnapshots(nowMs);
    }

    // At 10 FPS, flushSnapshots must emit at most 1 snapshot per frame (10 total, never 25+ burst!)
    expect(sentSnaps.length).toBeGreaterThanOrEqual(8);
    expect(sentSnaps.length).toBeLessThanOrEqual(10);

    // Simulate 1 full second at 144 Hz (144 frames): wall-clock throttle keeps snapshots strictly <= 33/s!
    sentSnaps.length = 0;
    for (let frame = 0; frame < 144; frame++) {
      const nowMs = 3000 + frame * (1000 / 144);
      if (frame % 2 === 0) {
        p2pHost.step(1 / 60, createEmptyInput(), 1 / 60);
      }
      p2pHost.flushSnapshots(nowMs);
    }
    expect(sentSnaps.length).toBeGreaterThanOrEqual(24);
    expect(sentSnaps.length).toBeLessThanOrEqual(34);

    p2pHost.dispose();
    room.dispose();
  });
});

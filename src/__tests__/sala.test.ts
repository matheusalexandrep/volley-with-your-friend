import { describe, expect, it } from 'vitest';
import { createEmptyInput, type MatchState } from '../game/types';
import {
  decodeCompactInput,
  decodeCompactSnapshot,
  encodeCompactInput,
  encodeCompactSnapshot,
  type CompactSnapshotWire,
} from '../net/compactCodec';
import { PROTOCOL_VERSION } from '../net/protocol';
import { MatchSim } from '../sim/MatchSim';
import {
  SALA_MAX_INPUTS_PER_SEC,
  SALA_MAX_MESSAGE_BYTES,
  Sala,
  type SalaContextLike,
} from '../../worker-sala/Sala';

interface MockHibSocket {
  ws: WebSocket;
  sent: Array<Record<string, unknown>>;
  closed: { code?: number; reason?: string } | null;
}

function createMockSalaHarness() {
  const storageMap = new Map<string, unknown>();
  let scheduledAlarm: number | null = null;
  const acceptedSockets = new Set<WebSocket>();

  const ctx: SalaContextLike = {
    storage: {
      async get<T>(key: string) {
        return storageMap.get(key) as T | undefined;
      },
      async put(key: string, value: unknown) {
        storageMap.set(key, structuredClone(value));
      },
      async delete(key: string) {
        return storageMap.delete(key);
      },
      async setAlarm(time: number | Date) {
        scheduledAlarm = typeof time === 'number' ? time : time.getTime();
      },
      async deleteAlarm() {
        scheduledAlarm = null;
      },
    },
    acceptWebSocket(ws: WebSocket) {
      acceptedSockets.add(ws);
    },
    getWebSockets() {
      return Array.from(acceptedSockets);
    },
  };

  function connectMockClient(): MockHibSocket {
    const sent: Array<Record<string, unknown>> = [];
    let attachment: unknown = null;
    const state: MockHibSocket = {
      ws: null as unknown as WebSocket,
      sent,
      closed: null,
    };

    const fakeWs = {
      readyState: 1,
      send(raw: string) {
        sent.push(JSON.parse(raw) as Record<string, unknown>);
      },
      close(code?: number, reason?: string) {
        state.closed = { code, reason };
        acceptedSockets.delete(fakeWs as unknown as WebSocket);
      },
      serializeAttachment(val: unknown) {
        attachment = structuredClone(val);
      },
      deserializeAttachment() {
        return attachment ? structuredClone(attachment) : null;
      },
    } as unknown as WebSocket;

    state.ws = fakeWs;
    acceptedSockets.add(fakeWs);
    return state;
  }

  const sala = new Sala(ctx);
  return {
    sala,
    connectMockClient,
    getStorage: () => storageMap,
    getAlarm: () => scheduledAlarm,
    removeSocket: (ws: WebSocket) => acceptedSockets.delete(ws),
  };
}

describe('Compact Codec & Durable Object Sala (Hibernation API)', () => {
  it('encodes/decodes compact inputs and snapshots at a fraction of verbose JSON size', () => {
    const sim = new MatchSim({
      playerName: 'Alice',
      teamFormat: 2,
      difficulty: 'medium',
      pointsPerSet: 15,
      bestOf: 3,
      switchSides: true,
    });

    const inputCmd = {
      seq: 42,
      tick: 120,
      input: {
        ...createEmptyInput(),
        moveX: 0.75123456,
        moveZ: -0.5012345,
        jump: true,
        primaryAction: true,
        aimX: 0.333333,
        aimDepth: 0.444444,
      },
    };
    const encIn = encodeCompactInput(inputCmd);
    const decIn = decodeCompactInput(encIn);
    expect(decIn).not.toBeNull();
    expect(decIn!.seq).toBe(42);
    expect(decIn!.input.jump).toBe(true);
    expect(decIn!.input.primaryAction).toBe(true);
    expect(decIn!.input.dive).toBe(false);
    expect(decIn!.input.moveX).toBeCloseTo(0.751, 3);

    const compactSnap = encodeCompactSnapshot(sim.state, false);
    const wireBytes = JSON.stringify({ t: 'snap_c', v: 1, tick: 1, seq: 1, s: compactSnap }).length;
    expect(wireBytes).toBeLessThan(950);

    const inflated = decodeCompactSnapshot(compactSnap, sim.state);
    expect(inflated.tick).toBe(sim.state.tick);
    expect(inflated.players.length).toBe(4);
    expect(inflated.players[0].name).toBe('Alice');
  });

  it('validates malformed/oversized messages, enforces room capacity (ROOM_FULL), and rate limits inputs', async () => {
    const h = createMockSalaHarness();
    const c1 = h.connectMockClient();
    const c2 = h.connectMockClient();
    const c3 = h.connectMockClient();

    // Malformed JSON
    await h.sala.webSocketMessage(c1.ws, '{not-valid-json');
    expect(c1.sent.at(-1)?.code).toBe('BAD_JSON');

    // Oversized message (> 4 KB)
    await h.sala.webSocketMessage(c1.ws, 'x'.repeat(SALA_MAX_MESSAGE_BYTES + 10));
    expect(c1.sent.at(-1)?.code).toBe('BAD_JSON');

    // Wrong protocol version closes socket with 4001
    const badVer = h.connectMockClient();
    await h.sala.webSocketMessage(
      badVer.ws,
      JSON.stringify({ t: 'hello', v: 999, clientId: 'cli-badver-1', name: 'Old', protocolVersion: 999 })
    );
    expect(badVer.sent.at(-1)?.code).toBe('VERSION_MISMATCH');
    expect(badVer.closed?.code).toBe(4001);

    // Ping responds immediately with pong
    await h.sala.webSocketMessage(c1.ws, JSON.stringify({ t: 'ping', v: PROTOCOL_VERSION, clientTime: 1234 }));
    expect(c1.sent.at(-1)?.t).toBe('pong');
    expect(c1.sent.at(-1)?.clientTime).toBe(1234);

    // Join 2 clients in default 1v1 room (max 2)
    await h.sala.webSocketMessage(
      c1.ws,
      JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, clientId: 'cli-alice-01', name: 'Alice', protocolVersion: PROTOCOL_VERSION })
    );
    await h.sala.webSocketMessage(
      c2.ws,
      JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, clientId: 'cli-bob-0002', name: 'Bob', protocolVersion: PROTOCOL_VERSION })
    );
    expect(h.sala.isLoopRunning()).toBe(false); // Hibernation-ready while in lobby!

    // 3rd client rejected with ROOM_FULL & close 4002
    await h.sala.webSocketMessage(
      c3.ws,
      JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, clientId: 'cli-carol-03', name: 'Carol', protocolVersion: PROTOCOL_VERSION })
    );
    expect(c3.sent.at(-1)?.code).toBe('ROOM_FULL');
    expect(c3.closed?.code).toBe(4002);

    // Rate limit test: flooding > SALA_MAX_INPUTS_PER_SEC does not crash and drops excess silently
    for (let i = 0; i < SALA_MAX_INPUTS_PER_SEC + 15; i++) {
      const tup = encodeCompactInput({ seq: i, tick: i, input: createEmptyInput() });
      await h.sala.webSocketMessage(c1.ws, JSON.stringify({ t: 'in_c', v: PROTOCOL_VERSION, i: [tup] }));
    }
    expect(c1.closed).toBeNull();

    h.sala.dispose();
  });

  it('simulates 2 connected clients playing a rally, mid-match disconnect/reconnect, and hibernation cleanup', async () => {
    const h = createMockSalaHarness();
    const alice = h.connectMockClient();
    const bob = h.connectMockClient();

    await h.sala.webSocketMessage(
      alice.ws,
      JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, clientId: 'cli-alice-11', name: 'Alice', protocolVersion: PROTOCOL_VERSION })
    );
    await h.sala.webSocketMessage(
      bob.ws,
      JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, clientId: 'cli-bob-2222', name: 'Bob', protocolVersion: PROTOCOL_VERSION })
    );
    await h.sala.webSocketMessage(
      bob.ws,
      JSON.stringify({ t: 'set_ready', v: PROTOCOL_VERSION, ready: true })
    );
    await h.sala.webSocketMessage(
      alice.ws,
      JSON.stringify({ t: 'start_match', v: PROTOCOL_VERSION })
    );

    expect(h.sala.getPhase()).toBe('playing');
    expect(h.sala.isLoopRunning()).toBe(true);

    const aliceStart = alice.sent.find((m) => m.t === 'match_start') as
      | { yourPlayerId: string; initialState: MatchState }
      | undefined;
    const bobStart = bob.sent.find((m) => m.t === 'match_start') as
      | { yourPlayerId: string; initialState: MatchState }
      | undefined;
    expect(aliceStart?.yourPlayerId).toBe('A-0');
    expect(bobStart?.yourPlayerId).toBe('B-0');

    // Stop real timer and drive deterministic authoritative ticks
    h.sala.dispose();

    // Alice holds primary to charge serve, then releases cleanly
    let seq = 0;
    for (let t = 0; t < 35; t++) {
      const held = t < 28;
      const tup = encodeCompactInput({
        seq: seq++,
        tick: t,
        input: {
          ...createEmptyInput(),
          primaryHeld: held,
          aimX: 0.4,
          aimDepth: 0.0,
        },
      });
      await h.sala.webSocketMessage(alice.ws, JSON.stringify({ t: 'in_c', v: PROTOCOL_VERSION, i: [tup] }));
      h.sala.stepAuthoritativeTick();
    }

    // Both clients received compact snapshots that inflate cleanly
    const bobSnaps = bob.sent.filter((m) => m.t === 'snap_c');
    expect(bobSnaps.length).toBeGreaterThan(5);
    const latestSnap = bobSnaps.at(-1)!;
    const inflated = decodeCompactSnapshot(latestSnap.s as CompactSnapshotWire, bobStart!.initialState);
    expect(inflated.tick).toBe(35);
    expect(inflated.ball.inPlay).toBe(true);

    // Bob drops unexpectedly -> bot takes over B-0 & Alice is notified
    h.removeSocket(bob.ws);
    await h.sala.webSocketClose(bob.ws, 1006, 'drop', false);
    expect(h.sala.getSim()!.state.players.find((p) => p.id === 'B-0')!.controller).toBe('bot');
    expect(alice.sent.some((m) => m.t === 'player_left' && m.playerId === 'B-0')).toBe(true);

    // Bob reconnects with same clientId -> reclaims B-0!
    const bobRec = h.connectMockClient();
    await h.sala.webSocketMessage(
      bobRec.ws,
      JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, clientId: 'cli-bob-2222', name: 'Bob', protocolVersion: PROTOCOL_VERSION })
    );
    expect(h.sala.getSim()!.state.players.find((p) => p.id === 'B-0')!.controller).toBe('remote');
    expect(bobRec.sent.some((m) => m.t === 'match_start' && m.yourPlayerId === 'B-0')).toBe(true);

    // Both leave intentionally -> loop stops, alarm scheduled, alarm wipes storage for hibernation!
    h.removeSocket(alice.ws);
    await h.sala.webSocketMessage(alice.ws, JSON.stringify({ t: 'leave_room', v: PROTOCOL_VERSION }));
    h.removeSocket(bobRec.ws);
    await h.sala.webSocketMessage(bobRec.ws, JSON.stringify({ t: 'leave_room', v: PROTOCOL_VERSION }));

    expect(h.sala.isLoopRunning()).toBe(false);
    expect(h.getAlarm()).not.toBeNull();
    await h.sala.alarm();
    expect(h.getStorage().has('room_meta')).toBe(false);
  });

  it('creates a 2v2 room with explicit config (fillWithBots=false) via create_room and lets a 2nd player join with zero errors', async () => {
    const h = createMockSalaHarness();
    const host = h.connectMockClient();
    const guest = h.connectMockClient();

    await h.sala.webSocketMessage(
      host.ws,
      JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, clientId: 'cli-host-2v2', name: 'Matheus', protocolVersion: PROTOCOL_VERSION })
    );
    await h.sala.webSocketMessage(
      host.ws,
      JSON.stringify({
        t: 'create_room',
        v: PROTOCOL_VERSION,
        config: {
          teamFormat: 2,
          difficulty: 'medium',
          pointsPerSet: 15,
          bestOf: 3,
          switchSides: true,
          isPublic: true,
          fillWithBots: false,
        },
      })
    );

    const hostErrors = host.sent.filter((m) => m.t === 'error');
    expect(hostErrors).toHaveLength(0);
    const createdState = h.sala.getRoomStatePayload();
    expect(createdState.config.teamFormat).toBe(2);
    expect(createdState.config.fillWithBots).toBe(false);
    expect(createdState.slots).toHaveLength(4);

    await h.sala.webSocketMessage(
      guest.ws,
      JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, clientId: 'cli-guest-2v2', name: 'Joao', protocolVersion: PROTOCOL_VERSION })
    );
    await h.sala.webSocketMessage(
      guest.ws,
      JSON.stringify({ t: 'join_room', v: PROTOCOL_VERSION, code: createdState.code })
    );

    const guestErrors = guest.sent.filter((m) => m.t === 'error');
    expect(guestErrors).toHaveLength(0);
    expect(h.sala.getRoomStatePayload().slots.filter((s) => s.clientId !== null)).toHaveLength(2);

    h.sala.dispose();
  });
});

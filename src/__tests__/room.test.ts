import { describe, expect, it } from 'vitest';
import type { WebSocket } from 'ws';
import { ClientSession } from '../../server/ClientSession';
import { DEFAULT_ONLINE_CONFIG, RoomManager } from '../../server/RoomManager';
import { GAME_CONFIG } from '../game/config';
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
});

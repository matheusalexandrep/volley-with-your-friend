import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { createGameServer, type GameServerInstance } from '../../server/index';
import { createEmptyInput } from '../game/types';
import { encodeMessage } from '../net/codec';
import { PROTOCOL_VERSION, type ClientMessage, type ServerMessage } from '../net/protocol';

interface TestWsClient {
  ws: WebSocket;
  messages: ServerMessage[];
  send(msg: ClientMessage): void;
  waitFor<T extends ServerMessage['t']>(
    type: T,
    predicate?: (msg: Extract<ServerMessage, { t: T }>) => boolean,
    timeoutMs?: number
  ): Promise<Extract<ServerMessage, { t: T }>>;
  close(): void;
}

function connectClient(url: string): Promise<TestWsClient> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const messages: ServerMessage[] = [];
    const waiters: Array<{
      type: ServerMessage['t'];
      predicate?: (m: ServerMessage) => boolean;
      resolve: (m: ServerMessage) => void;
    }> = [];

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString()) as ServerMessage;
      messages.push(msg);
      for (let i = waiters.length - 1; i >= 0; i--) {
        const w = waiters[i];
        if (w.type === msg.t && (!w.predicate || w.predicate(msg))) {
          waiters.splice(i, 1);
          w.resolve(msg);
        }
      }
    });

    ws.once('error', reject);
    ws.once('open', () => {
      resolve({
        ws,
        messages,
        send: (msg) => ws.send(encodeMessage(msg)),
        waitFor: <T extends ServerMessage['t']>(
          type: T,
          predicate?: (msg: Extract<ServerMessage, { t: T }>) => boolean,
          timeoutMs = 8000
        ) => {
          const existing = messages.find(
            (m) => m.t === type && (!predicate || predicate(m as Extract<ServerMessage, { t: T }>))
          );
          if (existing) return Promise.resolve(existing as Extract<ServerMessage, { t: T }>);

          return new Promise<Extract<ServerMessage, { t: T }>>((res, rej) => {
            const timer = setTimeout(
              () => rej(new Error(`Timed out waiting for "${type}"`)),
              timeoutMs
            );
            waiters.push({
              type,
              predicate: predicate as ((m: ServerMessage) => boolean) | undefined,
              resolve: (m) => {
                clearTimeout(timer);
                res(m as Extract<ServerMessage, { t: T }>);
              },
            });
          });
        },
        close: () => {
          try {
            ws.close();
          } catch {
            // ignore
          }
        },
      });
    });
  });
}

describe('Online Multiplayer WebSocket Integration', () => {
  let server: GameServerInstance | null = null;
  const openClients: TestWsClient[] = [];

  afterEach(async () => {
    for (const c of openClients) c.close();
    openClients.length = 0;
    if (server) {
      await server.close();
      server = null;
    }
  });

  it('connects 2 headless ws clients, plays a full rally, and delivers identical point events', async () => {
    server = await createGameServer({ port: 0, host: '127.0.0.1', disableDb: true });
    const wsUrl = `ws://127.0.0.1:${server.port}/ws`;

    // Verify /health endpoint
    const healthRes = await fetch(`http://127.0.0.1:${server.port}/health`);
    expect(healthRes.status).toBe(200);
    const healthJson = (await healthRes.json()) as { status: string; protocolVersion: number };
    expect(healthJson.status).toBe('ok');
    expect(healthJson.protocolVersion).toBe(PROTOCOL_VERSION);

    const alice = await connectClient(wsUrl);
    const bob = await connectClient(wsUrl);
    openClients.push(alice, bob);

    // 1. Handshake
    alice.send({ t: 'hello', v: PROTOCOL_VERSION, clientId: 'int-alice-1', name: 'Alice', protocolVersion: PROTOCOL_VERSION });
    bob.send({ t: 'hello', v: PROTOCOL_VERSION, clientId: 'int-bob-2', name: 'Bob', protocolVersion: PROTOCOL_VERSION });
    await Promise.all([alice.waitFor('welcome'), bob.waitFor('welcome')]);

    // 2. Alice creates a 1v1 room -> Bob joins by code
    alice.send({
      t: 'create_room',
      v: PROTOCOL_VERSION,
      config: {
        teamFormat: 1,
        difficulty: 'medium',
        pointsPerSet: 15,
        bestOf: 1,
        switchSides: false,
        isPublic: false,
        fillWithBots: false,
      },
    });
    const roomCreated = await alice.waitFor('room_state');
    const code = roomCreated.room.code;

    bob.send({ t: 'join_room', v: PROTOCOL_VERSION, code });
    await bob.waitFor('room_state', (m) => m.room.slots.filter((s) => s.clientId !== null).length === 2);

    // 3. Both mark Ready -> Alice starts match
    alice.send({ t: 'set_ready', v: PROTOCOL_VERSION, ready: true });
    bob.send({ t: 'set_ready', v: PROTOCOL_VERSION, ready: true });
    await alice.waitFor('room_state', (m) =>
      m.room.slots.every((s) => s.clientId !== null && s.ready)
    );

    alice.send({ t: 'start_match', v: PROTOCOL_VERSION });
    const [startA, startB] = await Promise.all([
      alice.waitFor('match_start'),
      bob.waitFor('match_start'),
    ]);
    expect(startA.yourPlayerId).toBe('A-0');
    expect(startB.yourPlayerId).toBe('B-0');

    // 4. Alice charges and releases an underhand serve right in the server's sweet spot -> guaranteed ACE!
    let seq = 0;
    let released = false;
    let postReleaseTicks = 0;
    const chargeInterval = setInterval(() => {
      // Read the latest authoritative serveCharge from server snapshots so CI timer jitter never misses the sweet spot
      for (let i = alice.messages.length - 1; i >= 0; i--) {
        const m = alice.messages[i];
        if (m.t === 'snapshot') {
          if (m.state.serveCharge >= 0.72) released = true;
          break;
        }
      }
      const charging = !released && seq < 90;
      alice.send({
        t: 'input',
        v: PROTOCOL_VERSION,
        inputs: [
          {
            seq,
            tick: seq,
            input: {
              ...createEmptyInput(),
              primaryHeld: charging,
              aimX: 0.52, // safely inside right half of opponent court, away from Bob at center
              aimDepth: 0.0, // safely mid-court depth, well away from net & baseline
            },
          },
        ],
      });
      seq++;
      if (released) postReleaseTicks++;
      if (postReleaseTicks >= 4 || seq > 100) clearInterval(chargeInterval);
    }, 16);

    try {
      const [pointA, pointB] = await Promise.all([
        alice.waitFor('events', (m) => m.events.some((e) => e.type === 'point'), 7000),
        bob.waitFor('events', (m) => m.events.some((e) => e.type === 'point'), 7000),
      ]);

      const evA = pointA.events.find((e) => e.type === 'point')!;
      const evB = pointB.events.find((e) => e.type === 'point')!;
      expect(pointA.tick).toBe(pointB.tick);
      expect(evA.point?.winner).toBe('A');
      expect(evB.point?.winner).toBe('A');
      expect(evA.point?.reason).toBe(evB.point?.reason);

      // Verify both clients also received synchronized authoritative snapshots showing score 1-0
      const [snapA, snapB] = await Promise.all([
        alice.waitFor('snapshot', (m) => m.state.score.A === 1),
        bob.waitFor('snapshot', (m) => m.state.score.A === 1),
      ]);
      expect(snapA.state.score).toEqual({ A: 1, B: 0 });
      expect(snapB.state.score).toEqual({ A: 1, B: 0 });
    } finally {
      clearInterval(chargeInterval);
    }
  });
});

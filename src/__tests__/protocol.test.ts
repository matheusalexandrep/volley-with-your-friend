import { describe, expect, it } from 'vitest';
import { createEmptyInput } from '../game/types';
import { decodeMessage, encodeMessage } from '../net/codec';
import {
  PROTOCOL_VERSION,
  sanitizeChatText,
  sanitizePlayerInput,
  sanitizePlayerName,
  validateClientMessage,
  type ClientMessage,
} from '../net/protocol';

describe('Network Protocol & Codec', () => {
  const sampleConfig = {
    teamFormat: 3 as const,
    difficulty: 'medium' as const,
    pointsPerSet: 15 as const,
    bestOf: 3 as const,
    switchSides: true,
    isPublic: true,
    fillWithBots: true,
  };

  const validMessages: ClientMessage[] = [
    { t: 'hello', v: PROTOCOL_VERSION, clientId: 'client-1234', name: 'Matheus', protocolVersion: PROTOCOL_VERSION },
    { t: 'create_room', v: PROTOCOL_VERSION, config: sampleConfig },
    { t: 'join_room', v: PROTOCOL_VERSION, code: 'K7Q2M' },
    { t: 'leave_room', v: PROTOCOL_VERSION },
    { t: 'quick_match', v: PROTOCOL_VERSION },
    { t: 'choose_slot', v: PROTOCOL_VERSION, team: 'B', slotIndex: 1 },
    { t: 'set_ready', v: PROTOCOL_VERSION, ready: true },
    { t: 'update_room_config', v: PROTOCOL_VERSION, config: sampleConfig },
    { t: 'start_match', v: PROTOCOL_VERSION },
    {
      t: 'input',
      v: PROTOCOL_VERSION,
      inputs: [{ seq: 1, tick: 10, input: createEmptyInput() }],
    },
    { t: 'ping', v: PROTOCOL_VERSION, clientTime: 12345.5 },
    { t: 'chat', v: PROTOCOL_VERSION, text: 'Bom jogo!' },
    { t: 'request_rematch', v: PROTOCOL_VERSION },
    { t: 'pause_vote', v: PROTOCOL_VERSION },
  ];

  it('encodes, decodes, and validates every client message type', () => {
    for (const msg of validMessages) {
      const encoded = encodeMessage(msg);
      const decoded = decodeMessage(encoded);
      expect(decoded).not.toBeNull();
      const validated = validateClientMessage(decoded!.data);
      expect(validated.ok).toBe(true);
      if (validated.ok) {
        expect(validated.msg.t).toBe(msg.t);
      }
    }
  });

  it('rejects mismatched protocol versions with VERSION_MISMATCH', () => {
    const res = validateClientMessage({
      t: 'hello',
      v: PROTOCOL_VERSION + 99,
      clientId: 'client-1234',
      name: 'Test',
      protocolVersion: PROTOCOL_VERSION + 99,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe('VERSION_MISMATCH');
    }
  });

  it('rejects payloads exceeding maxMessageBytes (16 KB)', () => {
    const huge = JSON.stringify({ t: 'chat', v: PROTOCOL_VERSION, text: 'a'.repeat(17000) });
    expect(decodeMessage(huge)).toBeNull();
  });

  it('clamps and normalizes PlayerInput fields and sanitizes names & chat', () => {
    const clamped = sanitizePlayerInput({
      moveX: 5,
      moveZ: 5,
      jump: true,
      dive: false,
      primaryAction: true,
      primaryHeld: true,
      secondaryAction: false,
      secondaryHeld: true,
      aimX: -99,
      aimDepth: 42,
      setTargetX: 7,
      setTargetZ: -3,
    });
    expect(Math.hypot(clamped.moveX, clamped.moveZ)).toBeCloseTo(1, 5);
    expect(clamped.aimX).toBe(-1);
    expect(clamped.aimDepth).toBe(1);
    expect(clamped.setTargetX).toBe(1);
    expect(clamped.setTargetZ).toBe(0);

    expect(sanitizePlayerName('  <Script>\u0007SuperLongPlayerName12345  ').length).toBeLessThanOrEqual(16);
    expect(sanitizePlayerName('   ')).toBe('Jogador');
    expect(sanitizeChatText('  oi\n\tgalera  ')).toBe('oi galera');
  });

  it('validates list_rooms and WebRTC rtc_signal offers, answers, and ICE candidates', () => {
    const listRes = validateClientMessage({ t: 'list_rooms', v: PROTOCOL_VERSION });
    expect(listRes.ok).toBe(true);

    const fakeSdp = 'v=0\r\no=- 123456 2 IN IP4 127.0.0.1\r\n' + 'a=line\r\n'.repeat(400);
    const offerWire = encodeMessage({
      t: 'rtc_signal',
      v: PROTOCOL_VERSION,
      toClientId: 'guest-client-99',
      signal: { type: 'offer', sdp: fakeSdp },
    });
    const decodedOffer = decodeMessage(offerWire);
    expect(decodedOffer).not.toBeNull();
    const offerRes = validateClientMessage(decodedOffer!.data);
    expect(offerRes.ok).toBe(true);

    const candRes = validateClientMessage({
      t: 'rtc_signal',
      v: PROTOCOL_VERSION,
      toClientId: 'host-client-1',
      signal: {
        type: 'candidate',
        candidate: 'candidate:1 1 UDP 2122252543 192.168.0.10 54321 typ host',
        sdpMid: '0',
        sdpMLineIndex: 0,
      },
    });
    expect(candRes.ok).toBe(true);
  });
});

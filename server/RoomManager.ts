import { GAME_CONFIG } from '../src/game/config';
import type { MatchConfigOnline, PublicRoomSummary } from '../src/net/protocol';
import type { ClientSession } from './ClientSession';
import type { OnlineMatchRecordInput } from './db/client';
import { Room } from './Room';

// 5-char unambiguous alphabet (no 0/O/1/I)
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const DEFAULT_ONLINE_CONFIG: MatchConfigOnline = {
  teamFormat: 3,
  difficulty: 'medium',
  pointsPerSet: 15,
  bestOf: 3,
  switchSides: true,
  isPublic: true,
  fillWithBots: true,
};

export class RoomManager {
  private readonly rooms = new Map<string, Room>();
  private readonly clientToRoom = new Map<string, string>();
  private readonly onMatchEnded?: (record: OnlineMatchRecordInput) => void;

  constructor(options?: { onMatchEnded?: (record: OnlineMatchRecordInput) => void }) {
    this.onMatchEnded = options?.onMatchEnded;
  }

  public generateRoomCode(): string {
    for (let attempt = 0; attempt < 200; attempt++) {
      let code = '';
      for (let i = 0; i < 5; i++) {
        code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return `R${Date.now().toString(36).slice(-4).toUpperCase()}`;
  }

  public getRoom(code: string): Room | undefined {
    return this.rooms.get(code.trim().toUpperCase());
  }

  public getRoomCount(): number {
    return this.rooms.size;
  }

  public listPublicRooms(): PublicRoomSummary[] {
    const list: PublicRoomSummary[] = [];
    for (const room of this.rooms.values()) {
      if (!room.config.isPublic) continue;
      if (room.getConnectedCount() === 0) continue;
      list.push(room.getPublicSummary());
    }
    // Lobby rooms first, then newest/most populated
    list.sort((a, b) => {
      if (a.phase === 'lobby' && b.phase !== 'lobby') return -1;
      if (a.phase !== 'lobby' && b.phase === 'lobby') return 1;
      return b.humanCount - a.humanCount;
    });
    return list;
  }

  public getRoomForClient(clientId: string): Room | undefined {
    const code = this.clientToRoom.get(clientId);
    if (!code) return undefined;
    return this.rooms.get(code);
  }

  public createRoom(session: ClientSession, config: MatchConfigOnline): Room {
    this.leaveCurrentRoom(session, true);
    const code = this.generateRoomCode();
    const room = new Room(
      code,
      session,
      config,
      (removedClientId, removedCode) => {
        if (this.clientToRoom.get(removedClientId) === removedCode) {
          this.clientToRoom.delete(removedClientId);
        }
      },
      this.onMatchEnded
    );
    this.rooms.set(code, room);
    this.clientToRoom.set(session.clientId, code);
    return room;
  }

  public joinRoom(
    session: ClientSession,
    rawCode: string
  ): { ok: true; room: Room; reconnected: boolean } | { ok: false; code: string; message: string } {
    const code = rawCode.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: `Sala "${code}" não encontrada.` };
    }

    if (session.roomCode && session.roomCode !== code) {
      this.leaveCurrentRoom(session, true);
    }

    const res = room.addClient(session);
    if (!res.ok) return res;
    this.clientToRoom.set(session.clientId, code);
    return { ok: true, room, reconnected: res.reconnected };
  }

  public quickMatch(session: ClientSession): Room {
    // Check if client already belongs to an active room
    const prev = this.getRoomForClient(session.clientId);
    if (prev && prev.hasClient(session.clientId)) {
      prev.addClient(session);
      return prev;
    }

    // Find first open public lobby room
    for (const room of this.rooms.values()) {
      if (room.isOpenForQuickMatch()) {
        const joined = this.joinRoom(session, room.code);
        if (joined.ok) return joined.room;
      }
    }

    // Otherwise create a new public 3v3 room
    return this.createRoom(session, { ...DEFAULT_ONLINE_CONFIG, isPublic: true });
  }

  public tryReconnect(session: ClientSession): Room | null {
    const prevCode = this.clientToRoom.get(session.clientId);
    if (!prevCode) return null;
    const room = this.rooms.get(prevCode);
    if (!room || !room.hasClient(session.clientId)) {
      this.clientToRoom.delete(session.clientId);
      return null;
    }
    const res = room.addClient(session);
    return res.ok ? room : null;
  }

  public leaveCurrentRoom(session: ClientSession, intentional: boolean): void {
    const code = session.roomCode ?? this.clientToRoom.get(session.clientId);
    if (!code) return;
    const room = this.rooms.get(code);
    if (!room) {
      session.roomCode = null;
      this.clientToRoom.delete(session.clientId);
      return;
    }
    room.removeClient(session.clientId, intentional);
  }

  public sweep(nowMs = Date.now()): void {
    for (const [code, room] of this.rooms) {
      room.sweepExpiredMembers(nowMs);
      if (
        room.emptySince !== null &&
        room.getConnectedCount() === 0 &&
        nowMs - room.emptySince >= GAME_CONFIG.net.emptyRoomTtlMs
      ) {
        room.dispose();
        this.rooms.delete(code);
      }
    }
  }

  public disposeAll(): void {
    for (const room of this.rooms.values()) {
      room.dispose();
    }
    this.rooms.clear();
    this.clientToRoom.clear();
  }
}

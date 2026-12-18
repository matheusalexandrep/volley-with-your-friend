import { GAME_CONFIG } from '../game/config';
import type { ClientMessage, ServerMessage } from './protocol';

/**
 * Pluggable wire codec. Currently uses compact UTF-8 JSON;
 * swapping to MessagePack / custom binary later only requires changing this file.
 */
export interface WireCodec {
  encode(msg: ClientMessage | ServerMessage): string;
  decode(raw: string | ArrayBuffer | Uint8Array): { data: unknown; byteLength: number } | null;
}

export const jsonCodec: WireCodec = {
  encode(msg: ClientMessage | ServerMessage): string {
    return JSON.stringify(msg);
  },

  decode(raw: string | ArrayBuffer | Uint8Array): { data: unknown; byteLength: number } | null {
    let text: string;
    let byteLength: number;

    if (typeof raw === 'string') {
      text = raw;
      byteLength = raw.length;
    } else if (raw instanceof Uint8Array) {
      byteLength = raw.byteLength;
      if (byteLength > GAME_CONFIG.net.maxMessageBytes) return null;
      text = new TextDecoder().decode(raw);
    } else {
      byteLength = raw.byteLength;
      if (byteLength > GAME_CONFIG.net.maxMessageBytes) return null;
      text = new TextDecoder().decode(new Uint8Array(raw));
    }

    if (byteLength > GAME_CONFIG.net.maxMessageBytes) {
      return null;
    }

    try {
      const data: unknown = JSON.parse(text);
      return { data, byteLength };
    } catch {
      return null;
    }
  },
};

export function encodeMessage(msg: ClientMessage | ServerMessage): string {
  return jsonCodec.encode(msg);
}

export function decodeMessage(
  raw: string | ArrayBuffer | Uint8Array
): { data: unknown; byteLength: number } | null {
  return jsonCodec.decode(raw);
}

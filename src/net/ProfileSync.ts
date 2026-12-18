import { sanitizeAppearance } from '../core/Storage';
import type { CharacterAppearance } from '../game/types';

export interface CloudPlayerProfile {
  clientId: string;
  name: string;
  appearance: CharacterAppearance;
  matchesPlayed: number;
  wins: number;
  losses: number;
  aces: number;
  attacks: number;
  blocks: number;
  updatedAt: string;
}

export interface CloudLeaderboardEntry {
  clientId: string;
  name: string;
  matchesPlayed: number;
  wins: number;
  losses: number;
  aces: number;
  attacks: number;
  blocks: number;
}

/**
 * Resolves the HTTP API base URL from VITE_API_URL or VITE_WS_URL,
 * falling back to same-origin (proxied to localhost:8080 by Vite in dev).
 */
export function resolveApiBaseUrl(): string {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const apiUrl = env?.VITE_API_URL?.trim();
  if (apiUrl) return apiUrl.replace(/\/+$/, '');

  const wsUrl = env?.VITE_WS_URL?.trim();
  if (wsUrl) {
    return wsUrl
      .replace(/^wss:\/\//i, 'https://')
      .replace(/^ws:\/\//i, 'http://')
      .replace(/\/ws\/?$/i, '')
      .replace(/\/+$/, '');
  }

  return '';
}

export async function syncProfileToCloud(
  clientId: string,
  name: string,
  appearance: CharacterAppearance
): Promise<boolean> {
  if (!clientId || typeof fetch === 'undefined') return false;
  try {
    const base = resolveApiBaseUrl();
    const res = await fetch(`${base}/api/profile/${encodeURIComponent(clientId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, appearance }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchProfileFromCloud(clientId: string): Promise<CloudPlayerProfile | null> {
  if (!clientId || typeof fetch === 'undefined') return null;
  try {
    const base = resolveApiBaseUrl();
    const res = await fetch(`${base}/api/profile/${encodeURIComponent(clientId)}`);
    if (!res.ok) return null;
    const data = (await res.json()) as { profile?: Partial<CloudPlayerProfile> };
    if (!data.profile || !data.profile.clientId) return null;
    return {
      clientId: data.profile.clientId,
      name: data.profile.name ?? 'Jogador',
      appearance: sanitizeAppearance(data.profile.appearance),
      matchesPlayed: data.profile.matchesPlayed ?? 0,
      wins: data.profile.wins ?? 0,
      losses: data.profile.losses ?? 0,
      aces: data.profile.aces ?? 0,
      attacks: data.profile.attacks ?? 0,
      blocks: data.profile.blocks ?? 0,
      updatedAt: data.profile.updatedAt ?? new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function fetchLeaderboard(limit = 20): Promise<CloudLeaderboardEntry[]> {
  if (typeof fetch === 'undefined') return [];
  try {
    const base = resolveApiBaseUrl();
    const res = await fetch(`${base}/api/leaderboard?limit=${encodeURIComponent(String(limit))}`);
    if (!res.ok) return [];
    const data = (await res.json()) as { leaderboard?: CloudLeaderboardEntry[] };
    return Array.isArray(data.leaderboard) ? data.leaderboard : [];
  } catch {
    return [];
  }
}

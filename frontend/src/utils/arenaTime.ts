import { api } from '../api/axiosClient';

export const ARENA_TIMEZONE = 'Asia/Kolkata';

let serverClockOffsetMs = 0;
let syncedOnce = false;
const listeners = new Set<() => void>();

export function subscribeArenaClock(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export async function syncArenaClock(): Promise<void> {
  try {
    const reqStart = Date.now();
    const { data } = await api.get<{ epochMs: number }>('/time');
    if (typeof data?.epochMs === 'number' && Number.isFinite(data.epochMs)) {
      const rttMid = (Date.now() - reqStart) / 2;
      const diff = data.epochMs - (Date.now() - rttMid);
      serverClockOffsetMs = Math.abs(diff) > 3000 ? diff : 0;
      syncedOnce = true;
      listeners.forEach((cb) => cb());
    }
  } catch {
    // Fallback cleanly to local OS clock if backend is unreachable
  }
}

export function isArenaClockSynced(): boolean {
  return syncedOnce;
}

export function getArenaNowMs(): number {
  return Date.now() + serverClockOffsetMs;
}

/**
 * Parses a backend LocalDateTime string (representing Chennai / IST wall clock)
 * into epoch milliseconds accurately regardless of browser timezone.
 */
export function parseArenaWallTime(iso: string): number {
  if (!iso) return getArenaNowMs();
  const hasOffset = /([zZ]|[+-]\d{2}:\d{2})$/.test(iso);
  const normalized = iso.length === 16 ? `${iso}:00` : iso;
  return new Date(hasOffset ? normalized : `${normalized}+05:30`).getTime();
}

export function formatArenaTime(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: ARENA_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(parseArenaWallTime(iso)));
}

export function formatArenaClockLabel(): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: ARENA_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(getArenaNowMs()));
}

export function formatArenaDateTime(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: ARENA_TIMEZONE,
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(parseArenaWallTime(iso)));
}

export function formatArenaDate(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: ARENA_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(parseArenaWallTime(iso)));
}

export function getArenaDateStr(offsetDays = 0): string {
  const target = new Date(getArenaNowMs() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: ARENA_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(target);
}

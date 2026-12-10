import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api/axiosClient';
import { Station, StationType } from '../types';
import { getArenaNowMs, parseArenaWallTime, subscribeArenaClock } from '../utils/arenaTime';
import { useArenaEvents } from './useArenaEvents';

export interface ZoneAvailabilitySummary {
  type: StationType;
  total: number;
  free: number;
  openSeats: number;
  totalSeats: number;
  minThirtyMinRate: number;
  minHourlyRate: number;
}

export interface LiveArenaPulseState {
  stations: Station[];
  loading: boolean;
  error: string | null;
  nowMs: number;
  totalBooths: number;
  freeBooths: number;
  totalSeats: number;
  openSeats: number;
  zones: Record<StationType, ZoneAvailabilitySummary>;
  refresh: (silent?: boolean) => void;
  isStationFull: (station: Station) => boolean;
}

/**
 * Shared live-availability React hook backed by `/api/stations`,
 * server-sent `arena-update` events, and synced arena wall clock.
 */
export function useLiveArenaPulse(): LiveArenaPulseState {
  const [stations, setStations] = useState<Station[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => getArenaNowMs());

  const refresh = useCallback((silent = false) => {
    if (!silent) setLoading(true);
    api
      .get<Station[]>('/stations')
      .then((res) => {
        setStations(res.data ?? []);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!silent) {
          const msg =
            (err as { response?: { data?: { message?: string } }; message?: string })?.response
              ?.data?.message ||
            (err as { message?: string })?.message ||
            'Failed to load arena availability';
          setError(msg);
        }
      })
      .finally(() => {
        if (!silent) setLoading(false);
      });
  }, []);

  useArenaEvents(() => refresh(true));

  useEffect(() => {
    refresh(false);
    const unsubClock = subscribeArenaClock(() => setNowMs(getArenaNowMs()));
    const safetySyncId = window.setInterval(() => refresh(true), 30_000);
    const tickId = window.setInterval(() => setNowMs(getArenaNowMs()), 15_000);
    return () => {
      unsubClock();
      window.clearInterval(safetySyncId);
      window.clearInterval(tickId);
    };
  }, [refresh]);

  const isStationFull = useCallback(
    (s: Station) => {
      if (s.status !== 'AVAILABLE' || !s.occupiedNow) return false;
      if (!s.occupiedUntil) return true;
      return parseArenaWallTime(s.occupiedUntil) > nowMs;
    },
    [nowMs]
  );

  const summary = useMemo(() => {
    const createZone = (type: StationType): ZoneAvailabilitySummary => ({
      type,
      total: 0,
      free: 0,
      openSeats: 0,
      totalSeats: 0,
      minThirtyMinRate: 0,
      minHourlyRate: 0,
    });

    const zones: Record<StationType, ZoneAvailabilitySummary> = {
      PC: createZone('PC'),
      PS5: createZone('PS5'),
      VR: createZone('VR'),
    };

    let freeBooths = 0;
    let totalSeats = 0;
    let openSeats = 0;

    for (const s of stations) {
      const cap = s.maxCapacity ?? 1;
      const availableNow = s.status === 'AVAILABLE' && !isStationFull(s);
      const hourly = Number(s.hourlyRate || 0);
      const halfHr = Math.round(hourly * 0.8);

      totalSeats += cap;
      if (availableNow) {
        freeBooths += 1;
        openSeats += cap;
      }

      const z = zones[s.type];
      if (z) {
        z.total += 1;
        z.totalSeats += cap;
        if (availableNow) {
          z.free += 1;
          z.openSeats += cap;
        }
        if (hourly > 0 && (z.minHourlyRate === 0 || hourly < z.minHourlyRate)) {
          z.minHourlyRate = hourly;
          z.minThirtyMinRate = halfHr;
        }
      }
    }

    return {
      totalBooths: stations.length,
      freeBooths,
      totalSeats,
      openSeats,
      zones,
    };
  }, [stations, isStationFull]);

  return {
    stations,
    loading,
    error,
    nowMs,
    ...summary,
    refresh,
    isStationFull,
  };
}

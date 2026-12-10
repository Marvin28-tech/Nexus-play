import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/axiosClient';
import { useArenaEvents } from './useArenaEvents';

export function useSiteMediaSlots() {
  const [slots, setSlots] = useState<Record<string, string>>({});

  const refresh = useCallback(() => {
    api
      .get<Record<string, string>>('/media/slots')
      .then((res) => setSlots(res.data ?? {}))
      .catch(() => {
        // Keep static defaults when backend is unavailable
      });
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useArenaEvents(() => {
    refresh();
  });

  const resolveSlot = useCallback(
    (slotKey: string, fallbackUrl: string): string => slots[slotKey] || fallbackUrl,
    [slots]
  );

  return { slots, resolveSlot, refresh };
}

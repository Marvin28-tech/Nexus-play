import { useEffect, useRef } from 'react';

export function useArenaEvents(onUpdate: () => void) {
  const callbackRef = useRef(onUpdate);
  callbackRef.current = onUpdate;

  useEffect(() => {
    if (typeof EventSource === 'undefined') return;
    const source = new EventSource('/api/events/stream');
    const handleUpdate = () => {
      callbackRef.current();
    };
    source.addEventListener('arena-update', handleUpdate);
    return () => {
      source.removeEventListener('arena-update', handleUpdate);
      source.close();
    };
  }, []);
}

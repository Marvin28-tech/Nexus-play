import React, { useEffect, useState } from 'react';
import { getArenaNowMs, parseArenaWallTime, subscribeArenaClock } from '../utils/arenaTime';

interface CountdownTimerProps {
  startTime: string;
  endTime: string;
}

export const CountdownTimer: React.FC<CountdownTimerProps> = ({ startTime, endTime }) => {
  const [now, setNow] = useState(() => getArenaNowMs());

  useEffect(() => {
    const tick = () => setNow(getArenaNowMs());
    const unsub = subscribeArenaClock(tick);
    const id = setInterval(tick, 1000);
    return () => {
      unsub();
      clearInterval(id);
    };
  }, []);

  const start = parseArenaWallTime(startTime);
  const end = parseArenaWallTime(endTime);

  if (now < start) {
    const minsToStart = Math.max(1, Math.ceil((start - now) / 60000));
    if (minsToStart >= 1440) {
      const days = Math.floor(minsToStart / 1440);
      const hrs = Math.floor((minsToStart % 1440) / 60);
      return <span className="text-xs text-amber-300">Starts in {days}d {hrs}h</span>;
    }
    if (minsToStart >= 60) {
      const hrs = Math.floor(minsToStart / 60);
      const rem = minsToStart % 60;
      return (
        <span className="text-xs text-amber-300">
          Starts in {hrs}h{rem > 0 ? ` ${rem}m` : ''}
        </span>
      );
    }
    return <span className="text-xs text-amber-300">Starts in {minsToStart}m</span>;
  }

  const remainingMs = end - now;
  if (remainingMs <= 0) {
    return <span className="text-xs text-slate-400">Time ended</span>;
  }

  const totalSecs = Math.floor(remainingMs / 1000);
  const hrs = Math.floor(totalSecs / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;
  const pad = (n: number) => String(n).padStart(2, '0');

  return (
    <span className="font-mono text-sm font-semibold text-emerald-400">
      {hrs > 0 ? `${pad(hrs)}:` : ''}
      {pad(mins)}:{pad(secs)} left
    </span>
  );
};

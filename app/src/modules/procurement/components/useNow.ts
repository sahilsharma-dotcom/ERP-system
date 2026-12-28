import { useEffect, useState } from 'react';

/** Tick interval for live elapsed-time counters (tests shorten it). */
export const clock = { tickMs: 20000 };

/** Re-renders every `clock.tickMs` with the current time. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), clock.tickMs);
    return () => clearInterval(t);
  }, []);
  return now;
}

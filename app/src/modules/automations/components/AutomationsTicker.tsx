import { useEffect } from 'react';
import { useSession } from '@/api';
import { automationsApi } from '../api';

const MINUTE = 60_000;

/** Runs the sweep on login (and plant switch) and every minute while the app is open. Renders nothing. */
export function AutomationsTicker() {
  const s = useSession();
  const plant = s?.plant;
  useEffect(() => {
    if (!plant) return;
    const tick = () => void automationsApi.run().catch(() => undefined);
    tick();
    const t = setInterval(tick, MINUTE);
    return () => clearInterval(t);
  }, [plant]);
  return null;
}

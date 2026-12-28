import { useSyncExternalStore } from 'react';
import { useAppStore, STORAGE_KEY } from '@/store/db';
import { getSession, setSession } from '@/store/session';
import { loadFixture, loadFreshStart, dataMode, type DataMode } from '@/data/fixtures';
import type { PlantCode, RoleCode, Session } from '@/types';

/** Reactive current session (null = logged out). */
export const useSession = (): Session | null => useSyncExternalStore(useAppStore.subscribe, () => useAppStore.getState().session);

/** Reactive data mode: 'demo' (seeded history) or 'fresh' (masters only). */
export const useDataMode = (): DataMode =>
  useSyncExternalStore(useAppStore.subscribe, () => (useAppStore.getState().db.meta.fixture === 'fresh' ? 'fresh' : 'demo'));

export const sessionApi = {
  dataMode: (): DataMode => dataMode(),
  get: (): Session | null => getSession(),
  login(plant: PlantCode, role: RoleCode = 'PH'): void {
    setSession({ plant, role });
  },
  /** Switch plant without a page reload (TC-S00-07). */
  switchPlant(plant: PlantCode): void {
    const s = getSession();
    setSession({ plant, role: s?.role ?? 'PH' });
  },
  switchRole(role: RoleCode): void {
    const s = getSession();
    if (s) setSession({ ...s, role });
  },
  logout(): void {
    setSession(null);
  },
  /** Clear localStorage, re-seed the demo fixture and return to login (TC-S00-11). */
  resetDemo(): void {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
    loadFixture('demo');
    setSession(null);
  },
  /** Clear everything and start with masters only (no stock, documents or history); return to login. */
  startFresh(): void {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
    loadFreshStart();
    setSession(null);
  },
  /** Re-load a data mode from scratch: demo (seeded history) or fresh (masters only). */
  loadData(mode: DataMode): void {
    if (mode === 'fresh') sessionApi.startFresh();
    else sessionApi.resetDemo();
  },
};

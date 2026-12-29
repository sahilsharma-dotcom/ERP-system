import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { NavGroup } from '@/app/nav.registry';
import type { RoleCode } from '@/types';

/**
 * UI preferences, kept apart from the domain store (`pashupati-erp:v1`) so Fresh start and
 * Demo data never reset them. One record per Role. Add new per-Role fields to `UiPrefs`.
 */
export interface UiPrefs {
  /** Sidebar groups the user opened (the active route's group opens on top of these). */
  openGroups: NavGroup[];
  /** The desktop sidebar is shrunk to the icon rail. */
  rail: boolean;
}

export const UI_PREFS_KEY = 'pashupati-erp:ui-prefs:v1';

const DEFAULT_PREFS: UiPrefs = { openGroups: [], rail: false };

interface UiPrefsState {
  byRole: Partial<Record<RoleCode, Partial<UiPrefs>>>;
}

export const useUiPrefsStore = create<UiPrefsState>()(
  persist((): UiPrefsState => ({ byRole: {} }), { name: UI_PREFS_KEY, version: 1 }),
);

const withDefaults = (p: Partial<UiPrefs> | undefined): UiPrefs => ({ ...DEFAULT_PREFS, ...p });

export const getUiPrefs = (role: RoleCode | undefined): UiPrefs =>
  withDefaults(role ? useUiPrefsStore.getState().byRole[role] : undefined);

/** Merge a patch into a Role's preferences. No-op without a Role. */
export function updateUiPrefs(role: RoleCode | undefined, patch: Partial<UiPrefs> | ((p: UiPrefs) => Partial<UiPrefs>)): void {
  if (!role) return;
  useUiPrefsStore.setState((s) => {
    const cur = withDefaults(s.byRole[role]);
    const next = typeof patch === 'function' ? patch(cur) : patch;
    return { byRole: { ...s.byRole, [role]: { ...cur, ...next } } };
  });
}

/** Reactive preferences for a Role (defaults when none saved). */
export function useUiPrefs(role: RoleCode | undefined): UiPrefs {
  const raw = useUiPrefsStore((s) => (role ? s.byRole[role] : undefined));
  return withDefaults(raw);
}

/** Test-only: forget every Role's preferences. */
export function __resetUiPrefs(): void {
  useUiPrefsStore.setState({ byRole: {} });
}

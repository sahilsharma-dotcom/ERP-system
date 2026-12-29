import { create } from 'zustand';
import { persist, createJSONStorage, type StateStorage } from 'zustand/middleware';
import { createDraft, finishDraft, isDraft, current, type Draft } from 'immer';
import { emptyDb, type Db } from './schema';
import type { Session } from '@/types';

export type { Db };
export type DbDraft = Draft<Db>;

export interface AppState {
  db: Db;
  session: Session | null;
  /** Bumped on every commit or session change; drives `useApi` refetches. Not persisted. */
  version: number;
}

export const STORAGE_KEY = 'pashupati-erp:v1';

const safeStorage: StateStorage = {
  getItem: (k) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  setItem: (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch (e) {
      console.warn('[store] could not persist state (quota?)', e);
    }
  },
  removeItem: (k) => {
    try {
      localStorage.removeItem(k);
    } catch {
      /* ignore */
    }
  },
};

/**
 * The single app store. ONLY `src/api/*`, `src/lib/*` and module service/logic files
 * may import this; screens go through `@/api` (enforced by ESLint).
 */
export const useAppStore = create<AppState>()(
  persist((): AppState => ({ db: emptyDb(), session: null, version: 0 }), {
    name: STORAGE_KEY,
    storage: createJSONStorage(() => safeStorage),
    partialize: (s) => ({ db: s.db, session: s.session }),
    version: 1,
    // No migrations: a blob saved before a collection existed hydrates without it, so fill gaps from emptyDb().
    merge: (persisted, current) => {
      const p = (persisted ?? {}) as Partial<AppState>;
      return { ...current, ...p, db: p.db ? { ...emptyDb(), ...p.db } : current.db };
    },
  }),
);

let active: DbDraft | null = null;

/** Convert drafts in a transaction's return value to plain objects before the draft is revoked. */
function detach<T>(v: T): T {
  if (isDraft(v)) return current(v as Draft<T>) as T;
  if (Array.isArray(v)) return v.map(detach) as T;
  if (v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) {
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) o[k] = detach(x);
    return o as T;
  }
  return v;
}

/**
 * Run `fn` atomically against a mutable draft of the db. If it throws, nothing is
 * committed (rollback). Nested calls join the outer transaction.
 */
export function transact<T>(fn: (db: DbDraft) => T): T {
  if (active) return fn(active);
  const draft = createDraft(useAppStore.getState().db);
  active = draft;
  let result: T;
  try {
    result = detach(fn(draft));
  } catch (e) {
    active = null;
    throw e;
  }
  active = null;
  const next = finishDraft(draft) as Db;
  useAppStore.setState((s) => ({ db: next, version: s.version + 1 }));
  return result;
}

/** True while inside `transact`. */
export const inTransaction = (): boolean => active !== null;

/** The current db: the open transaction's draft if any (so reads see pending writes), else the committed state. */
export const getDb = (): Db => (active as Db | null) ?? useAppStore.getState().db;

/** Replace the whole db (fixtures / reset). */
export function replaceDb(db: Db): void {
  useAppStore.setState((s) => ({ db, version: s.version + 1 }));
}

/** Sequential, deterministic ids: newId('sr') → 'sr_1', 'sr_2', ... */
export function newId(prefix: string): string {
  return transact((db) => {
    const key = `id:${prefix}`;
    const n = (db.counters[key] ?? 0) + 1;
    db.counters[key] = n;
    return `${prefix}_${n}`;
  });
}

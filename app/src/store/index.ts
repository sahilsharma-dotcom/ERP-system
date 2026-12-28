/**
 * Store entry point (§0.3 "Store slices"). The db is one normalised object of
 * collections (see schema.ts), so features do not add slices; they add
 * collections to `Collections` (contract change) and seed them via the seed registry.
 */
export { useAppStore, transact, getDb, newId, replaceDb, inTransaction, STORAGE_KEY } from './db';
export type { Db, DbDraft, AppState } from './db';
export { getSession, setSession, requireSession, activePlant, currentRole, requireRole } from './session';
export { COLLECTION_NAMES, emptyDb } from './schema';
export type { Collections, CollectionName } from './schema';

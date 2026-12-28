import { DuplicateRegistrationError } from './errors';
export { DuplicateRegistrationError };

export interface Registry<T extends { id: string }> {
  register(entry: T): T;
  list(): T[];
  get(id: string): T | undefined;
  /** Test-only. */
  unregister(id: string): void;
}

/** A simple id-keyed registry. Registering the same id twice throws. */
export function createRegistry<T extends { id: string }>(name: string): Registry<T> {
  const entries = new Map<string, T>();
  return {
    register(entry) {
      if (entries.has(entry.id)) throw new DuplicateRegistrationError(`${name} "${entry.id}" is already registered`);
      entries.set(entry.id, entry);
      return entry;
    },
    list: () => [...entries.values()],
    get: (id) => entries.get(id),
    unregister: (id) => void entries.delete(id),
  };
}

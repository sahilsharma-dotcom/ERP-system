import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useAppStore } from '@/store/db';
import { toErrorInfo } from '@/lib/errors';

export interface ApiState<T> {
  data: T | undefined;
  error: { code: string; message: string } | undefined;
  /** True only until the first result arrives (refetches keep showing old data). */
  loading: boolean;
  reload: () => void;
}

/** Store version: changes on every commit or session switch. */
export const useDataVersion = (): number => useSyncExternalStore(useAppStore.subscribe, () => useAppStore.getState().version);

/**
 * Fetch through the api and refetch automatically whenever data changes anywhere
 * (so screens update live, e.g. TC-S40-09, TC-S50-05, TC-S90-14).
 */
export function useApi<T>(fetcher: () => Promise<T>, deps: unknown[] = []): ApiState<T> {
  const version = useDataVersion();
  const [state, setState] = useState<{ data?: T; error?: { code: string; message: string }; loading: boolean }>({ loading: true });
  const [nonce, setNonce] = useState(0);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  useEffect(() => {
    let alive = true;
    fetcherRef.current().then(
      (data) => alive && setState({ data, loading: false }),
      (e) => alive && setState((s) => ({ data: s.data, error: toErrorInfo(e), loading: false })),
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, nonce, ...deps]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return { data: state.data, error: state.error, loading: state.loading, reload };
}

/** Run a mutation with pending + error state. `run` resolves to the result or undefined on error. */
export function useAction<A extends unknown[], R>(fn: (...args: A) => Promise<R>) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<{ code: string; message: string } | undefined>();
  const run = useCallback(
    async (...args: A): Promise<R | undefined> => {
      setPending(true);
      setError(undefined);
      try {
        return await fn(...args);
      } catch (e) {
        setError(toErrorInfo(e));
        return undefined;
      } finally {
        setPending(false);
      }
    },
    [fn],
  );
  return { run, pending, error, clearError: () => setError(undefined) };
}

import { useSyncExternalStore } from 'react';

const QUERY = '(max-width: 767px)';
const mql = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(QUERY) : null);

/** < 768px → MobileShell (S-00 AC7). */
export function useIsMobile(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = mql();
      m?.addEventListener?.('change', cb);
      return () => m?.removeEventListener?.('change', cb);
    },
    () => !!mql()?.matches,
    () => false,
  );
}

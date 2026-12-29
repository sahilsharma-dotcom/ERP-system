import { useEffect, useRef, useState } from 'react';
import { useDataVersion } from '@/api/useApi';
import type { NavEntry } from '@/app/nav.registry';
import { cn } from '@/lib/utils';

/** Re-evaluates a nav entry's badge whenever store data changes. */
export function useNavBadge(entry: NavEntry): number {
  const v = useDataVersion();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!entry.badge) return;
    let live = true;
    Promise.resolve()
      .then(() => entry.badge!())
      .then((x) => live && setN(x || 0))
      .catch(() => live && setN(0));
    return () => {
      live = false;
    };
  }, [entry, v]);
  return n;
}

export function NavBadge({ entry, className }: { entry: NavEntry; className?: string }) {
  return <CountPill n={useNavBadge(entry)} className={className} />;
}

/** Sum of several entries' badges (a closed group's header count), re-evaluated on data changes. */
export function useNavBadgeTotal(entries: NavEntry[]): number {
  const v = useDataVersion();
  const [n, setN] = useState(0);
  const ref = useRef(entries);
  ref.current = entries;
  const key = entries.filter((e) => e.badge).map((e) => e.id).join('|');
  useEffect(() => {
    const withBadge = ref.current.filter((e) => e.badge);
    if (!withBadge.length) {
      setN(0);
      return;
    }
    let live = true;
    Promise.all(withBadge.map((e) => Promise.resolve().then(() => e.badge!()).then((x) => x || 0).catch(() => 0)))
      .then((xs) => live && setN(xs.reduce((a, b) => a + b, 0)));
    return () => {
      live = false;
    };
  }, [key, v]);
  return n;
}

export function CountPill({ n, className }: { n: number; className?: string }) {
  if (!n) return null;
  return (
    <span className={cn('num ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1.5 text-[11px] font-bold text-white', className)}>
      {n > 99 ? '99+' : n}
    </span>
  );
}

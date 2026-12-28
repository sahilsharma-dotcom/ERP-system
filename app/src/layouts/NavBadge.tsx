import { useEffect, useState } from 'react';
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
  const n = useNavBadge(entry);
  if (!n) return null;
  return (
    <span className={cn('num ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1.5 text-[11px] font-bold text-white', className)}>
      {n > 99 ? '99+' : n}
    </span>
  );
}

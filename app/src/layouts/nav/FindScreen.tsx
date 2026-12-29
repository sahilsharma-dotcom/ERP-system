import { Search } from 'lucide-react';

/**
 * The sidebar's "Find a screen" box. Escape clears it; Enter calls `onSubmit` (open the first match).
 * The query itself is temporary state owned by the caller and passed to `useNavGroups(query)`.
 */
export function FindScreen({ value, onChange, onSubmit }: { value: string; onChange: (q: string) => void; onSubmit: () => void }) {
  return (
    <div className="relative px-1">
      <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
      <input type="search" aria-label="Find a screen" placeholder="Find a screen" value={value} autoComplete="off"
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') { e.preventDefault(); onChange(''); }
          else if (e.key === 'Enter') { e.preventDefault(); onSubmit(); }
        }}
        className="h-8 w-full rounded-lg border border-line bg-canvas/60 pl-8 pr-2 text-[13px] text-ink placeholder:text-faint focus:border-brand focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand/20 [&::-webkit-search-cancel-button]:hidden" />
    </div>
  );
}

/** Shown in place of the groups when the find box matches nothing. */
export function NoScreensMatch() {
  return <p role="status" className="px-3 py-2 text-[12.5px] text-muted">No screens match</p>;
}

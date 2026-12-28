import { useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronsUpDown, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { inputClass } from './input';

export interface ComboOption { value: string; label: string; hint?: string; badge?: ReactNode }

export interface ComboboxProps {
  options: ComboOption[];
  value?: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** Footer slot, e.g. "+ Add new dealer". Receives the typed query. */
  footer?: (query: string, close: () => void) => ReactNode;
  invalid?: boolean;
  id?: string;
  'aria-label'?: string;
  inputSize?: 'md' | 'lg';
  emptyText?: string;
}

/** Searchable single-select. Type to filter; options are role="option". */
export function Combobox({ options, value, onChange, placeholder = 'Search…', footer, invalid, id, inputSize = 'md', emptyText = 'No matches', ...rest }: ComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const listId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const selected = options.find((o) => o.value === value);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => `${o.label} ${o.hint ?? ''}`.toLowerCase().includes(q)) : options;
  }, [options, query]);
  const close = () => { setOpen(false); setQuery(''); };

  return (
    <div ref={ref} className="relative" onBlur={(e) => { if (!ref.current?.contains(e.relatedTarget as Node)) close(); }}>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
        <input
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-invalid={invalid || undefined}
          aria-label={rest['aria-label']}
          autoComplete="off"
          className={cn(inputClass, inputSize === 'lg' ? 'h-12 text-[15px]' : 'h-10', 'pl-9 pr-9')}
          placeholder={selected ? selected.label : placeholder}
          value={open ? query : (selected?.label ?? '')}
          onFocus={() => setOpen(true)}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') close();
            if (e.key === 'Enter' && open && filtered[0]) { e.preventDefault(); onChange(filtered[0].value); close(); }
          }}
        />
        <ChevronsUpDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
      </div>
      {open && (
        <div className="absolute z-50 mt-1.5 w-full overflow-hidden rounded-xl border border-line bg-surface shadow-[var(--shadow-pop)] animate-pop">
          <ul id={listId} role="listbox" className="scrollbar-thin max-h-64 overflow-auto p-1">
            {filtered.length === 0 && <li className="px-3 py-6 text-center text-[13px] text-muted">{emptyText}</li>}
            {filtered.map((o) => (
              <li
                key={o.value}
                role="option"
                aria-selected={o.value === value}
                tabIndex={-1}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => { onChange(o.value); close(); }}
                className={cn('flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-[14px] hover:bg-brand-soft', o.value === value && 'bg-brand-soft')}
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium text-ink">{o.label}</div>
                  {o.hint && <div className="truncate text-[12px] text-muted">{o.hint}</div>}
                </div>
                {o.badge}
                {o.value === value && <Check className="size-4 text-brand" />}
              </li>
            ))}
          </ul>
          {footer && <div className="border-t border-line p-1" onMouseDown={(e) => e.preventDefault()}>{footer(query, close)}</div>}
        </div>
      )}
    </div>
  );
}

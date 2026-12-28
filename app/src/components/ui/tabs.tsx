import type { ReactNode } from 'react';
import * as T from '@radix-ui/react-tabs';
import { cn } from '@/lib/utils';

export const Tabs = T.Root;
export const TabsContent = ({ className, ...p }: T.TabsContentProps) => <T.Content className={cn('animate-enter outline-none', className)} {...p} />;

export function TabsList({ children, className }: { children: ReactNode; className?: string }) {
  return <T.List className={cn('inline-flex items-center gap-1 rounded-xl border border-line bg-canvas p-1', className)}>{children}</T.List>;
}

export function TabsTrigger({ value, children, count, className }: { value: string; children: ReactNode; count?: number; className?: string }) {
  return (
    <T.Trigger value={value} className={cn('inline-flex h-8 items-center gap-2 rounded-lg px-3 text-[13px] font-medium text-muted transition-all hover:text-ink data-[state=active]:bg-surface data-[state=active]:text-ink data-[state=active]:shadow-[var(--shadow-card)]', className)}>
      {children}
      {count !== undefined && <span className="num rounded-md bg-ink/[0.06] px-1.5 py-px text-[11px] font-semibold text-ink-2">{count}</span>}
    </T.Trigger>
  );
}

/** Lightweight segmented control (period toggles etc). */
export function Segmented<T extends string>({ value, onChange, options, className, size = 'md' }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; className?: string; size?: 'sm' | 'md' }) {
  return (
    <div role="radiogroup" className={cn('inline-flex items-center gap-1 rounded-xl border border-line bg-canvas p-1', className)}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} onClick={() => onChange(o.value)}
          className={cn('rounded-lg px-3 font-medium transition-all', size === 'sm' ? 'h-7 text-[12px]' : 'h-8 text-[13px]', o.value === value ? 'bg-surface text-ink shadow-[var(--shadow-card)]' : 'text-muted hover:text-ink')}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

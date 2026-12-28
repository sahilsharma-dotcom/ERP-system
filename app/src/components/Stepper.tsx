import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface StepDef { label: string; hint?: string }

/** Horizontal progress stepper. `current` is 1-based; earlier steps are done. */
export function Stepper({ steps, current, onStepClick, className, allDone }: { steps: StepDef[]; current: number; onStepClick?: (index1: number) => void; className?: string; allDone?: boolean }) {
  return (
    <ol className={cn('flex w-full items-start overflow-x-auto scrollbar-thin pb-1', className)}>
      {steps.map((s, i) => {
        const n = i + 1;
        const state = allDone || n < current ? 'done' : n === current ? 'current' : 'upcoming';
        return (
          <li key={s.label} data-state={state} aria-current={state === 'current' ? 'step' : undefined} className="relative flex min-w-[92px] flex-1 flex-col items-center text-center">
            {i > 0 && <span className={cn('absolute right-1/2 top-4 h-0.5 w-full -translate-y-1/2', state === 'upcoming' ? 'bg-line' : 'bg-brand')} />}
            <button type="button" aria-label={`Step ${n}: ${s.label}${state === 'done' ? ' (done)' : ''}`} disabled={!onStepClick || state === 'upcoming'} onClick={() => onStepClick?.(n)}
              className={cn('relative z-10 grid size-8 place-items-center rounded-full text-[12px] font-bold transition-all',
                state === 'done' && 'brand-gradient text-white shadow-[var(--shadow-brand)]',
                state === 'current' && 'bg-surface text-brand ring-2 ring-brand shadow-[0_0_0_5px_rgb(var(--primary-rgb)/0.12)]',
                state === 'upcoming' && 'bg-surface text-faint ring-1 ring-line-strong')}>
              {state === 'done' ? <Check className="size-4" strokeWidth={3} /> : n}
            </button>
            <span className={cn('mt-2 px-1 text-[12px] font-medium leading-tight', state === 'upcoming' ? 'text-faint' : 'text-ink')}>{s.label}</span>
            {s.hint && <span className="mt-0.5 px-1 text-[11px] text-muted">{s.hint}</span>}
          </li>
        );
      })}
    </ol>
  );
}

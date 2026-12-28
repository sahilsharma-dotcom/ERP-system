import { ArrowRight, Blend, Boxes, CornerRightDown, Layers, Package, Printer, Scissors, Spline, Waves } from 'lucide-react';
import type { ReactNode } from 'react';
import { formatKg, formatPct } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { OverviewStage } from '../plant.service';

export const STAGE_ICON: Record<string, ReactNode> = {
  MIXING: <Blend />, TAPE_EXTRUSION: <Spline />, CIRCULAR_LOOMS: <Waves />, LAMINATION: <Layers />, PRINTING: <Printer />,
  CUTTING_STITCHING: <Scissors />, BALING: <Package />,
};

/** S-60: Plant B process chain — Mixing → … → Baling, lamination drawn as an optional (bypassable) step. */
export function StageFlow({ stages, compact = false }: { stages: OverviewStage[]; compact?: boolean }) {
  return (
    <ol data-testid="stage-flow" aria-label="Process stages" className="scrollbar-thin -mx-1 flex items-stretch gap-0 overflow-x-auto px-1 pb-2">
      {stages.map((s, i) => (
        <li key={s.id} className="flex items-stretch" data-testid={`stage-${s.id}`}>
          <div className={cn(
            'relative flex w-[168px] shrink-0 flex-col rounded-2xl border bg-surface p-3.5 transition-all hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]',
            s.optional ? 'border-dashed border-brand-line bg-brand-soft/40' : 'border-line shadow-[var(--shadow-card)]',
            compact && 'w-[148px] p-3',
          )}>
            <div className="flex items-center justify-between gap-2">
              <span className="grid size-8 place-items-center rounded-xl bg-brand-soft text-brand [&_svg]:size-4">{STAGE_ICON[s.id] ?? <Boxes />}</span>
              <span className="num text-[11px] font-semibold text-faint">{String(s.order).padStart(2, '0')}</span>
            </div>
            <div className="mt-2.5 font-display text-[14px] font-bold leading-tight text-ink">{s.name}</div>
            {s.optional && <div className="mt-0.5 text-[11px] font-semibold uppercase tracking-wide text-brand">Optional</div>}
            <div className="mt-auto pt-3">
              <div className="num font-display text-[17px] font-bold text-ink">{formatKg(s.outputKg)}</div>
              <div className="mt-0.5 flex items-center justify-between text-[11.5px] text-muted">
                <span><span className="num font-semibold text-ink-2">{s.machines}</span> machine{s.machines === 1 ? '' : 's'}</span>
                {s.avgYield !== null && <span className="num">{formatPct(s.avgYield)}</span>}
              </div>
              {!compact && (
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-ink/[0.06]" title={`${s.running} of ${s.machines} running`}>
                  <div className="h-full rounded-full bg-ok" style={{ width: `${s.machines ? (s.running / s.machines) * 100 : 0}%` }} />
                </div>
              )}
            </div>
          </div>
          {i < stages.length - 1 && (
            <div className="flex w-7 shrink-0 flex-col items-center justify-center text-faint" aria-hidden>
              {stages[i + 1]?.optional ? <CornerRightDown className="size-4 text-brand/60" /> : <ArrowRight className="size-4" />}
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}

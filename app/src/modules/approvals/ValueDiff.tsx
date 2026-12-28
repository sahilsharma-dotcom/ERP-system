import { ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { diffValues, formatValue, humanKey } from './logic';

/** Before → after table for modified approvals. Changed rows are highlighted; unchanged rows are hidden when `onlyChanged`. */
export function ValueDiff({ original, final, onlyChanged = true, compact, className }: {
  original: unknown; final: unknown; onlyChanged?: boolean; compact?: boolean; className?: string;
}) {
  const rows = diffValues(original, final).filter((r) => !onlyChanged || r.changed);
  if (rows.length === 0) return null;
  if (compact) {
    return (
      <div data-testid="value-diff" className={cn('flex flex-col gap-1', className)}>
        {rows.map((r) => (
          <div key={r.key} className="flex flex-wrap items-center gap-1.5 text-[12.5px]">
            {r.key !== 'value' && <span className="text-muted">{humanKey(r.key)}:</span>}
            <span className="num rounded-md bg-bad-soft px-1.5 py-px text-bad line-through decoration-bad/50">{formatValue(r.before)}</span>
            <ArrowRight className="size-3 text-faint" />
            <span className="num rounded-md bg-ok-soft px-1.5 py-px font-semibold text-ok">{formatValue(r.after)}</span>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div data-testid="value-diff" className={cn('overflow-hidden rounded-xl border border-line', className)}>
      <div className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-x-3 border-b border-line bg-canvas/70 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
        <span>Field</span><span className="text-right">Original</span><span /><span className="text-right">Final</span>
      </div>
      {rows.map((r) => (
        <div key={r.key} data-changed={r.changed}
          className={cn('grid grid-cols-[1fr_auto_auto_auto] items-center gap-x-3 border-b border-line/70 px-4 py-2.5 text-[13.5px] last:border-0', r.changed && 'bg-warn-soft/40')}>
          <span className="font-medium text-ink-2">{r.key === 'value' ? 'Value' : humanKey(r.key)}</span>
          <span className={cn('num text-right', r.changed ? 'text-bad line-through decoration-bad/40' : 'text-ink-2')}>{formatValue(r.before)}</span>
          <ArrowRight className={cn('size-3.5', r.changed ? 'text-warn' : 'text-faint')} />
          <span className={cn('num text-right', r.changed ? 'rounded-md bg-ok-soft px-1.5 font-semibold text-ok' : 'text-ink-2')}>{formatValue(r.after)}</span>
        </div>
      ))}
    </div>
  );
}

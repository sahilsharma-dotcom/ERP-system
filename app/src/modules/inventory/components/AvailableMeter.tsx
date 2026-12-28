import { Lock, PackageSearch } from 'lucide-react';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

export interface AvailableInfo {
  available: number;
  onHand: number;
  held: number;
  uom: string;
  lotBlocked?: boolean;
}

/** "Available qty" panel for transfer / issue forms, with a requested-vs-available bar. */
export function AvailableMeter({ data, ready, requested, label = 'Available in the from zone' }: { data?: AvailableInfo; ready: boolean; requested: number; label?: string }) {
  if (!ready || !data) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-dashed border-line-strong bg-canvas/60 px-4 py-3 text-[13px] text-muted">
        <PackageSearch className="size-4 text-faint" /> Pick the item{label.includes('zone') ? ', grade and from zone' : ''} to see what is available
      </div>
    );
  }
  const over = requested > data.available + 1e-9;
  const pct = data.available > 0 ? Math.min(100, (requested / data.available) * 100) : requested > 0 ? 100 : 0;
  return (
    <div data-testid="available-qty" className={cn('rounded-xl border px-4 py-3', over ? 'border-bad/30 bg-bad-soft/50' : 'border-brand-line/60 bg-brand-soft/50')}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[12.5px] font-medium text-muted">{label}</span>
        <span className={cn('num font-display text-[20px] font-bold', over ? 'text-bad' : 'text-ink')}>
          Available {formatNumber(data.available, Number.isInteger(data.available) ? 0 : 2)} {data.uom}
        </span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink/[0.06]">
        <div className={cn('h-full rounded-full transition-all duration-500', over ? 'bg-bad' : 'bg-brand')} style={{ width: `${pct}%` }} />
      </div>
      {(data.held > 0 || data.lotBlocked) && (
        <p className="mt-2 inline-flex items-center gap-1.5 text-[12px] font-medium text-warn">
          <Lock className="size-3.5" /> {data.lotBlocked ? 'This lot is on hold and cannot move' : `${formatNumber(data.held)} ${data.uom} held (excluded)`}
        </p>
      )}
    </div>
  );
}

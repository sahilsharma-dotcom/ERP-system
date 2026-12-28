import type { ReactNode } from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatNumber } from '@/lib/format';

export type Band = 'GREEN' | 'AMBER' | 'RED';

/** Green at/beyond target, amber within `amberPts`, else red. Direction-aware. */
export function bandFor(value: number, target: number, higherIsBetter = true, amberPts = 3): Band {
  const gap = higherIsBetter ? value - target : target - value;
  if (gap >= 0) return 'GREEN';
  if (gap >= -amberPts) return 'AMBER';
  return 'RED';
}

const stateCls: Record<Band, { ring: string; text: string; chip: string; bar: string }> = {
  GREEN: { ring: 'ring-ok/15', text: 'text-ok', chip: 'bg-ok-soft text-ok', bar: 'bg-ok' },
  AMBER: { ring: 'ring-warn/20', text: 'text-warn', chip: 'bg-warn-soft text-warn', bar: 'bg-warn' },
  RED: { ring: 'ring-bad/20', text: 'text-bad', chip: 'bg-bad-soft text-bad', bar: 'bg-bad' },
};

export interface KpiTileProps {
  label: string;
  value: number | null | undefined;
  unit?: string;
  decimals?: number;
  target?: number | null;
  /** Explicit band; otherwise derived from target. */
  band?: Band;
  higherIsBetter?: boolean;
  /** Change vs previous period. */
  delta?: number | null;
  deltaUnit?: string;
  deltaLabel?: string;
  icon?: ReactNode;
  hint?: ReactNode;
  footer?: ReactNode;
  className?: string;
  onClick?: () => void;
}

export function KpiTile({ label, value, unit = '', decimals = 1, target, band, higherIsBetter = true, delta, deltaUnit = '', deltaLabel = 'vs prev.', icon, hint, footer, className, onClick }: KpiTileProps) {
  const has = value !== null && value !== undefined && Number.isFinite(value);
  const state: Band | undefined = band ?? (has && target !== null && target !== undefined ? bandFor(value!, target, higherIsBetter) : undefined);
  const s = state ? stateCls[state] : undefined;
  const sep = unit === '%' || unit === '' ? '' : ' ';
  const dGood = delta === null || delta === undefined || delta === 0 ? undefined : higherIsBetter ? delta > 0 : delta < 0;
  const Arrow = !delta ? Minus : delta > 0 ? ArrowUpRight : ArrowDownRight;
  const progress = has && target ? Math.max(0, Math.min(100, (value! / target) * 100)) : undefined;

  return (
    <div data-testid="kpi-tile" data-state={state?.toLowerCase()} onClick={onClick}
      className={cn('card group relative overflow-hidden p-4 ring-1 ring-transparent transition-all', s?.ring, onClick && 'cursor-pointer card-hover', className)}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-[12.5px] font-medium text-muted">{label}</p>
        {icon && <div className={cn('grid size-8 place-items-center rounded-lg [&_svg]:size-4', s ? s.chip : 'bg-brand-soft text-brand')}>{icon}</div>}
      </div>
      <div className="mt-2 flex items-baseline gap-1">
        <span className={cn('num font-display text-[28px] font-bold leading-none tracking-tight', s ? s.text : 'text-ink')}>
          {has ? `${formatNumber(value!, decimals)}${sep}${unit}` : '—'}
        </span>
      </div>
      <div className="mt-2.5 flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1 text-[12px]">
        {target !== null && target !== undefined && <span className="text-muted">Target {formatNumber(target, Number.isInteger(target) ? 0 : 1)}{sep}{unit}</span>}
        {delta !== null && delta !== undefined && (
          <span data-testid="kpi-delta" data-tone={dGood === undefined ? 'neutral' : dGood ? 'ok' : 'bad'}
            className={cn('num inline-flex items-center gap-0.5 rounded-md px-1.5 py-px font-semibold', dGood === undefined ? 'bg-ink/[0.05] text-muted' : dGood ? 'bg-ok-soft text-ok' : 'bg-bad-soft text-bad')}>
            <Arrow className="size-3" />
            {`${delta < 0 ? '−' : delta > 0 ? '+' : ''}${formatNumber(Math.abs(delta), 1)}${deltaUnit ? ` ${deltaUnit}` : ''}`}
            <span className="font-normal text-muted"> {deltaLabel}</span>
          </span>
        )}
        {hint}
      </div>
      {progress !== undefined && (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-ink/[0.06]">
          <div className={cn('h-full rounded-full transition-all duration-700', s?.bar ?? 'bg-brand')} style={{ width: `${progress}%` }} />
        </div>
      )}
      {footer}
    </div>
  );
}

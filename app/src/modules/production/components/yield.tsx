import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { formatPct } from '@/lib/format';
import type { MachineStatus } from '@/types';
import type { YieldBand } from '../logic';

export const BAND_TEXT: Record<YieldBand, string> = { GREEN: 'text-ok', AMBER: 'text-warn', RED: 'text-bad' };
export const BAND_CHIP: Record<YieldBand, string> = {
  GREEN: 'bg-ok-soft text-ok ring-ok/20',
  AMBER: 'bg-warn-soft text-warn ring-warn/25',
  RED: 'bg-bad-soft text-bad ring-bad/20',
};
const BAND_STROKE: Record<YieldBand, string> = { GREEN: 'stroke-ok', AMBER: 'stroke-warn', RED: 'stroke-bad' };
export const BAND_LABEL: Record<YieldBand, string> = { GREEN: 'On target', AMBER: 'Near target', RED: 'Below target' };

/** Yield % pill coloured by band. */
export function YieldPill({ value, band, className, ...rest }: { value: number; band: YieldBand; className?: string } & Record<`data-${string}`, string | undefined>) {
  return (
    <span data-band={band} {...rest}
      className={cn('num inline-flex h-6 min-w-[58px] items-center justify-end rounded-md px-2 text-[12.5px] font-semibold ring-1 ring-inset', BAND_CHIP[band], className)}>
      {formatPct(value)}
    </span>
  );
}

const fmtTarget = (t: number) => `${Number.isInteger(t) ? t : t.toFixed(1)}%`;
export const targetText = fmtTarget;

/**
 * Semicircular gauge: live yield vs the machine target (S-21 AC5).
 * Scale runs from `min` to 100 so the useful 70–100 band gets most of the arc.
 */
export function YieldGauge({ value, target, band, size = 220, footer }: { value: number | null; target: number; band?: YieldBand; size?: number; footer?: ReactNode }) {
  const min = Math.max(0, Math.min(60, Math.floor((target - 25) / 10) * 10));
  const clamp = (v: number) => Math.max(min, Math.min(100, v));
  const frac = (v: number) => (clamp(v) - min) / (100 - min);
  const r = 80;
  const cx = 100;
  const cy = 96;
  const polar = (f: number, rr = r) => {
    const a = Math.PI * (1 - f);
    return [cx + rr * Math.cos(a), cy - rr * Math.sin(a)] as const;
  };
  const arc = (f0: number, f1: number) => {
    const [x0, y0] = polar(f0);
    const [x1, y1] = polar(f1);
    return `M ${x0} ${y0} A ${r} ${r} 0 ${f1 - f0 > 0.5 ? 1 : 0} 1 ${x1} ${y1}`;
  };
  const tf = frac(target);
  const [tx0, ty0] = polar(tf, r - 15);
  const [tx1, ty1] = polar(tf, r + 13);
  const has = value !== null && Number.isFinite(value);
  const vf = has ? frac(value!) : 0;
  const color = has && band ? BAND_STROKE[band] : 'stroke-line-strong';
  const len = Math.PI * r;
  return (
    <div className="flex flex-col items-center" style={{ width: size }}>
      <svg viewBox="0 0 200 112" width={size} height={(size * 112) / 200} aria-hidden="true">
        <path d={arc(0, 1)} fill="none" className="stroke-line" strokeWidth="14" strokeLinecap="round" />
        {/* amber zone: target-3 → target */}
        <path d={arc(frac(target - 3), tf)} fill="none" className="stroke-warn-soft" strokeWidth="14" />
        <path d={arc(tf, 1)} fill="none" className="stroke-ok-soft" strokeWidth="14" strokeLinecap="round" />
        {has && (
          <path d={arc(0, 1)} fill="none" className={color} strokeWidth="14" strokeLinecap="round"
            strokeDasharray={`${len}`} strokeDashoffset={`${len * (1 - Math.max(0.005, vf))}`}
            style={{ transition: 'stroke-dashoffset 600ms cubic-bezier(.2,.8,.2,1), stroke 300ms' }} />
        )}
        <line x1={tx0} y1={ty0} x2={tx1} y2={ty1} className="stroke-ink" strokeWidth="2.5" strokeLinecap="round" />
        <text x={cx} y={cy + 13} textAnchor="middle" fontSize="9" className="fill-muted">{min}%</text>
      </svg>
      <div className="-mt-[52px] flex flex-col items-center">
        <span data-testid="live-yield" data-band={has ? band : undefined}
          className={cn('num font-display text-[40px] font-extrabold leading-none tracking-tight', has && band ? BAND_TEXT[band] : 'text-faint')}>
          {has ? formatPct(value) : '—'}
        </span>
        <span className="mt-1.5 text-[12.5px] text-muted">
          Target <b data-testid="live-target" className="num font-semibold text-ink-2">{fmtTarget(target)}</b>
        </span>
      </div>
      {footer}
    </div>
  );
}

const STATUS_DOT: Record<MachineStatus, string> = { RUNNING: 'bg-ok', IDLE: 'bg-warn', BREAKDOWN: 'bg-bad' };

export function StatusDot({ status, pulse }: { status: MachineStatus; pulse?: boolean }) {
  return (
    <span className="relative inline-flex size-2.5">
      {pulse && status === 'RUNNING' && <span className="absolute inset-0 animate-ping rounded-full bg-ok/50" />}
      <span className={cn('relative inline-flex size-2.5 rounded-full', STATUS_DOT[status])} />
    </span>
  );
}

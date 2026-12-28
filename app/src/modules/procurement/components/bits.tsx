import type { ReactNode } from 'react';
import { Clock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatDuration, minutesBetween } from '@/lib/time';
import { Badge } from '@/components/ui/misc';
import { Tooltip } from '@/components/ui/misc';
import { statusLabel } from '@/components/StatusChip';
import { useNow } from './useNow';

/** Live "1 h 5 min" since an instant. */
export function Elapsed({ since, className }: { since: string; className?: string }) {
  const now = useNow();
  return <span data-testid="elapsed" className={cn('num', className)}>{formatDuration(minutesBetween(since, now))}</span>;
}

export const stuckText = (status: string, minutes: number) => `In ${statusLabel(status)} for ${formatDuration(minutes)}`;

/** Amber clock for receipts stuck > 4 h in one status (S-18 AC4). */
export function StuckIcon({ status, minutes }: { status: string; minutes: number }) {
  const text = stuckText(status, minutes);
  return (
    <Tooltip content={text}>
      <span role="img" aria-label={text} title={text} className="inline-grid size-6 place-items-center rounded-full bg-warn-soft text-warn ring-1 ring-warn/25">
        <Clock className="size-3.5" />
      </span>
    </Tooltip>
  );
}

export function GstBadge({ registered }: { registered: boolean }) {
  return registered ? <Badge tone="ok">Registered</Badge> : <Badge tone="neutral">Unregistered</Badge>;
}

/** Small label/value pair for detail cards. */
export function Stat({ label, value, hint, className, strong }: { label: ReactNode; value: ReactNode; hint?: ReactNode; className?: string; strong?: boolean }) {
  return (
    <div className={cn('min-w-0', className)}>
      <div className="text-[12px] font-medium text-muted">{label}</div>
      <div className={cn('num mt-0.5 truncate text-ink', strong ? 'font-display text-[20px] font-bold' : 'text-[14.5px] font-semibold')}>{value}</div>
      {hint && <div className="mt-0.5 text-[12px] text-muted">{hint}</div>}
    </div>
  );
}

/** Big tinted metric used on the weighbridge and receipt panels. */
export function Metric({ label, value, tone = 'neutral', sub }: { label: string; value: ReactNode; tone?: 'neutral' | 'brand' | 'ok' | 'warn' | 'bad'; sub?: ReactNode }) {
  const tones = {
    neutral: 'bg-canvas text-ink ring-line',
    brand: 'bg-brand-soft text-brand-strong ring-brand/15',
    ok: 'bg-ok-soft text-ok ring-ok/20',
    warn: 'bg-warn-soft text-warn ring-warn/20',
    bad: 'bg-bad-soft text-bad ring-bad/20',
  };
  return (
    <div className={cn('rounded-2xl px-4 py-3 ring-1 ring-inset', tones[tone])}>
      <div className="text-[11.5px] font-semibold uppercase tracking-[0.06em] opacity-80">{label}</div>
      <div className="num mt-1 font-display text-[22px] font-bold leading-none">{value}</div>
      {sub && <div className="mt-1 text-[12px] opacity-80">{sub}</div>}
    </div>
  );
}

/** Parse a numeric text field; '' → undefined. */
export const num = (s: string): number | undefined => (s.trim() === '' || Number.isNaN(Number(s)) ? undefined : Number(s));

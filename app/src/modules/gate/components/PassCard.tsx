import { Link } from 'react-router-dom';
import { CalendarClock, ChevronRight, Clock, Lock, LogOut, User } from 'lucide-react';
import { StatusChip } from '@/components/StatusChip';
import { formatDate, formatTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { ExpectedEntry, GateCard } from '../service';
import { DocLink, Elapsed, TypeBadge, typeBar } from './bits';

const LONG_MINUTES = 240;

/** S-80 AC3: one vehicle on the gate dashboard. */
export function PassCard({ c, mode, index = 0 }: { c: GateCard; mode: 'inside' | 'exited'; index?: number }) {
  const long = mode === 'inside' && c.minutes > LONG_MINUTES;
  const target = c.type === 'RETURNABLE' && mode === 'exited' ? `/gate/returnable/${c.id}` : `/gate/out/${c.id}`;
  return (
    <li data-testid="gate-card" className="card card-hover animate-enter overflow-hidden" style={{ animationDelay: `${Math.min(index, 8) * 35}ms` }}>
      <div className="flex items-stretch">
        <div className={cn('w-1.5 shrink-0', c.overdue ? 'bg-bad' : typeBar(c.type))} />
        <div className="flex min-w-0 flex-1 flex-col gap-3 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="num font-mono text-[19px] font-bold tracking-wide text-ink">{c.vehicleNo ?? 'No vehicle'}</span>
                <TypeBadge type={c.type} />
              </div>
              <div className="mt-0.5 truncate text-[13px] text-muted">{c.partyName}{c.materialType ? ` · ${c.materialType}` : ''}</div>
            </div>
            <StatusChip status={c.overdue ? 'OVERDUE' : c.stage && mode === 'inside' ? c.stage : c.status} />
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12.5px] text-ink-2">
            <span className="num text-muted">{c.passNo}</span>
            {c.docs.map((d) => <DocLink key={d.kind + d.id} doc={d} />)}
            {c.driverName && <span className="inline-flex items-center gap-1 text-muted"><User className="size-3.5" />{c.driverName}</span>}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line/70 pt-3">
            {mode === 'inside' ? (
              <span className={cn('inline-flex items-center gap-1.5 text-[13px] font-semibold', long ? 'text-warn' : 'text-ink')}>
                <Clock className="size-4" /><Elapsed since={c.inAt ?? new Date(Date.now() - c.minutes * 60000).toISOString()} />
                <span className="font-normal text-muted">{c.inAt ? `inside · IN ${formatTime(c.inAt)}` : 'since raised'}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-3 text-[13px] text-ink-2">
                {c.inAt && <span>IN <span className="num font-semibold text-ink">{formatTime(c.inAt)}</span></span>}
                {c.outAt && <span>OUT <span className="num font-semibold text-ink">{formatTime(c.outAt)}</span></span>}
                {c.expectedReturn && c.type === 'RETURNABLE' && (
                  <span className={cn('inline-flex items-center gap-1', c.overdue && 'font-semibold text-bad')}><CalendarClock className="size-3.5" />Back by {formatDate(c.expectedReturn)}</span>
                )}
              </span>
            )}
            {mode === 'inside' ? (
              <Link to={target} aria-label={`Mark OUT ${c.vehicleNo ?? c.passNo}`}
                className={cn('inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-[14px] font-semibold transition-all active:scale-[0.98]',
                  c.canExit ? 'brand-gradient text-white shadow-[var(--shadow-brand)]' : 'border border-line-strong bg-canvas text-ink-2')}>
                {c.canExit ? <LogOut className="size-4" /> : <Lock className="size-4" />}
                {c.canExit ? 'Mark OUT' : c.reason ?? 'Check'}
              </Link>
            ) : (
              <Link to={target} className="inline-flex min-h-11 items-center gap-1 rounded-xl px-2 text-[13px] font-semibold text-brand">
                {c.type === 'RETURNABLE' ? 'Returns' : 'Details'} <ChevronRight className="size-4" />
              </Link>
            )}
          </div>
        </div>
      </div>
    </li>
  );
}

export function ExpectedCard({ e, index = 0 }: { e: ExpectedEntry; index?: number }) {
  return (
    <li data-testid="expected-card" className="card animate-enter overflow-hidden" style={{ animationDelay: `${Math.min(index, 8) * 35}ms` }}>
      <div className="flex items-stretch">
        <div className={cn('w-1.5 shrink-0 opacity-50', typeBar(e.type))} />
        <div className="flex min-w-0 flex-1 items-center justify-between gap-3 p-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="num font-display text-[16px] font-bold text-ink">{e.docNo}</span>
              <TypeBadge type={e.type} />
            </div>
            <div className="mt-0.5 truncate text-[13px] text-ink-2">{e.partyName}</div>
            <div className="truncate text-[12.5px] text-muted">{e.kind === 'PO' ? 'Purchase order delivery' : 'Dispatch planned'} · {e.detail}</div>
          </div>
          <StatusChip status="UPCOMING" label="Expected today" />
        </div>
      </div>
    </li>
  );
}

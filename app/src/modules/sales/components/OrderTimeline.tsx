import { Link } from 'react-router-dom';
import { Check, ClipboardCheck, Factory, FileCheck2, PackageCheck, ShieldCheck, Truck, Waypoints } from 'lucide-react';
import { Card, CardHeader } from '@/components/ui/card';
import { StatusChip } from '@/components/StatusChip';
import { formatDate, formatNumber, formatTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { SOProgress } from '../soStatus.service';

const ICONS = { PENDING_APPROVAL: ShieldCheck, CONFIRMED: ClipboardCheck, IN_PRODUCTION: Factory, READY: PackageCheck, PARTLY_DISPATCHED: Waypoints, DISPATCHED: Truck, INVOICED: FileCheck2 } as const;

/** S-73 AC2: horizontal order timeline with the current step highlighted. */
export function OrderTimeline({ progress }: { progress: SOProgress }) {
  const steps = progress.steps;
  const doneCount = steps.filter((s) => s.state === 'done' || s.state === 'skipped').length;
  const pct = Math.min(100, (doneCount / (steps.length - 1)) * 100);
  return (
    <Card className="overflow-hidden">
      <div className="relative px-6 pb-6 pt-5">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="eyebrow text-brand">Order journey</div>
            <div className="mt-0.5 font-display text-[17px] font-bold text-ink">Where is this order?</div>
          </div>
          <div className="flex items-center gap-3 text-[12.5px] text-muted">
            <span><span className="num font-display text-[20px] font-bold text-ink">{formatNumber(progress.dispatchedPct, progress.dispatchedPct % 1 ? 1 : 0)}%</span> dispatched</span>
            <StatusChip status={progress.status} />
          </div>
        </div>
        <ol data-testid="so-timeline" aria-label="Order status timeline" className="relative grid" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
          <span aria-hidden className="absolute left-[7%] right-[7%] top-5 h-1 rounded-full bg-line" />
          <span aria-hidden className="brand-gradient absolute left-[7%] top-5 h-1 rounded-full transition-all duration-700" style={{ width: `${pct * 0.86}%` }} />
          {steps.map((s) => {
            const Icon = ICONS[s.status as keyof typeof ICONS] ?? Check;
            return (
              <li key={s.status} data-state={s.state} aria-current={s.state === 'current' ? 'step' : undefined} className="relative flex flex-col items-center px-1 text-center">
                <span className={cn('relative z-10 grid size-10 place-items-center rounded-full transition-all [&_svg]:size-[18px]',
                  s.state === 'done' && 'brand-gradient text-white shadow-[var(--shadow-brand)]',
                  s.state === 'skipped' && 'bg-brand-soft text-brand ring-1 ring-brand/30',
                  s.state === 'current' && 'bg-surface text-brand ring-2 ring-brand shadow-[0_0_0_6px_rgb(var(--primary-rgb)/0.14)]',
                  s.state === 'upcoming' && 'bg-surface text-faint ring-1 ring-line-strong')}>
                  {s.state === 'done' ? <Check strokeWidth={3} /> : <Icon />}
                  {s.state === 'current' && <span className="absolute inset-0 animate-ping rounded-full ring-2 ring-brand/30" />}
                </span>
                <span className={cn('mt-2.5 text-[12.5px] font-semibold leading-tight', s.state === 'upcoming' ? 'text-faint' : 'text-ink', s.state === 'current' && 'text-brand')}>{s.label}</span>
                <span className="mt-0.5 min-h-4 text-[11px] text-muted">{s.at ? `${formatDate(s.at)} · ${formatTime(s.at)}` : s.hint ?? ''}</span>
              </li>
            );
          })}
        </ol>
      </div>
    </Card>
  );
}

/** S-73 AC2: per-line ordered / produced / dispatched / pending, with progress bars. */
export function LineProgressTable({ progress }: { progress: SOProgress }) {
  return (
    <Card>
      <CardHeader title="Line progress" icon={<Waypoints />} subtitle="Ordered vs produced (or ready from stock), dispatched and pending" />
      <div className="overflow-x-auto px-2 pb-3">
        <table data-testid="line-progress" className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-line text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
              <th className="px-3 py-2 text-left">Line</th>
              <th className="px-3 py-2 text-right">Ordered</th>
              <th className="px-3 py-2 text-right">Produced</th>
              <th className="px-3 py-2 text-right">Dispatched</th>
              <th className="px-3 py-2 text-right">Invoiced</th>
              <th className="px-3 py-2 text-right">Pending</th>
              <th className="w-44 px-3 py-2 text-left">Progress</th>
            </tr>
          </thead>
          <tbody>
            {progress.lines.map((l) => (
              <tr key={l.lineId} data-testid="line-progress-row" className="border-b border-line/70 last:border-0">
                <td className="px-3 py-3 font-medium text-ink">{l.label}</td>
                <td className="num px-3 py-3 text-right">{formatNumber(l.ordered)} <span className="text-muted">{l.uom}</span></td>
                <td className="num px-3 py-3 text-right">{formatNumber(l.produced)}{l.producedFromStock && <span className="ml-1 rounded bg-ok-soft px-1 text-[10.5px] font-semibold text-ok">stock</span>}</td>
                <td className="num px-3 py-3 text-right">{formatNumber(l.dispatched)}</td>
                <td className="num px-3 py-3 text-right">{formatNumber(l.invoiced)}</td>
                <td className={cn('num px-3 py-3 text-right font-semibold', l.pending > 0 ? 'text-warn' : 'text-ok')}>{formatNumber(l.pending)}</td>
                <td className="px-3 py-3">
                  <div className="flex items-center gap-2">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-ink/[0.06]">
                      <div className="brand-gradient h-full rounded-full transition-all duration-700" style={{ width: `${l.pct}%` }} />
                    </div>
                    <span className="num w-10 text-right text-[11.5px] text-muted">{formatNumber(l.pct, 0)}%</span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {progress.dispatches.length > 0 && (
        <div className="border-t border-line px-5 py-4">
          <div className="eyebrow mb-2">Dispatches</div>
          <div className="flex flex-wrap gap-2">
            {progress.dispatches.map((d) => (
              <Link key={d.id} to={`/sales/dispatches/${d.id}`} className="card-hover inline-flex items-center gap-2 rounded-xl border border-line bg-canvas/60 px-3 py-2 text-[12.5px]">
                <Truck className="size-4 text-brand" />
                <span className="num font-semibold text-ink">{d.dnNo}</span>
                <span className="num text-muted">{formatNumber(d.qty)} · {d.vehicleNo}</span>
                {d.invoiceNo ? <span className="num rounded bg-ok-soft px-1.5 text-[11px] font-semibold text-ok">{d.invoiceNo}</span> : <span className="rounded bg-warn-soft px-1.5 text-[11px] font-semibold text-warn">Not invoiced</span>}
              </Link>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}

// Ticket 14: loaded net (linked weigh slip) vs invoiced weight on the Dispatch page, with the Gate pass's weight hold.
import { Scale } from 'lucide-react';
import { useApi } from '@/api';
import { StatusChip } from '@/components/StatusChip';
import { formatKg, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { salesApi } from '../api';

const HOLD_LABEL = { PENDING: 'On weight hold', APPROVED: 'Hold released', REJECTED: 'Sent back for reloading' } as const;

export function DispatchWeightCard({ dispatchId }: { dispatchId: string }) {
  const { data: w } = useApi(() => salesApi.dispatchWeight(dispatchId), [dispatchId]);
  if (!w) return null;
  const sign = (n: number) => (n > 0 ? '+' : '');
  const beyond = w.withinTolerance === false;
  return (
    <section className="card p-5" aria-label="Loaded vs invoiced weight" data-testid="dispatch-weight-card">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="eyebrow flex items-center gap-1.5"><Scale className="size-3.5" /> Loaded vs invoiced weight</div>
        {w.hold && <StatusChip status={w.hold.status} label={HOLD_LABEL[w.hold.status]} />}
      </div>
      <dl className="grid grid-cols-3 gap-3">
        <div className="rounded-xl bg-canvas px-3 py-2.5">
          <dt className="text-[12px] text-muted">Loaded net</dt>
          <dd className="num font-display text-[17px] font-bold text-ink">{formatKg(w.loadedNet)}</dd>
        </div>
        <div className="rounded-xl bg-canvas px-3 py-2.5">
          <dt className="text-[12px] text-muted">{w.invoiced ? 'Invoiced' : 'Dispatched (not invoiced yet)'}</dt>
          <dd className="num font-display text-[17px] font-bold text-ink">{formatKg(w.invoicedKg)}</dd>
        </div>
        <div className={cn('rounded-xl px-3 py-2.5', beyond ? 'bg-warn-soft' : 'bg-canvas')}>
          <dt className="text-[12px] text-muted">Difference</dt>
          <dd className={cn('num font-display text-[17px] font-bold', beyond ? 'text-warn' : 'text-ink')}>
            {w.diffKg !== undefined && w.diffPct !== undefined ? `${sign(w.diffKg)}${formatKg(w.diffKg)} (${sign(w.diffPct)}${formatNumber(w.diffPct, 2)}%)` : '—'}
          </dd>
        </div>
      </dl>
      <p className="mt-3 text-[12.5px] text-muted">
        {w.loadedNet === undefined
          ? w.awaitingReweigh ? 'Sent back for reloading: weigh the truck again and link the new slip.' : 'Link a complete weigh slip to compare the loaded weight.'
          : `Tolerance ±${formatNumber(w.tolerancePct, 2)}%.`}
        {w.hold?.reason && <> Reason: <span className="text-ink-2">{w.hold.reason}</span></>}
      </p>
    </section>
  );
}

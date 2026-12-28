import { CalendarClock, PackageOpen, Wrench } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatDate } from '@/lib/format';
import type { GatePass } from '@/types';

/** Detail panel in the approvals inbox for a RETURNABLE gate pass (S-82 AC1). */
export function ReturnableApprovalDetail({ gp, partyName }: { gp: GatePass; partyName: string }) {
  const items = gp.items ?? [];
  return (
    <div data-testid="returnable-approval-detail" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-[13px]">
        <span className="inline-flex items-center gap-1.5 font-semibold text-violet"><PackageOpen className="size-4" /> Returnable pass</span>
        <span><span className="text-muted">To </span><span className="font-semibold text-ink">{partyName}</span></span>
        <span><span className="text-muted">Pass </span><span className="num font-semibold text-ink">{gp.passNo}</span></span>
        <span className="inline-flex items-center gap-1"><CalendarClock className="size-3.5 text-faint" />Back by <span className="font-semibold text-ink">{formatDate(gp.expectedReturn)}</span></span>
      </div>
      <div className="overflow-hidden rounded-xl border border-line">
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-line bg-canvas/70 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
              <th className="px-3 py-2 text-left">Item</th><th className="px-3 py-2 text-left">Mark</th><th className="px-3 py-2 text-right">Qty</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it, i) => (
              <tr key={i} className="border-b border-line/70 last:border-0">
                <td className="px-3 py-2.5 font-medium text-ink">{it.desc}</td>
                <td className="num px-3 py-2.5 text-ink-2">{it.mark ?? '—'}</td>
                <td className="num px-3 py-2.5 text-right font-semibold">{it.qty}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {gp.purpose && (
        <div className="flex items-start gap-2 rounded-xl bg-canvas px-4 py-3 text-[13px] text-ink-2">
          <Wrench className="mt-0.5 size-4 shrink-0 text-faint" /> {gp.purpose}
        </div>
      )}
      <Link to={`/gate/returnable/${gp.id}`} className="text-[13px] font-semibold text-brand hover:underline">Open returnable pass →</Link>
    </div>
  );
}

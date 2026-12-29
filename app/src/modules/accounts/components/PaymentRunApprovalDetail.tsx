import { Link } from 'react-router-dom';
import { CalendarClock } from 'lucide-react';
import { formatDate, formatINR, formatNumber } from '@/lib/format';
import type { ApprovalItem } from '@/types';
import type { PaymentRunApprovalPayload } from '../paymentRun.service';

/** Inbox detail for a payment run (story 69): what each party will be paid, against which bills. */
export function PaymentRunApprovalDetail({ item }: { item: ApprovalItem }) {
  const p = item.payload as PaymentRunApprovalPayload;
  return (
    <div data-testid="payment-run-detail" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-[13px]">
        <span className="inline-flex items-center gap-1.5 font-semibold text-ink"><CalendarClock className="size-4 text-faint" /> <span className="num">{p.no}</span></span>
        <span><span className="text-muted">Due by </span>{formatDate(p.dueBy)}</span>
        <span><span className="text-muted">Pay on </span>{formatDate(p.date)}</span>
        <span>{p.mode}</span>
      </div>
      <table className="w-full border-collapse text-[13px]">
        <thead>
          <tr className="border-b border-line text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted">
            <th scope="col" className="py-2 text-left">Party / bill</th>
            <th scope="col" className="py-2 text-left">Due</th>
            <th scope="col" className="py-2 text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {p.parties.map((g) => [
            <tr key={g.partyId} className="border-b border-line/70 bg-canvas/60">
              <td className="py-2 font-semibold text-ink" colSpan={2}>{g.partyName}</td>
              <td className="num py-2 text-right font-semibold">{formatNumber(g.amount, 2)}</td>
            </tr>,
            ...g.bills.map((b) => (
              <tr key={`${g.partyId}:${b.id}`} className="border-b border-line/70">
                <td className="py-1.5 pl-4"><Link to={b.type === 'DE' ? `/accounts/expense/${b.id}` : `/procurement/bills/${b.id}`} className="num text-brand hover:underline">{b.no}</Link></td>
                <td className="py-1.5">{formatDate(b.dueDate)}</td>
                <td className="num py-1.5 text-right">{formatNumber(b.amount, 2)}</td>
              </tr>
            )),
          ])}
        </tbody>
      </table>
      <dl className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-warn-soft px-3 py-2.5"><dt className="text-[12px] text-muted">Run total</dt><dd className="num font-display text-[17px] font-bold text-warn">{formatINR(p.total)}</dd></div>
        <div className="rounded-xl bg-canvas px-3 py-2.5"><dt className="text-[12px] text-muted">Approval above</dt><dd className="num font-display text-[17px] font-bold text-ink">{formatINR(p.threshold)}</dd></div>
      </dl>
      <p className="text-[12.5px] text-muted">Approve posts all {p.parties.length} Payment voucher{p.parties.length === 1 ? '' : 's'} together; Reject removes the drafts and posts none.</p>
    </div>
  );
}

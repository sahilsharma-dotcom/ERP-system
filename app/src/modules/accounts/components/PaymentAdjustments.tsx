import { Link } from 'react-router-dom';
import { Card } from '@/components/ui/card';
import { formatNumber } from '@/lib/format';
import { SOURCE_LINKS } from '../service';
import type { PaymentDetail } from '../types';

const LINKS: Record<string, (id: string) => string> = { ...SOURCE_LINKS, PB: (id) => `/procurement/bills/${id}`, SIV: (id) => `/procurement/bills/${id}` };

/** Payment voucher detail (ticket 08): party, mode / reference, what it was adjusted against, and the amount on account. */
export function PaymentAdjustments({ payment, partyName }: { payment: PaymentDetail; partyName?: string }) {
  return (
    <Card className="overflow-hidden" data-testid="pv-adjustments">
      <div className="flex flex-wrap gap-x-6 gap-y-1 border-b border-line px-4 py-3 text-[13.5px] text-ink-2">
        <span>Paid to <span className="font-medium text-ink">{partyName ?? payment.partyId}</span></span>
        <span>{payment.mode}{payment.reference ? ` · ${payment.reference}` : ''}</span>
      </div>
      <table className="w-full border-collapse text-[13.5px]">
        <thead>
          <tr className="border-b border-line bg-canvas/60 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted">
            <th scope="col" className="px-4 py-2.5 text-left">Adjusted against</th>
            <th scope="col" className="px-4 py-2.5 text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {payment.adjustments.map((a) => {
            const href = LINKS[a.type]?.(a.id);
            return (
              <tr key={`${a.type}:${a.id}`} className="border-b border-line/70">
                <td className="px-4 py-2.5">{href ? <Link to={href} className="num font-medium text-brand hover:underline">{a.no ?? a.id}</Link> : <span className="num">{a.no ?? a.id}</span>}</td>
                <td className="num px-4 py-2.5 text-right">{formatNumber(a.amount, 2)}</td>
              </tr>
            );
          })}
          <tr className="border-b border-line/70">
            <td className="px-4 py-2.5 text-ink-2">On account</td>
            <td className="num px-4 py-2.5 text-right">{formatNumber(payment.onAccount, 2)}</td>
          </tr>
        </tbody>
      </table>
    </Card>
  );
}

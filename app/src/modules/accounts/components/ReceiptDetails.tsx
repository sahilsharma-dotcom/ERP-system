import { Link } from 'react-router-dom';
import { Card } from '@/components/ui/card';
import { formatNumber } from '@/lib/format';
import type { ReceiptInfo } from '../types';

/** Receipt voucher view: mode, reference, the invoices it settles and what stays on account (ticket 07). */
export function ReceiptDetails({ receipt }: { receipt: ReceiptInfo }) {
  return (
    <Card className="overflow-hidden" data-testid="receipt-adjustments">
      <div className="flex flex-wrap gap-x-6 gap-y-1 border-b border-line px-4 py-3 text-[13.5px] text-ink-2">
        <span>Mode <span className="font-semibold text-ink">{receipt.mode}</span></span>
        {receipt.reference && <span>Ref <span className="num font-semibold text-ink">{receipt.reference}</span></span>}
      </div>
      <table className="w-full border-collapse text-[13.5px]">
        <thead>
          <tr className="border-b border-line bg-canvas/60 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted">
            <th scope="col" className="px-4 py-2.5 text-left">Adjusted against</th>
            <th scope="col" className="px-4 py-2.5 text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {receipt.adjustments.map((a) => (
            <tr key={a.invoiceId} className="border-b border-line/70">
              <td className="px-4 py-2.5"><Link to={`/sales/invoices/${a.invoiceId}`} className="num font-medium text-brand hover:underline">{a.invoiceNo}</Link></td>
              <td className="num px-4 py-2.5 text-right">{formatNumber(a.amount, 2)}</td>
            </tr>
          ))}
          {(receipt.released ?? []).map((a) => (
            <tr key={`released-${a.invoiceId}`} className="border-b border-line/70 text-muted">
              <td className="px-4 py-2.5">
                <Link to={`/sales/invoices/${a.invoiceId}`} className="num line-through hover:underline">{a.invoiceNo}</Link> · invoice cancelled, released to on account
              </td>
              <td className="num px-4 py-2.5 text-right line-through">{formatNumber(a.amount, 2)}</td>
            </tr>
          ))}
          <tr>
            <td className="px-4 py-2.5 text-ink-2">On account</td>
            <td className="num px-4 py-2.5 text-right">{formatNumber(receipt.onAccount, 2)}</td>
          </tr>
        </tbody>
      </table>
    </Card>
  );
}

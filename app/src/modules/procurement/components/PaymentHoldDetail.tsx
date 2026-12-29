import { Link } from 'react-router-dom';
import { PauseCircle } from 'lucide-react';
import { formatINR, formatNumber } from '@/lib/format';
import type { ApprovalItem } from '@/types';
import type { PaymentHoldPayload } from '../paymentHold';

/** Inbox detail for a payment hold (story 67): PO rate, GRN quantity and the billed amount side by side. */
export function PaymentHoldDetail({ item }: { item: ApprovalItem }) {
  const p = item.payload as PaymentHoldPayload;
  const sign = p.diff > 0 ? '+' : '';
  return (
    <div data-testid="payment-hold-detail" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-[13px]">
        <span className="inline-flex items-center gap-1.5 font-semibold text-warn"><PauseCircle className="size-4" /> {p.diff > 0 ? 'Billed more than received' : 'Billed less than received'}</span>
        <span><span className="text-muted">Bill </span><Link to={`/procurement/bills/${p.billId}`} className="num font-semibold text-brand hover:underline">{p.billNo}</Link></span>
        {p.supplierInvoiceNo && <span><span className="text-muted">Dealer inv. </span><span className="num font-semibold text-ink">{p.supplierInvoiceNo}</span></span>}
        <span><span className="text-muted">GRN </span><span className="num font-semibold text-ink">{p.grnNo}</span></span>
        {p.poNo && <span><span className="text-muted">PO </span><span className="num font-semibold text-ink">{p.poNo}</span></span>}
        <span className="font-medium text-ink">{p.dealerName}</span>
      </div>
      <table className="w-full border-collapse text-[13px]">
        <thead>
          <tr className="border-b border-line text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted">
            <th scope="col" className="py-2 text-left">Grade</th>
            <th scope="col" className="py-2 text-right">PO rate</th>
            <th scope="col" className="py-2 text-right">GRN qty (kg)</th>
            <th scope="col" className="py-2 text-right">GRN value</th>
          </tr>
        </thead>
        <tbody>
          {p.lines.map((l) => (
            <tr key={`${l.itemId}:${l.gradeId ?? ''}`} className="border-b border-line/70">
              <td className="py-2">{l.name}</td>
              <td className="num py-2 text-right">{l.poRate === undefined ? '—' : formatNumber(l.poRate, 2)}</td>
              <td className="num py-2 text-right">{formatNumber(l.grnQty)}</td>
              <td className="num py-2 text-right">{formatNumber(l.grnValue, 2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="grid grid-cols-3 gap-3">
        <div className="rounded-xl bg-canvas px-3 py-2.5"><dt className="text-[12px] text-muted">GRN value</dt><dd className="num font-display text-[17px] font-bold text-ink">{formatINR(p.grnAmount)}</dd></div>
        <div className="rounded-xl bg-canvas px-3 py-2.5"><dt className="text-[12px] text-muted">Billed (taxable)</dt><dd className="num font-display text-[17px] font-bold text-ink">{formatINR(p.billedTaxable)}</dd></div>
        <div className="rounded-xl bg-warn-soft px-3 py-2.5"><dt className="text-[12px] text-muted">Difference</dt><dd className="num font-display text-[17px] font-bold text-warn">{sign}{formatINR(p.diff)} ({sign}{formatNumber(p.diffPct, 2)}%)</dd></div>
      </dl>
      <p className="text-[12.5px] text-muted">Tolerance ±{formatNumber(p.tolerancePct, 2)}%. Approve accepts the difference and releases the bill for payment; Reject keeps it unpayable.</p>
    </div>
  );
}

import { PaymentHoldBadge } from '../components/PaymentHoldBadge';
import type { ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { api, useApi } from '@/api';
import { PrintDocument, PrintTable } from '@/components/print/PrintDocument';
import { ErrorState } from '@/components/EmptyState';
import { Badge, Skeleton } from '@/components/ui/misc';
import { formatDate, formatINR, formatNumber } from '@/lib/format';
import { amountInWords, round2 } from '@/lib/gst';
import { stateName } from '@/lib/gstin';
import type { Party } from '@/types';
import { WeighSlipNote } from '@/modules/weighbridge/components/WeighSlipCard';

const Loading = () => <Skeleton className="mx-auto h-[600px] max-w-[210mm] rounded-2xl" />;

function PartyBlock({ title, p, extra }: { title: string; p?: Party; extra?: ReactNode }) {
  if (!p) return null;
  return (
    <div className="rounded border border-line-strong p-3">
      <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-wider text-ink-2">{title}</div>
      <div className="text-[13.5px] font-bold text-ink">{p.name}</div>
      <div className="text-[12px] text-ink-2">{p.billingAddress?.line1 ?? p.town} · {stateName(p.stateCode)} ({p.stateCode})</div>
      <div className="text-[12px] text-ink-2">{p.gstRegistered ? <>GSTIN: <b>{p.gstin}</b></> : 'Unregistered dealer (no GSTIN)'}{p.mobile ? ` · ${p.mobile}` : ''}</div>
      {extra}
    </div>
  );
}

const Meta = ({ rows }: { rows: [string, ReactNode][] }) => (
  <div className="rounded border border-line-strong p-3 text-[12px]">
    {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-3 py-0.5"><span className="text-ink-2">{k}</span><span className="num font-semibold text-ink">{v}</span></div>)}
  </div>
);

/** S-15 AC5: read-only post-facto PO. */
export function PoViewPage() {
  const { id = '' } = useParams();
  const { data, error } = useApi(() => api.procurement.purchaseOrder(id), [id]);
  if (error) return <ErrorState message={error.message} />;
  if (!data) return <Loading />;
  const { po, dealer, receipt, grn, gradeNames } = data;
  const total = round2(po.lines.reduce((a, l) => a + l.qty * l.rate, 0));
  return (
    <PrintDocument plant={po.plant} title="Purchase Order" docNo={po.poNo} date={po.date} badges={po.postFacto && <Badge tone="brand">Post-facto</Badge>}>
      <div className="mb-4 grid grid-cols-2 gap-4">
        <PartyBlock title="Supplier" p={dealer} />
        <Meta rows={[['Scrap receipt', receipt?.receiptNo ?? '—'], ['Vehicle', receipt?.vehicleNo ?? '—'], ['GRN', grn?.grnNo ?? '—'], ['Status', po.status]]} />
      </div>
      <PrintTable head={['#', 'Item', 'HSN', 'Qty (kg)', 'Rate (₹/kg)', 'GST %', 'Amount (₹)']}
        rows={po.lines.map((l, i) => [i + 1, `PET bottle bales — ${gradeNames[l.gradeId!] ?? l.gradeId}`, '3915', formatNumber(l.qty), l.rate.toFixed(2), `${l.gstRate}%`, formatINR(l.qty * l.rate)])}
        foot={[['', 'Total', '', formatNumber(po.lines.reduce((a, l) => a + l.qty, 0)), '', '', formatINR(total)]]} />
      <p className="mt-3 text-[11.5px] text-ink-2">{po.terms}. Raised after weighment, sorting and rate approval — the material was already received.</p>
    </PrintDocument>
  );
}

/** S-15 AC5: read-only GRN. */
export function GrnViewPage() {
  const { id = '' } = useParams();
  const { data, error } = useApi(() => api.procurement.grn(id), [id]);
  if (error) return <ErrorState message={error.message} />;
  if (!data) return <Loading />;
  const { grn, po, dealer, receipt, zoneName, gradeNames } = data;
  return (
    <PrintDocument plant={grn.plant} title="Goods Receipt Note" docNo={grn.grnNo} date={grn.date} badges={po?.postFacto && <Badge tone="brand">Post-facto</Badge>}>
      <div className="mb-4 grid grid-cols-2 gap-4">
        <PartyBlock title="Received from" p={dealer} />
        <Meta rows={[['Against PO', po?.poNo ?? '—'], ['Scrap receipt', receipt?.receiptNo ?? '—'], ['Vehicle', receipt?.vehicleNo ?? '—'], ['Net weight', receipt?.net ? `${formatNumber(receipt.net)} kg` : '—'], ['Received into', zoneName]]} />
      </div>
      <PrintTable head={['#', 'Grade', 'Sorted (kg)', 'Deducted (kg)', 'Accepted (kg)', 'Rate (₹/kg)', 'Value (₹)']}
        rows={grn.lines.map((l, i) => {
          const line = receipt?.lines.find((x) => x.gradeId === l.gradeId);
          return [i + 1, gradeNames[l.gradeId!] ?? l.gradeId, formatNumber(line?.sortedKg), formatNumber((line?.sortedKg ?? l.qty) - l.qty), formatNumber(l.qty), l.rate.toFixed(2), formatINR(l.qty * l.rate)];
        })}
        foot={[['', 'Total', '', '', formatNumber(grn.lines.reduce((a, l) => a + l.qty, 0)), '', formatINR(grn.lines.reduce((a, l) => a + l.qty * l.rate, 0))]]} />
      <p className="mt-3 text-[11.5px] text-ink-2">Stock posted to the {zoneName}, one movement per grade.</p>
      <WeighSlipNote docType="GRN" docId={grn.id} />
    </PrintDocument>
  );
}

/** S-16 AC5: purchase bill / self-invoice print preview on the plant letterhead. */
export function BillViewPage() {
  const { id = '' } = useParams();
  const { data, error } = useApi(() => api.procurement.bill(id), [id]);
  if (error) return <ErrorState message={error.message} />;
  if (!data) return <Loading />;
  const { bill, grn, dealer, receipt, gstRate, hsn, gradeNames, balance, paid } = data;
  const self = bill.kind === 'SELF_INVOICE';
  const tax = round2(bill.cgst + bill.sgst + bill.igst);
  const ratio = grn && bill.grnAmount ? bill.taxable / bill.grnAmount : 1;
  return (
    <PrintDocument plant={bill.plant} title={self ? 'Self-Invoice / Purchase Voucher' : 'Purchase Bill'} docNo={bill.billNo} date={bill.date}
      badges={<>{bill.rcm && <Badge tone="warn">RCM applicable</Badge>}<PaymentHoldBadge billId={bill.id} /><Badge tone={bill.paymentStatus === 'PAID' ? 'ok' : 'neutral'}>{bill.paymentStatus === 'PART_PAID' ? 'Part-paid' : bill.paymentStatus === 'PAID' ? 'Paid' : 'Payment pending'}</Badge></>}>
      <div className="mb-4 grid grid-cols-2 gap-4">
        <PartyBlock title={self ? 'Purchased from (unregistered)' : 'Supplier'} p={dealer} />
        <Meta rows={[
          ...(self ? [] : [['Dealer invoice', `${bill.supplierInvoiceNo} · ${formatDate(bill.supplierInvoiceDate)}`] as [string, ReactNode]]),
          ['GRN', grn?.grnNo ?? '—'], ['Scrap receipt', receipt?.receiptNo ?? '—'], ['Vehicle', receipt?.vehicleNo ?? '—'], ['Due date', formatDate(bill.dueDate)],
        ]} />
      </div>
      <PrintTable head={['#', 'Description', 'HSN', 'Qty (kg)', 'Rate (₹/kg)', 'Taxable (₹)']}
        rows={(grn?.lines ?? []).map((l, i) => [i + 1, `PET bottle scrap — ${gradeNames[l.gradeId!] ?? l.gradeId}`, hsn, formatNumber(l.qty), (l.rate * ratio).toFixed(2), formatINR(l.qty * l.rate * ratio)])} />
      <div className="mt-4 flex justify-end">
        <table data-testid="gst-breakup" className="w-80 border-collapse text-[12px]">
          <tbody>
            <tr><td className="border border-line-strong px-2 py-1.5">Taxable value</td><td className="num border border-line-strong px-2 py-1.5 text-right">{formatINR(bill.taxable)}</td></tr>
            {bill.igst ? <tr><td className="border border-line-strong px-2 py-1.5">IGST @ {gstRate}%</td><td className="num border border-line-strong px-2 py-1.5 text-right">{formatINR(bill.igst)}</td></tr> : (
              <>
                <tr><td className="border border-line-strong px-2 py-1.5">CGST @ {gstRate / 2}%</td><td className="num border border-line-strong px-2 py-1.5 text-right">{formatINR(bill.cgst)}</td></tr>
                <tr><td className="border border-line-strong px-2 py-1.5">SGST @ {gstRate / 2}%</td><td className="num border border-line-strong px-2 py-1.5 text-right">{formatINR(bill.sgst)}</td></tr>
              </>
            )}
            {bill.rcm && <tr><td className="border border-line-strong px-2 py-1.5 text-ink-2" colSpan={2}>Tax {formatINR(tax)} payable by the recipient under reverse charge</td></tr>}
            <tr className="font-bold"><td className="border border-line-strong px-2 py-1.5">{bill.rcm ? 'Payable to dealer' : 'Invoice total'}</td><td className="num border border-line-strong px-2 py-1.5 text-right">{formatINR(bill.total)}</td></tr>
            <tr><td className="border border-line-strong px-2 py-1.5 text-ink-2">Paid / balance</td><td className="num border border-line-strong px-2 py-1.5 text-right text-ink-2">{formatINR(paid)} / {formatINR(balance)}</td></tr>
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[12px] text-ink"><b>Amount in words:</b> {amountInWords(bill.total)}</p>
      {bill.differsBy !== undefined && <p className="mt-1 text-[11.5px] text-ink-2">Note: bill amount differs from GRN value by {formatINR(Math.abs(bill.differsBy))}.</p>}
      {bill.note && <p className="mt-1 text-[11.5px] font-semibold text-ink-2">{bill.note}.</p>}
    </PrintDocument>
  );
}

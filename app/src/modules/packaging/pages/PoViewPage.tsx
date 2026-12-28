import { useParams } from 'react-router-dom';
import { api, useApi } from '@/api';
import { PrintDocument, PrintTable } from '@/components/print/PrintDocument';
import { ErrorState } from '@/components/EmptyState';
import { StatusChip } from '@/components/StatusChip';
import { Badge, Skeleton } from '@/components/ui/misc';
import { formatDate, formatINR, formatNumber } from '@/lib/format';
import { amountInWords } from '@/lib/gst';
import { stateName } from '@/lib/gstin';

/** S-61 AC3: print preview of a normal (pre-facto) PO — supplier, lines, GST, delivery date, terms. */
export function PoViewPage() {
  const { id = '' } = useParams();
  const { data, error } = useApi(() => api.purchasing.order(id), [id]);
  if (error) return <ErrorState message={error.message} />;
  if (!data) return <Skeleton className="mx-auto h-[600px] max-w-[210mm] rounded-2xl" />;
  const { po, supplier: sup, totals, lines, grns } = data;
  const inter = totals.igst > 0;
  return (
    <PrintDocument plant={po.plant} title="Purchase Order" docNo={po.poNo} date={po.date}
      badges={<>{po.postFacto ? <Badge tone="brand">Post-facto</Badge> : null}<StatusChip status={po.status} /></>}>
      <div className="mb-4 grid grid-cols-2 gap-4">
        <div data-testid="po-supplier" className="rounded border border-line-strong p-3">
          <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-wider text-ink-2">Supplier</div>
          <div className="text-[13.5px] font-bold text-ink">{sup?.name ?? '—'}</div>
          <div className="text-[12px] text-ink-2">{sup?.billingAddress?.line1 ?? sup?.town} · {stateName(sup?.stateCode)} ({sup?.stateCode})</div>
          <div className="text-[12px] text-ink-2">{sup?.gstRegistered ? <>GSTIN: <b>{sup.gstin}</b></> : 'Unregistered'}{sup?.contactPerson ? ` · ${sup.contactPerson}` : ''}{sup?.mobile ? ` · ${sup.mobile}` : ''}</div>
        </div>
        <div className="rounded border border-line-strong p-3 text-[12px]">
          {([
            ['Delivery date', po.deliveryDate ? formatDate(po.deliveryDate) : '—'],
            ['Against PR', po.prNo ?? '—'],
            ['Payment', `${sup?.paymentTermsDays ?? 30} days from GRN`],
            ['Received', `${formatNumber(po.receivedQtyTotal)} of ${formatNumber(po.orderedQty)} ${po.uom}`],
          ] as const).map(([k, v]) => <div key={k} className="flex justify-between gap-3 py-0.5"><span className="text-ink-2">{k}</span><span className="num font-semibold text-ink">{v}</span></div>)}
        </div>
      </div>
      <PrintTable head={['#', 'Item', 'HSN', 'Qty', 'Rate (₹)', 'GST %', 'Amount (₹)']}
        rows={lines.map((l, i) => [i + 1, <span key="n"><b>{l.itemName}</b> <span className="text-ink-2">({l.itemCode})</span></span>, l.hsn, `${formatNumber(l.qty)} ${l.uom}`, l.rate.toFixed(2), `${l.gstRate}%`, formatINR(l.amount)])}
        foot={[
          ['', 'Taxable value', '', '', '', '', formatINR(totals.taxable)],
          ...(inter ? [['', 'IGST', '', '', '', '', formatINR(totals.igst)]] : [['', 'CGST', '', '', '', '', formatINR(totals.cgst)], ['', 'SGST', '', '', '', '', formatINR(totals.sgst)]]),
          ['', 'PO total', '', '', '', '', formatINR(totals.total)],
        ]} />
      <p className="mt-2 text-[11.5px] text-ink-2">Amount in words: <b>{amountInWords(totals.total)}</b></p>
      <div data-testid="po-terms" className="mt-4 rounded border border-line-strong p-3 text-[12px]">
        <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-wider text-ink-2">Terms &amp; conditions</div>
        <p>{po.terms}</p>
        <p className="mt-1">Please quote our PO number on the invoice and delivery challan. Over-supply beyond +5% of the ordered quantity will not be accepted.</p>
      </div>
      {grns.length > 0 && (
        <div className="no-print mt-4 text-[12px]">
          <div className="mb-1 font-semibold">Receipts against this PO</div>
          {grns.map((g) => <div key={g.id} className="num flex justify-between border-b border-line py-1"><span>{g.grnNo} · {formatDate(g.date)}</span><span>{formatNumber(g.qty)} {po.uom} · QC {g.qcStatus ?? '—'}</span></div>)}
        </div>
      )}
    </PrintDocument>
  );
}

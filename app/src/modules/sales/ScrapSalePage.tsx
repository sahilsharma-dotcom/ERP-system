import { Link, useParams } from 'react-router-dom';
import { FileText, Hourglass, Recycle, Truck, XCircle } from 'lucide-react';
import { useApi, useSession } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { ErrorState } from '@/components/EmptyState';
import { Stepper } from '@/components/Stepper';
import { StatusChip } from '@/components/StatusChip';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/misc';
import { formatDateTime, formatINR, formatKg, formatNumber } from '@/lib/format';
import { salesApi } from './api';
import { WeighSlipCard } from '@/modules/weighbridge/components/WeighSlipCard';

/** S-76: one scrap sale — invoice, SCRAP gate pass, approval and gate status. */
export function ScrapSalePage() {
  const { id = '' } = useParams();
  const session = useSession();
  const v = useApi(() => salesApi.scrapSaleView(id), [id]);
  if (v.error) return <ErrorState message={v.error.message} onRetry={v.reload} />;
  if (!v.data) return <div className="flex flex-col gap-6"><Skeleton className="h-20 w-1/2" /><Skeleton className="h-80 w-full rounded-2xl" /></div>;
  const { sale, row, buyer, invoice, gatePass: gp, approval, lines, weigh } = v.data;
  const step = sale.status === 'CLOSED' ? 4 : sale.status === 'APPROVED' ? 3 : 2;
  const rejected = sale.status === 'REJECTED';

  return (
    <div data-testid="page-scrap-sale" className="flex flex-col gap-6">
      <PageHeader eyebrow="Scrap sale" title={<span className="num">{invoice?.invoiceNo}</span>} subtitle={<>{buyer.name} · {formatKg(row.kg)} · {formatDateTime(sale.createdAt)}</>}
        breadcrumbs={[{ label: 'Scrap sales', to: '/sales/scrap-sales' }, { label: invoice?.invoiceNo ?? sale.id }]}
        actions={<>
          {sale.status === 'PENDING_APPROVAL' && session?.role === 'PH' && <Button asChild><Link to="/approvals">Review in inbox</Link></Button>}
          {invoice && <Button variant="secondary" asChild><Link to={`/sales/invoices/${invoice.id}/print`}><FileText /> Print invoice</Link></Button>}
        </>} />

      <Card className="p-6">
        {rejected ? (
          <div role="status" className="flex items-start gap-3 rounded-2xl border border-bad/25 bg-bad-soft/70 px-5 py-4 text-bad">
            <XCircle className="mt-0.5 size-5" />
            <div><div className="font-semibold">Rejected by the Plant Head</div><div className="text-[13px] text-ink-2">“{approval?.reason}”. The scrap invoice is cancelled and nothing left the Scrap Yard.</div></div>
          </div>
        ) : (
          <Stepper current={step} allDone={sale.status === 'CLOSED'} steps={[
            { label: 'Invoice raised', hint: formatDateTime(sale.createdAt) },
            { label: 'Plant Head approval', hint: approval?.decidedAt ? formatDateTime(approval.decidedAt) : 'Pending' },
            { label: 'Gate OUT', hint: gp?.outAt ? formatDateTime(gp.outAt) : 'Truck at gate' },
            { label: 'Stock out of Scrap Yard', hint: sale.status === 'CLOSED' ? 'Posted' : 'After gate OUT' },
          ]} />
        )}
        {sale.status === 'PENDING_APPROVAL' && <p className="mt-4 flex items-center gap-2 text-[13px] text-warn"><Hourglass className="size-4" /> Awaiting approval — the gate cannot mark this truck OUT yet.</p>}
      </Card>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card>
          <CardHeader title="Items" icon={<Recycle />} subtitle="Sold by weight from the Scrap Yard" />
          <div className="px-2 pb-3">
            <table className="w-full border-collapse text-[13px]">
              <thead><tr className="border-b border-line text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
                <th className="px-3 py-2 text-left">Item</th><th className="px-3 py-2 text-right">Kg</th><th className="px-3 py-2 text-right">₹/kg</th><th className="px-3 py-2 text-right">Amount</th>
              </tr></thead>
              <tbody>
                {lines.map((l) => (
                  <tr key={l.itemId} className="border-b border-line/70 last:border-0">
                    <td className="px-3 py-2.5"><div className="font-medium text-ink">{l.name}</div><div className="num text-[11.5px] text-muted">{l.code}</div></td>
                    <td className="num px-3 py-2.5 text-right">{formatNumber(l.kg)}</td>
                    <td className="num px-3 py-2.5 text-right">{formatINR(l.rate)}</td>
                    <td className="num px-3 py-2.5 text-right font-semibold">{formatINR(l.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {invoice && (
            <div className="flex flex-wrap items-center justify-end gap-x-6 border-t border-line px-5 py-3 text-[13px]">
              <span>Taxable <span className="num font-semibold">{formatINR(invoice.taxable)}</span></span>
              <span>GST <span className="num font-semibold">{formatINR(invoice.cgst + invoice.sgst + invoice.igst)}</span></span>
              <span>Total <span className="num font-display text-[18px] font-bold text-ink">{formatINR(invoice.total)}</span></span>
            </div>
          )}
        </Card>

        <div className="relative overflow-hidden rounded-2xl border border-line bg-gradient-to-br from-warn/90 to-accent p-5 text-white shadow-[var(--shadow-lift)]">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.1em]"><Truck className="size-3.5" /> Scrap gate pass</span>
            {gp && <StatusChip status={gp.status} />}
          </div>
          <div className="num mt-4 font-display text-[22px] font-bold">{gp?.passNo}</div>
          <div className="num mt-1 font-mono text-[26px] font-bold tracking-[0.08em]">{gp?.vehicleNo ?? 'Vehicle at gate'}</div>
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[12.5px]">
            <dt className="text-white/75">Buyer</dt><dd className="text-right">{buyer.name}</dd>
            <dt className="text-white/75">Quantity</dt><dd className="num text-right">{formatKg(row.kg)}</dd>
            {weigh && <><dt className="text-white/75">Tare / gross</dt><dd className="num text-right">{formatNumber(weigh.tare)} / {formatNumber(weigh.gross)}</dd></>}
            <dt className="text-white/75">Approved</dt><dd className="text-right">{approval?.status === 'APPROVED' ? formatDateTime(approval.decidedAt) : approval?.status === 'REJECTED' ? 'Rejected' : 'Pending'}</dd>
            <dt className="text-white/75">Out</dt><dd className="text-right">{gp?.outAt ? formatDateTime(gp.outAt) : '—'}</dd>
          </dl>
        </div>
      </div>
      <WeighSlipCard docType="SCRAP_SALE" docId={sale.id} vehicleNo={sale.vehicleNo} />
    </div>
  );
}

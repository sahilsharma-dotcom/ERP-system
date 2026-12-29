import { Link, useParams } from 'react-router-dom';
import { ClipboardList, Printer, Recycle, Truck } from 'lucide-react';
import { useApi } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { ErrorState } from '@/components/EmptyState';
import { StatusChip } from '@/components/StatusChip';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge, Skeleton } from '@/components/ui/misc';
import { formatDate, formatDateTime, formatINR } from '@/lib/format';
import { salesApi } from './api';
import type { InvoiceView } from './invoice.service';
import { BankBlock, EInvoiceBlock, InvoiceBody } from './components/InvoiceDocument';
import { CancelInvoiceButton, InvoiceReceiptsCard } from './components/InvoiceMoney';

/** S-75 AC1/2/4: invoice view with the mocked e-invoice fields and links to dispatch, gate pass and SO. */
export function InvoicePage() {
  const { id = '' } = useParams();
  const v = useApi(() => salesApi.invoiceView(id), [id]);
  if (v.error) return <ErrorState message={v.error.message} onRetry={v.reload} />;
  if (!v.data) return <div className="flex flex-col gap-6"><Skeleton className="h-20 w-1/2" /><Skeleton className="h-[600px] w-full rounded-2xl" /></div>;
  const data = v.data as InvoiceView;
  const inv = data.invoice;
  return (
    <div data-testid="page-invoice" className="flex flex-col gap-6">
      <PageHeader eyebrow={inv.kind === 'SCRAP' ? 'Sales · Scrap invoice' : 'Sales · Tax invoice'} title={<span className="num">{inv.invoiceNo}</span>}
        subtitle={<>{data.customer.name} · {formatDate(inv.date)}</>}
        breadcrumbs={[{ label: 'Invoices', to: '/sales/invoices' }, { label: inv.invoiceNo }]}
        actions={<><CancelInvoiceButton invoice={inv} onDone={v.reload} /><Button asChild><Link to={`/sales/invoices/${inv.id}/print`}><Printer /> Print A4</Link></Button></>} />
      {inv.status === 'CANCELLED' && inv.cancelReason && <Card className="border-bad/30 bg-bad-soft p-4 text-[14px] text-ink-2">Cancelled{inv.cancelledAt ? ` ${formatDateTime(inv.cancelledAt)}` : ''}: {inv.cancelReason}</Card>}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center gap-3 border-b border-line bg-gradient-to-r from-brand-soft/60 via-surface to-surface px-6 py-4">
            <StatusChip status={inv.status} />
            <Badge tone={data.totals.interState ? 'violet' : 'brand'}>{data.totals.interState ? 'Inter-state · IGST' : 'Intra-state · CGST + SGST'}</Badge>
            <span className="ml-auto text-[13px] text-muted">Total <span className="num font-display text-[20px] font-bold text-ink">{formatINR(inv.total)}</span></span>
          </div>
          <div className="p-6"><InvoiceBody v={data} /></div>
        </Card>

        <div className="flex flex-col gap-4">
          <InvoiceReceiptsCard invoice={inv} />
          {inv.kind === 'TAX' && <Card className="p-4"><div className="eyebrow mb-2">E-invoice</div><EInvoiceBlock v={data} /></Card>}
          <Card className="p-4">
            <div className="eyebrow mb-3">Linked documents</div>
            <div className="flex flex-col gap-2 text-[13px]">
              {data.soNo && inv.soId && <LinkRow to={`/sales/orders/${inv.soId}`} icon={<ClipboardList />} label="Sales order" value={data.soNo} />}
              {data.dnNo && inv.dispatchId && <LinkRow to={`/sales/dispatches/${inv.dispatchId}`} icon={<Truck />} label="Dispatch note" value={data.dnNo} />}
              {data.scrapSaleId && <LinkRow to={`/sales/scrap-sales/${data.scrapSaleId}`} icon={<Recycle />} label="Scrap sale" value="Open" />}
              {data.gatePassNo && (
                <div className="flex items-center justify-between rounded-xl bg-canvas px-3 py-2">
                  <span className="text-muted">Gate pass</span>
                  <span className="flex items-center gap-2"><span data-testid="linked-gp" className="num font-semibold text-ink">{data.gatePassNo}</span>{data.gateStatus && <StatusChip status={data.gateStatus} />}</span>
                </div>
              )}
            </div>
          </Card>
          <BankBlock plant={inv.plant} />
        </div>
      </div>
    </div>
  );
}

function LinkRow({ to, icon, label, value }: { to: string; icon: React.ReactNode; label: string; value: string }) {
  return (
    <Link to={to} className="flex items-center justify-between rounded-xl bg-canvas px-3 py-2 hover:bg-brand-soft/60">
      <span className="flex items-center gap-2 text-muted [&_svg]:size-4">{icon}{label}</span>
      <span className="num font-semibold text-brand">{value}</span>
    </Link>
  );
}

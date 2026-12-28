import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { IndianRupee, Landmark, Receipt, ReceiptText } from 'lucide-react';
import { useApi } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { DataTable, type Column } from '@/components/DataTable';
import { Field } from '@/components/FormField';
import { KpiTile } from '@/components/KpiTile';
import { StatusChip } from '@/components/StatusChip';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/misc';
import { formatDate, formatINR, formatNumber } from '@/lib/format';
import { salesApi } from './api';
import type { InvoiceFilter, InvoiceRow } from './invoice.service';

/** S-75 AC5: invoice register with filters; the footer totals the filtered set (TC-S75-13). */
export function InvoicesPage() {
  const nav = useNavigate();
  const [f, setF] = useState<InvoiceFilter>({});
  const reg = useApi(() => salesApi.invoices(f), [JSON.stringify(f)]);
  const parties = useApi(async () => [...(await salesApi.customers()), ...(await salesApi.scrapBuyers())], []);
  const rows = reg.data?.rows ?? [];
  const t = reg.data?.totals;

  const columns: Column<InvoiceRow>[] = [
    { key: 'no', header: 'Invoice no.', accessor: (r) => r.invoiceNo, cell: (r) => <span className="num font-semibold text-ink">{r.invoiceNo}</span> },
    { key: 'date', header: 'Date', accessor: (r) => r.date, cell: (r) => formatDate(r.date) },
    { key: 'customer', header: 'Customer', accessor: (r) => r.customerName, cell: (r) => <div><div className="font-medium text-ink">{r.customerName}</div><div className="num text-[12px] text-muted">{r.dnNo ?? (r.kind === 'SCRAP' ? 'Scrap sale' : '')}</div></div> },
    { key: 'kind', header: 'Type', accessor: (r) => r.kind, cell: (r) => <Badge tone={r.kind === 'SCRAP' ? 'warn' : 'brand'}>{r.kind === 'SCRAP' ? 'Scrap' : 'Tax'}</Badge> },
    { key: 'qty', header: 'Qty', align: 'right', accessor: (r) => r.qty, cell: (r) => `${formatNumber(r.qty)} ${r.uom}` },
    { key: 'taxable', header: 'Taxable', align: 'right', accessor: (r) => r.taxable, cell: (r) => formatINR(r.taxable) },
    { key: 'gst', header: 'GST', align: 'right', accessor: (r) => r.cgst + r.sgst + r.igst, cell: (r) => <span title={r.interState ? 'IGST' : 'CGST + SGST'}>{formatINR(r.cgst + r.sgst + r.igst)} <span className="text-[11px] text-muted">{r.interState ? 'IGST' : 'C+S'}</span></span> },
    { key: 'total', header: 'Total', align: 'right', accessor: (r) => r.total, cell: (r) => <span className="num font-semibold text-ink">{formatINR(r.total)}</span> },
    { key: 'status', header: 'Status', accessor: (r) => r.status, cell: (r) => <StatusChip status={r.status} /> },
  ];

  const set = (patch: Partial<InvoiceFilter>) => setF((x) => ({ ...x, ...patch }));
  return (
    <div data-testid="page-invoices" className="flex flex-col gap-6">
      <PageHeader eyebrow="Sales & Dispatch" title="Invoices" subtitle="GST tax invoices from dispatches and scrap sale invoices. Totals follow the filters." />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiTile label="Invoices" value={t?.count} decimals={0} icon={<ReceiptText />} />
        <KpiTile label="Taxable value" value={t ? t.taxable / 1e5 : undefined} unit="L" decimals={2} icon={<IndianRupee />} />
        <KpiTile label="GST" value={t ? t.tax / 1e5 : undefined} unit="L" decimals={2} icon={<Landmark />} />
        <KpiTile label="Invoice value" value={t ? t.total / 1e5 : undefined} unit="L" decimals={2} icon={<Receipt />} />
      </div>

      <Card className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Customer" htmlFor="inv-customer">
          <Select id="inv-customer" placeholder="All customers" value={f.customerId ?? ''} onChange={(e) => set({ customerId: e.target.value || undefined })}
            options={(parties.data ?? []).map((c) => ({ value: c.id, label: c.name }))} />
        </Field>
        <Field label="Type" htmlFor="inv-kind">
          <Select id="inv-kind" placeholder="All types" value={f.kind ?? ''} onChange={(e) => set({ kind: (e.target.value || undefined) as InvoiceFilter['kind'] })}
            options={[{ value: 'TAX', label: 'Tax invoices' }, { value: 'SCRAP', label: 'Scrap invoices' }]} />
        </Field>
        <Field label="From" htmlFor="inv-from"><Input id="inv-from" type="date" value={f.from ?? ''} onChange={(e) => set({ from: e.target.value || undefined })} /></Field>
        <Field label="To" htmlFor="inv-to"><Input id="inv-to" type="date" value={f.to ?? ''} onChange={(e) => set({ to: e.target.value || undefined })} /></Field>
      </Card>

      <DataTable data={rows} columns={columns} rowKey={(r) => r.id} loading={reg.loading} csvName="invoices" searchable={false}
        onRowClick={(r) => nav(`/sales/invoices/${r.id}`)} emptyMessage="No invoices match the filters" emptyIcon={<ReceiptText />} initialSort={{ key: 'no', desc: true }}
        footer={t && (
          <tr><td colSpan={columns.length} className="px-4 py-3">
          <div data-testid="invoice-footer" className="flex flex-wrap items-center justify-end gap-x-8 gap-y-1 text-[13px]">
            <span className="text-muted">{t.count} active invoice{t.count === 1 ? '' : 's'}</span>
            <span>Taxable <span data-testid="footer-taxable" className="num font-semibold text-ink">{formatINR(t.taxable)}</span></span>
            <span>GST <span data-testid="footer-gst" className="num font-semibold text-ink">{formatINR(t.tax)}</span></span>
            <span>Total <span data-testid="footer-total" className="num font-display text-[16px] font-bold text-ink">{formatINR(t.total)}</span></span>
          </div>
          </td></tr>
        )} />
    </div>
  );
}

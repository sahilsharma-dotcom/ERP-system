import { useMemo, useState } from 'react';
import { Bar, BarChart, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts';
import type { NameType, ValueType } from 'recharts/types/component/DefaultTooltipContent';
import { BarChart3, FileText, IndianRupee, Landmark, Recycle, Receipt } from 'lucide-react';
import { api, useApi, useSession } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { DataTable, type Column } from '@/components/DataTable';
import { ErrorState } from '@/components/EmptyState';
import { StatusChip } from '@/components/StatusChip';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { Segmented } from '@/components/ui/tabs';
import { Badge, Skeleton } from '@/components/ui/misc';
import { formatDate, formatINR, formatINRCompact, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { InvoiceKindFilter, SalesRegisterRow } from '../service';
import {
  ChartTooltipBox, FilterBar, FilterField, LegendDot, PrintHeading, RangeBar, ReportActions, SERIES, StatTile, TotalsRow, axisTick, exportCsv, useChartWidth, useReportRange,
} from '../components/ReportKit';

const TAX = SERIES[0];
const SCRAP = SERIES[1];

/** S-A2: invoice-wise sales register with the GST breakup; tax and scrap invoices with a type filter. */
export function SalesRegisterPage() {
  const s = useSession();
  const range = useReportRange('30D');
  const [kind, setKind] = useState<InvoiceKindFilter>('ALL');
  const [customerId, setCustomerId] = useState('');
  const { data, error, loading } = useApi(
    () => api.reports.sales({ ...range.range, kind, customerId: customerId || undefined }),
    [range.range.from, range.range.to, kind, customerId, s?.plant],
  );

  const cols = useMemo<Column<SalesRegisterRow>[]>(() => [
    { key: 'invoiceNo', header: 'Invoice no.', accessor: (r) => r.invoiceNo, cell: (r) => <span data-testid="invoice-no" className={cn('whitespace-nowrap font-mono text-[12.5px] font-semibold text-ink', r.status === 'CANCELLED' && 'line-through opacity-60')}>{r.invoiceNo}</span> },
    { key: 'date', header: 'Date', accessor: (r) => r.date, cell: (r) => <span className="num whitespace-nowrap">{formatDate(r.date)}</span> },
    { key: 'customer', header: 'Customer', accessor: (r) => r.customerName, cell: (r) => <span className="whitespace-nowrap font-medium text-ink">{r.customerName}</span> },
    { key: 'gstin', header: 'GSTIN', accessor: (r) => r.gstin ?? '', cell: (r) => (r.gstin ? <span className="font-mono text-[12px]">{r.gstin}</span> : <span className="text-faint">Unregistered</span>) },
    { key: 'kind', header: 'Type', accessor: (r) => (r.kind === 'SCRAP' ? 'Scrap' : 'Tax'), cell: (r) => (r.kind === 'SCRAP' ? <Badge tone="warn">Scrap</Badge> : <Badge tone="brand">Tax</Badge>) },
    { key: 'pos', header: 'POS', accessor: (r) => r.placeOfSupply, cell: (r) => <span className="num text-[12.5px]" title={r.interState ? 'Inter-state' : 'Intra-state'}>{r.placeOfSupply}{r.interState && <span className="ml-1 text-info">·IGST</span>}</span> },
    { key: 'taxable', header: 'Taxable', align: 'right', accessor: (r) => r.taxable, cell: (r) => formatINR(r.taxable) },
    { key: 'cgst', header: 'CGST', align: 'right', accessor: (r) => r.cgst, cell: (r) => formatINR(r.cgst) },
    { key: 'sgst', header: 'SGST', align: 'right', accessor: (r) => r.sgst, cell: (r) => formatINR(r.sgst) },
    { key: 'igst', header: 'IGST', align: 'right', accessor: (r) => r.igst, cell: (r) => <span data-testid="igst">{formatINR(r.igst)}</span> },
    { key: 'total', header: 'Total', align: 'right', accessor: (r) => r.total, cell: (r) => <span className="font-semibold text-ink">{formatINR(r.total)}</span> },
    { key: 'status', header: 'Status', accessor: (r) => r.status, cell: (r) => <StatusChip status={r.status} /> },
  ], []);

  const rows = data?.rows ?? [];
  const t = data?.totals;
  const csv = () => t && exportCsv(`sales-register-${kind.toLowerCase()}-${range.range.from}-${range.range.to}`, cols, rows, [
    cols.map((c) => ({ invoiceNo: 'Total', taxable: t.taxable, cgst: t.cgst, sgst: t.sgst, igst: t.igst, total: t.total } as Record<string, string | number>)[c.key] ?? ''),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Reports" title="Sales register" subtitle="Invoice-wise register with the GST breakup, for accounts to reconcile. Includes scrap invoices."
        actions={<ReportActions onCsv={csv} disabled={!rows.length} />} />
      <PrintHeading title={`Sales register · ${kind === 'ALL' ? 'all invoices' : kind === 'TAX' ? 'tax invoices' : 'scrap invoices'}`} range={range.range} />

      <FilterBar>
        <RangeBar ctl={range} />
        <Segmented size="sm" value={kind} onChange={setKind}
          options={[{ value: 'ALL', label: 'All' }, { value: 'TAX', label: 'Tax invoices' }, { value: 'SCRAP', label: 'Scrap' }]} />
        <FilterField label="Customer" htmlFor="sr-customer">
          <Select id="sr-customer" className="h-9 w-56 text-[13px]" value={customerId} placeholder="All customers" options={data?.customers ?? []} onChange={(e) => setCustomerId(e.target.value)} />
        </FilterField>
      </FilterBar>

      {error ? <ErrorState message={error.message} /> : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatTile label="Invoiced (incl. GST)" icon={<IndianRupee />} value={loading ? <Skeleton className="h-7 w-24" /> : formatINRCompact(t?.total ?? 0)} sub={`${formatNumber(t?.count ?? 0)} invoices`} />
            <StatTile label="Taxable value" icon={<Receipt />} tone="info" value={formatINRCompact(t?.taxable ?? 0)} sub="Before GST" />
            <StatTile label="GST collected" icon={<Landmark />} tone="violet" value={formatINRCompact((t?.cgst ?? 0) + (t?.sgst ?? 0) + (t?.igst ?? 0))}
              sub={`CGST+SGST ${formatINRCompact((t?.cgst ?? 0) + (t?.sgst ?? 0))} · IGST ${formatINRCompact(t?.igst ?? 0)}`} />
            <StatTile label="Scrap sales" icon={<Recycle />} tone="accent" value={formatINRCompact(data?.byKind.SCRAP.total ?? 0)} sub={`${data?.byKind.SCRAP.count ?? 0} scrap invoices`} />
          </div>

          <Card className="animate-enter">
            <CardHeader icon={<BarChart3 />} title="Taxable value by day" subtitle="Tax and scrap invoices"
              actions={<div className="hidden items-center gap-3 sm:flex"><LegendDot color={TAX} label="Tax invoices" /><LegendDot color={SCRAP} label="Scrap" /></div>} />
            <CardBody>{loading ? <Skeleton className="h-48" /> : <DailyChart rows={rows} />}</CardBody>
          </Card>

          <DataTable data={rows} columns={cols} rowKey={(r) => r.id} loading={loading} searchable={false} pageSize={200}
            emptyMessage="No invoices in this range." emptyIcon={<FileText />}
            rowClassName={(r) => (r.status === 'CANCELLED' ? 'bg-bad-soft/30' : undefined)}
            footer={t && <TotalsRow columns={cols} cells={{ invoiceNo: 'Total', taxable: formatINR(t.taxable), cgst: formatINR(t.cgst), sgst: formatINR(t.sgst), igst: formatINR(t.igst), total: formatINR(t.total) }} />} />
          {rows.some((r) => r.status === 'CANCELLED') && <p className="text-[12.5px] text-muted">Cancelled invoices are listed but excluded from the totals.</p>}
        </>
      )}
    </div>
  );
}

function DailyChart({ rows }: { rows: SalesRegisterRow[] }) {
  const [ref, width] = useChartWidth(720);
  const data = useMemo(() => {
    const m = new Map<string, { date: string; tax: number; scrap: number }>();
    for (const r of rows) {
      if (r.status === 'CANCELLED') continue;
      const d = m.get(r.date) ?? m.set(r.date, { date: r.date, tax: 0, scrap: 0 }).get(r.date)!;
      if (r.kind === 'SCRAP') d.scrap += r.taxable; else d.tax += r.taxable;
    }
    return [...m.values()].sort((a, b) => a.date.localeCompare(b.date)).map((d) => ({ ...d, label: formatDate(d.date).slice(0, 6) }));
  }, [rows]);
  if (!data.length) return <div className="grid h-40 place-items-center text-[13px] text-muted">No invoices to chart.</div>;
  return (
    <div ref={ref} className="w-full" data-testid="sales-chart">
      <BarChart width={width} height={220} data={data} margin={{ top: 8, right: 8, bottom: 4, left: 0 }} barCategoryGap="30%">
        <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={false} />
        <YAxis tick={axisTick} tickLine={false} axisLine={false} width={64} tickFormatter={(v: number) => formatINRCompact(v)} />
        <Tooltip cursor={{ fill: 'rgb(15 118 110 / 0.05)' }} content={(p: TooltipContentProps<ValueType, NameType>) => <DayTip {...p} />} />
        <Bar dataKey="tax" stackId="v" fill={TAX} maxBarSize={36} isAnimationActive={false} stroke="#fff" strokeWidth={1} />
        <Bar dataKey="scrap" stackId="v" fill={SCRAP} radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} stroke="#fff" strokeWidth={1} />
      </BarChart>
    </div>
  );
}

function DayTip({ active, payload }: TooltipContentProps<ValueType, NameType>) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload as { date: string; tax: number; scrap: number };
  return (
    <ChartTooltipBox title={formatDate(d.date)}>
      <div className="flex items-center gap-1.5"><span className="size-2 rounded-sm" style={{ background: TAX }} />Tax {formatINR(d.tax, 0)}</div>
      <div className="flex items-center gap-1.5"><span className="size-2 rounded-sm" style={{ background: SCRAP }} />Scrap {formatINR(d.scrap, 0)}</div>
    </ChartTooltipBox>
  );
}

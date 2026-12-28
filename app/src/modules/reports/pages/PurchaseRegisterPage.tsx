import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, LabelList, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts';
import type { NameType, ValueType } from 'recharts/types/component/DefaultTooltipContent';
import { BadgeIndianRupee, FileSpreadsheet, IndianRupee, Layers, ReceiptText, Scale, ShieldCheck } from 'lucide-react';
import { api, useApi, useSession } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { DataTable, type Column } from '@/components/DataTable';
import { ErrorState } from '@/components/EmptyState';
import { StatusChip } from '@/components/StatusChip';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { Segmented } from '@/components/ui/tabs';
import { Badge, Skeleton } from '@/components/ui/misc';
import { formatDate, formatINR, formatINRCompact, formatMT, formatNumber } from '@/lib/format';
import type { GradeRow } from '../logic';
import type { PurchaseBillRow, PurchaseRegisterResult, Registration } from '../service';
import {
  ChartTooltipBox, FilterBar, FilterField, INK, LegendDot, PrintHeading, RangeBar, ReportActions, SERIES, StatTile, TotalsRow, axisTick, exportCsv, useChartWidth, useReportRange,
} from '../components/ReportKit';

type View = 'BILL' | 'GRADE';
const REG = SERIES[0];
const UNREG = SERIES[1];
const rate = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `₹${n.toFixed(2)}`);

/** S-A1: purchase register, bill-level and grade-level (weighted ₹/kg per grade) with the registered/unregistered split. */
export function PurchaseRegisterPage() {
  const s = useSession();
  const range = useReportRange('30D');
  const [view, setView] = useState<View>('BILL');
  const [supplierId, setSupplierId] = useState('');
  const [registration, setRegistration] = useState<Registration>('ALL');
  const { data, error, loading } = useApi(
    () => api.reports.purchases({ ...range.range, supplierId: supplierId || undefined, registration }),
    [range.range.from, range.range.to, supplierId, registration, s?.plant],
  );

  const billCols = useMemo<Column<PurchaseBillRow>[]>(() => [
    { key: 'billNo', header: 'Bill no.', accessor: (r) => r.billNo, cell: (r) => <Link to={`/procurement/bills/${r.id}`} data-testid="bill-row-no" className="whitespace-nowrap font-mono text-[12.5px] font-semibold text-brand hover:underline">{r.billNo}</Link> },
    { key: 'date', header: 'Date', accessor: (r) => r.date, cell: (r) => <span className="num whitespace-nowrap">{formatDate(r.date)}</span> },
    { key: 'dealer', header: 'Dealer', accessor: (r) => r.supplierName, cell: (r) => <span className="whitespace-nowrap font-medium text-ink">{r.supplierName}</span> },
    { key: 'gstin', header: 'GSTIN', accessor: (r) => r.gstin ?? (r.registered ? '' : 'Unregistered'), cell: (r) => (r.gstin ? <span className="font-mono text-[12px]">{r.gstin}</span> : <Badge tone="warn">Unregistered</Badge>) },
    { key: 'kind', header: 'Type', accessor: (r) => (r.kind === 'SELF_INVOICE' ? 'Self-invoice (RCM)' : 'Supplier invoice'), cell: (r) => <span className="whitespace-nowrap text-[12.5px]">{r.kind === 'SELF_INVOICE' ? 'Self-invoice · RCM' : 'Supplier invoice'}</span> },
    { key: 'grn', header: 'GRN', accessor: (r) => r.grnNo ?? '', cell: (r) => <span className="whitespace-nowrap font-mono text-[12px] text-ink-2">{r.grnNo ?? '—'}</span> },
    { key: 'kg', header: 'Kg', align: 'right', accessor: (r) => r.kg, cell: (r) => formatNumber(r.kg) },
    { key: 'rate', header: 'Rate ₹/kg', align: 'right', accessor: (r) => r.avgRate, cell: (r) => rate(r.avgRate) },
    { key: 'taxable', header: 'Taxable', align: 'right', accessor: (r) => r.taxable, cell: (r) => formatINR(r.taxable) },
    { key: 'cgst', header: 'CGST', align: 'right', accessor: (r) => r.cgst, cell: (r) => formatINR(r.cgst) },
    { key: 'sgst', header: 'SGST', align: 'right', accessor: (r) => r.sgst, cell: (r) => formatINR(r.sgst) },
    { key: 'igst', header: 'IGST', align: 'right', accessor: (r) => r.igst, cell: (r) => formatINR(r.igst) },
    { key: 'total', header: 'Total', align: 'right', accessor: (r) => r.total, cell: (r) => <span className="font-semibold text-ink">{formatINR(r.total)}</span> },
    { key: 'pay', header: 'Payment', accessor: (r) => r.paymentStatus, cell: (r) => <StatusChip status={r.paymentStatus} /> },
  ], []);

  const gradeCols = useMemo<Column<GradeRow>[]>(() => [
    { key: 'item', header: 'Item', accessor: (r) => r.itemName, cell: (r) => <span className="whitespace-nowrap text-ink-2">{r.itemName}</span> },
    { key: 'grade', header: 'Grade', accessor: (r) => r.gradeName, cell: (r) => <span data-testid="grade-row-name" className="whitespace-nowrap font-medium text-ink">{r.gradeName}</span> },
    { key: 'kg', header: 'Kg', align: 'right', accessor: (r) => r.kg, cell: (r) => formatNumber(r.kg) },
    { key: 'value', header: 'Value', align: 'right', accessor: (r) => r.value, cell: (r) => formatINR(r.value) },
    { key: 'avg', header: 'Avg ₹/kg', align: 'right', accessor: (r) => r.avgRate, cell: (r) => <span className="font-semibold text-ink">{rate(r.avgRate)}</span> },
    { key: 'range', header: 'Min – max', align: 'right', accessor: (r) => `${r.minRate.toFixed(2)}–${r.maxRate.toFixed(2)}`, cell: (r) => <span className="whitespace-nowrap text-muted">{rate(r.minRate)} – {rate(r.maxRate)}</span> },
    { key: 'regKg', header: 'Registered kg', align: 'right', accessor: (r) => r.registeredKg, cell: (r) => formatNumber(r.registeredKg) },
    { key: 'unregKg', header: 'Unregistered kg', align: 'right', accessor: (r) => r.unregisteredKg, cell: (r) => formatNumber(r.unregisteredKg) },
    { key: 'lines', header: 'Lines', align: 'right', accessor: (r) => r.lines },
  ], []);

  const t = data?.totals;
  const gradeTotals = useMemo(() => {
    const g = data?.grades ?? [];
    const kg = g.reduce((a, r) => a + r.kg, 0);
    const value = g.reduce((a, r) => a + r.value, 0);
    return { kg, value, avg: kg > 0 ? Math.round((value / kg) * 100) / 100 : null, reg: g.reduce((a, r) => a + r.registeredKg, 0), unreg: g.reduce((a, r) => a + r.unregisteredKg, 0), lines: g.reduce((a, r) => a + r.lines, 0) };
  }, [data]);

  const csv = () => {
    if (!data || !t) return;
    const name = `purchase-register-${view === 'BILL' ? 'bills' : 'grades'}-${range.range.from}-${range.range.to}`;
    if (view === 'BILL') {
      exportCsv(name, billCols, data.bills, [billCols.map((c) => ({ billNo: 'Total', kg: t.kg, taxable: t.taxable, cgst: t.cgst, sgst: t.sgst, igst: t.igst, total: t.total } as Record<string, string | number>)[c.key] ?? '')]);
    } else {
      exportCsv(name, gradeCols, data.grades, [gradeCols.map((c) => ({ item: 'Total', kg: gradeTotals.kg, value: gradeTotals.value, avg: gradeTotals.avg ?? '', regKg: gradeTotals.reg, unregKg: gradeTotals.unreg, lines: gradeTotals.lines } as Record<string, string | number>)[c.key] ?? '')]);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Reports" title="Purchase register" subtitle="Every purchase bill and self-invoice, with weighted average ₹/kg per grade and the registered / unregistered split."
        actions={<ReportActions onCsv={csv} disabled={!data?.bills.length} />} />
      <PrintHeading title={`Purchase register · ${view === 'BILL' ? 'bill-level' : 'grade-level'}`} range={range.range}
        note={supplierId ? data?.suppliers.find((x) => x.value === supplierId)?.label : undefined} />

      <FilterBar>
        <RangeBar ctl={range} />
        <FilterField label="Dealer" htmlFor="pr-dealer">
          <Select id="pr-dealer" className="h-9 w-56 text-[13px]" value={supplierId} placeholder="All dealers & suppliers" options={data?.suppliers ?? []} onChange={(e) => setSupplierId(e.target.value)} />
        </FilterField>
        <Segmented size="sm" value={registration} onChange={setRegistration}
          options={[{ value: 'ALL', label: 'All parties' }, { value: 'REG', label: 'Registered' }, { value: 'UNREG', label: 'Unregistered' }]} />
        <div className="ml-auto">
          <Segmented size="sm" value={view} onChange={setView} options={[{ value: 'BILL', label: 'Bill-level' }, { value: 'GRADE', label: 'Grade-level' }]} />
        </div>
      </FilterBar>

      {error ? <ErrorState message={error.message} /> : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatTile label="Purchase value" icon={<IndianRupee />} value={loading ? <Skeleton className="h-7 w-24" /> : formatINRCompact(t?.total ?? 0)} sub={`Taxable ${formatINRCompact(t?.taxable ?? 0)}`} />
            <StatTile label="Material bought" icon={<Scale />} tone="info" value={formatMT(t?.kg ?? 0)} sub={`${formatNumber(t?.count ?? 0)} bills`} />
            <StatTile label="Average rate" icon={<BadgeIndianRupee />} tone="violet" value={rate(gradeTotals.avg)} sub="Weighted across all grades" />
            <StatTile label="Unregistered share" icon={<ShieldCheck />} tone="warn"
              value={data && data.split.grand.total > 0 ? `${((data.split.unregistered.total / data.split.grand.total) * 100).toFixed(1)}%` : '—'}
              sub="Self-invoiced under RCM" />
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <Card className="animate-enter">
              <CardHeader icon={<Layers />} title="Weighted average ₹/kg by grade" subtitle="Σ(kg × rate) ÷ Σkg for the period" />
              <CardBody>{loading ? <Skeleton className="h-48" /> : <GradeRateChart grades={data?.grades ?? []} />}</CardBody>
            </Card>
            <Card className="animate-enter">
              <CardHeader icon={<ReceiptText />} title="Registered vs unregistered" subtitle="Share of purchase value" />
              <CardBody>{data ? <SplitPanel split={data.split} /> : <Skeleton className="h-48" />}</CardBody>
            </Card>
          </div>

          {view === 'BILL' ? (
            <DataTable key="bill" data={data?.bills ?? []} columns={billCols} rowKey={(r) => r.id} loading={loading} searchable={false} pageSize={200}
              emptyMessage="No purchase bills in this range." emptyIcon={<FileSpreadsheet />}
              footer={t && <TotalsRow columns={billCols} cells={{ billNo: 'Total', kg: formatNumber(t.kg), taxable: formatINR(t.taxable), cgst: formatINR(t.cgst), sgst: formatINR(t.sgst), igst: formatINR(t.igst), total: formatINR(t.total) }} />} />
          ) : (
            <DataTable key="grade" data={data?.grades ?? []} columns={gradeCols} rowKey={(r) => r.key} loading={loading} searchable={false} pageSize={200}
              emptyMessage="No graded purchases in this range." emptyIcon={<Layers />}
              footer={<TotalsRow columns={gradeCols} cells={{ item: 'Total', kg: formatNumber(gradeTotals.kg), value: formatINR(gradeTotals.value), avg: rate(gradeTotals.avg), regKg: formatNumber(gradeTotals.reg), unregKg: formatNumber(gradeTotals.unreg), lines: formatNumber(gradeTotals.lines) }} />} />
          )}
        </>
      )}
    </div>
  );
}

function SplitPanel({ split }: { split: PurchaseRegisterResult['split'] }) {
  const g = split.grand.total || 1;
  const regPct = (split.registered.total / g) * 100;
  const rows = [
    { label: 'Registered (GST invoice)', color: REG, b: split.registered },
    { label: 'Unregistered (self-invoice)', color: UNREG, b: split.unregistered },
  ];
  return (
    <div className="space-y-4">
      <div className="flex h-3 gap-[2px] overflow-hidden rounded-full bg-ink/[0.06]" role="img" aria-label={`Registered ${regPct.toFixed(1)}%`}>
        {split.grand.total > 0 && <>
          <div style={{ width: `${regPct}%`, background: REG }} className="h-full rounded-l-full" />
          <div style={{ width: `${100 - regPct}%`, background: UNREG }} className="h-full rounded-r-full" />
        </>}
      </div>
      <table className="w-full text-[13px]" data-testid="split-table">
        <thead><tr className="text-[11.5px] uppercase tracking-[0.06em] text-muted"><th className="py-1.5 text-left font-semibold">Bucket</th><th className="text-right font-semibold">Bills</th><th className="text-right font-semibold">Kg</th><th className="text-right font-semibold">Value</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className="border-t border-line/70">
              <td className="py-2"><LegendDot color={r.color} label={r.label} /></td>
              <td className="num text-right">{r.b.count}</td>
              <td className="num text-right">{formatNumber(r.b.kg)}</td>
              <td className="num text-right font-medium text-ink">{formatINR(r.b.total, 0)}</td>
            </tr>
          ))}
          <tr className="border-t border-line-strong font-semibold text-ink">
            <td className="py-2">Total</td><td className="num text-right">{split.grand.count}</td><td className="num text-right">{formatNumber(split.grand.kg)}</td><td className="num text-right">{formatINR(split.grand.total, 0)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function GradeRateChart({ grades }: { grades: GradeRow[] }) {
  const [ref, width] = useChartWidth(560);
  const data = grades.filter((g) => g.avgRate !== null).sort((a, b) => (b.avgRate ?? 0) - (a.avgRate ?? 0)).slice(0, 10);
  if (!data.length) return <div className="grid h-40 place-items-center text-[13px] text-muted">No graded purchases to chart.</div>;
  return (
    <div ref={ref} className="w-full" data-testid="grade-rate-chart">
      <BarChart width={width} height={Math.max(140, data.length * 38 + 16)} data={data} layout="vertical" margin={{ top: 4, right: 72, bottom: 4, left: 4 }} barCategoryGap={10}>
        <XAxis type="number" hide domain={[0, 'dataMax']} />
        <YAxis type="category" dataKey="gradeName" width={130} tick={{ ...axisTick, fill: INK, fontSize: 12 }} tickLine={false} axisLine={false} />
        <Tooltip cursor={{ fill: 'rgb(15 118 110 / 0.05)' }} content={(p: TooltipContentProps<ValueType, NameType>) => <RateTip {...p} />} />
        <Bar dataKey="avgRate" fill={SERIES[0]} radius={[0, 4, 4, 0]} maxBarSize={22} isAnimationActive={false}>
          <LabelList dataKey="avgRate" position="right" formatter={(v: unknown) => `₹${Number(v).toFixed(2)}`} style={{ fontSize: 11.5, fill: INK, fontWeight: 600 }} />
        </Bar>
      </BarChart>
    </div>
  );
}

function RateTip({ active, payload }: TooltipContentProps<ValueType, NameType>) {
  if (!active || !payload?.length) return null;
  const g = payload[0].payload as GradeRow;
  return (
    <ChartTooltipBox title={`${g.gradeName} · ${g.itemName}`}>
      <div>Avg {rate(g.avgRate)} /kg · {formatNumber(g.kg)} kg</div>
      <div className="text-muted">Range {rate(g.minRate)} – {rate(g.maxRate)}</div>
    </ChartTooltipBox>
  );
}

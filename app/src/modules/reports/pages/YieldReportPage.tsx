import { useMemo, useState } from 'react';
import { Bar, BarChart, Cell, LabelList, ReferenceLine, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts';
import type { NameType, ValueType } from 'recharts/types/component/DefaultTooltipContent';
import { Activity, Gauge, PackageCheck, Target, TrendingDown, Weight } from 'lucide-react';
import { api, useApi, useSession } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { DataTable, type Column } from '@/components/DataTable';
import { ErrorState } from '@/components/EmptyState';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/misc';
import { formatDate, formatDeltaPts, formatMT, formatNumber, formatPct } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { ShiftCode } from '@/types';
import type { YieldGroupBy, YieldRow } from '../logic';
import {
  ChartTooltipBox, FilterBar, FilterField, INK, LegendDot, PrintHeading, RangeBar, ReportActions, SERIES, StatTile, TotalsRow, axisTick, exportCsv, useChartWidth, useReportRange,
} from '../components/ReportKit';

const GROUPS: { value: YieldGroupBy; label: string }[] = [
  { value: 'MACHINE', label: 'Machine' },
  { value: 'STAGE', label: 'Stage' },
  { value: 'SHIFT', label: 'Shift' },
  { value: 'DAY', label: 'Day' },
];
const ABOVE = SERIES[0];
const BELOW = SERIES[1];

function GapPill({ gap }: { gap: number | null }) {
  if (gap === null) return <span className="text-faint">—</span>;
  const g = Math.round(gap * 10) / 10 || 0; // avoid "−0.0 pts"
  const ok = g >= 0;
  return (
    <span className={cn('num inline-flex rounded-md px-1.5 py-0.5 text-[12px] font-semibold', ok ? 'bg-ok-soft text-ok' : g >= -3 ? 'bg-warn-soft text-warn' : 'bg-bad-soft text-bad')}>
      {formatDeltaPts(g)}
    </span>
  );
}

/** S-A0: yield by machine / stage / shift / day with the gap vs target. */
export function YieldReportPage() {
  const s = useSession();
  const range = useReportRange('30D');
  const [groupBy, setGroupBy] = useState<YieldGroupBy>('MACHINE');
  const [stage, setStage] = useState('');
  const [machineId, setMachineId] = useState('');
  const [shift, setShift] = useState<'' | ShiftCode>('');
  const f = { ...range.range, groupBy, stage: stage || undefined, machineId: machineId || undefined, shift: shift || undefined };
  const { data, error, loading } = useApi(() => api.reports.yield(f), [range.range.from, range.range.to, groupBy, stage, machineId, shift, s?.plant]);

  const groupLabel = GROUPS.find((g) => g.value === groupBy)!.label;
  const columns = useMemo<Column<YieldRow>[]>(() => [
    {
      key: 'label', header: groupLabel, accessor: (r) => (groupBy === 'DAY' ? r.key : r.label), csv: (r) => (groupBy === 'DAY' ? r.key : r.label),
      cell: (r) => <span data-testid="yield-row-label" className="whitespace-nowrap font-medium text-ink">{groupBy === 'DAY' ? formatDate(r.key) : r.label}</span>,
    },
    { key: 'logs', header: 'Logs', align: 'right', accessor: (r) => r.logs },
    { key: 'input', header: 'Input kg', align: 'right', accessor: (r) => r.inputKg, cell: (r) => formatNumber(r.inputKg) },
    { key: 'output', header: 'Output kg', align: 'right', accessor: (r) => r.outputKg, cell: (r) => formatNumber(r.outputKg) },
    { key: 'waste', header: 'Waste kg', align: 'right', accessor: (r) => r.wasteKg, cell: (r) => formatNumber(r.wasteKg) },
    { key: 'yield', header: 'Yield %', align: 'right', accessor: (r) => (r.yieldPct === null ? null : Number(r.yieldPct.toFixed(2))), cell: (r) => <span className="font-semibold text-ink">{formatPct(r.yieldPct)}</span> },
    { key: 'target', header: 'Target %', align: 'right', accessor: (r) => (r.targetPct === null ? null : Number(r.targetPct.toFixed(2))), cell: (r) => formatPct(r.targetPct) },
    { key: 'gap', header: 'Gap pts', align: 'right', accessor: (r) => (r.gapPts === null ? null : Number(r.gapPts.toFixed(2))), cell: (r) => <GapPill gap={r.gapPts} /> },
    { key: 'downtime', header: 'Downtime min', align: 'right', accessor: (r) => r.downtimeMin, cell: (r) => (r.downtimeMin ? formatNumber(r.downtimeMin) : <span className="text-faint">—</span>) },
  ], [groupBy, groupLabel]);

  const rows = data?.rows ?? [];
  const total = data?.total;
  const csv = () => data && exportCsv(`yield-report-${groupBy.toLowerCase()}-${range.range.from}-${range.range.to}`, columns, rows, [
    columns.map((c) => (c.key === 'label' ? 'Total' : (c.accessor(data.total) ?? ''))),
  ]);
  const machineOptions = (data?.machines ?? []).filter((m) => !stage || m.stage === stage);

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Reports" title="Yield report" subtitle="Weighted yield (Σ output ÷ Σ input) against each line's target. Group, filter, export or print."
        actions={<ReportActions onCsv={csv} disabled={!rows.length} />} />
      <PrintHeading title={`Yield report · by ${groupLabel.toLowerCase()}`} range={range.range} />

      <FilterBar>
        <RangeBar ctl={range} />
        <FilterField label="Group by" htmlFor="yr-group">
          <Select id="yr-group" className="h-9 w-32 text-[13px]" value={groupBy} onChange={(e) => setGroupBy(e.target.value as YieldGroupBy)} options={GROUPS} />
        </FilterField>
        <FilterField label="Stage" htmlFor="yr-stage">
          <Select id="yr-stage" className="h-9 w-40 text-[13px]" value={stage} placeholder="All stages" options={data?.stages ?? []}
            onChange={(e) => { setStage(e.target.value); setMachineId(''); }} />
        </FilterField>
        <FilterField label="Machine" htmlFor="yr-machine">
          <Select id="yr-machine" className="h-9 w-44 text-[13px]" value={machineId} placeholder="All machines" options={machineOptions} onChange={(e) => setMachineId(e.target.value)} />
        </FilterField>
        <FilterField label="Shift" htmlFor="yr-shift">
          <Select id="yr-shift" className="h-9 w-28 text-[13px]" value={shift} placeholder="All" options={['A', 'B', 'C'].map((x) => ({ value: x, label: `Shift ${x}` }))}
            onChange={(e) => setShift(e.target.value as '' | ShiftCode)} />
        </FilterField>
      </FilterBar>

      {error ? <ErrorState message={error.message} /> : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatTile label="Overall yield" icon={<Gauge />} tone={total?.gapPts !== null && total?.gapPts !== undefined && total.gapPts < 0 ? 'warn' : 'ok'}
              value={loading ? <Skeleton className="h-7 w-24" /> : formatPct(total?.yieldPct)}
              sub={total?.targetPct != null ? <>Target {formatPct(total.targetPct)} · <GapPill gap={total.gapPts} /></> : 'No target in view'} />
            <StatTile label="Input processed" icon={<Weight />} value={formatMT(total?.inputKg ?? 0)} sub={`${formatNumber(total?.logs ?? 0)} shift logs`} />
            <StatTile label="Good output" icon={<PackageCheck />} value={formatMT(total?.outputKg ?? 0)} sub={`Waste ${formatMT(total?.wasteKg ?? 0)}`} tone="info" />
            <StatTile label={`${groupLabel}s below target`} icon={<TrendingDown />} tone={(data?.belowTarget ?? 0) > 0 ? 'bad' : 'ok'}
              value={`${data?.belowTarget ?? 0} / ${rows.length}`} sub={<span className="inline-flex items-center gap-1"><Target className="size-3.5" />Gap measured in yield points</span>} />
          </div>

          <Card className="animate-enter">
            <CardHeader icon={<Activity />} title={`Gap vs target by ${groupLabel.toLowerCase()}`} subtitle="Yield points above or below the input-weighted target"
              actions={<div className="hidden items-center gap-3 sm:flex"><LegendDot color={ABOVE} label="At / above target" /><LegendDot color={BELOW} label="Below target" /></div>} />
            <CardBody>
              {loading ? <Skeleton className="h-56" /> : <GapChart rows={rows} groupBy={groupBy} />}
            </CardBody>
          </Card>

          <DataTable data={rows} columns={columns} rowKey={(r) => r.key} loading={loading} searchable={false} pageSize={200}
            emptyMessage="No shift logs in this range. Widen the dates or clear a filter." emptyIcon={<Activity />}
            footer={total && <TotalsRow columns={columns} cells={{
              label: 'Total', logs: formatNumber(total.logs), input: formatNumber(total.inputKg), output: formatNumber(total.outputKg), waste: formatNumber(total.wasteKg),
              yield: formatPct(total.yieldPct), target: formatPct(total.targetPct), gap: <GapPill gap={total.gapPts} />, downtime: formatNumber(total.downtimeMin),
            }} />} />
        </>
      )}
    </div>
  );
}

function GapChart({ rows, groupBy }: { rows: YieldRow[]; groupBy: YieldGroupBy }) {
  const [ref, width] = useChartWidth(720);
  const data = rows.filter((r) => r.gapPts !== null).map((r) => ({ ...r, name: groupBy === 'DAY' ? formatDate(r.key).slice(0, 6) : r.label, gap: Number(r.gapPts!.toFixed(2)) }));
  if (!data.length) return <div className="grid h-40 place-items-center text-[13px] text-muted">No yield data to chart.</div>;
  const fmt = (v: unknown) => { const r = Math.round(Number(v) * 10) / 10 || 0; return `${r > 0 ? '+' : r < 0 ? '−' : '±'}${Math.abs(r).toFixed(1)}`; };
  const cells = data.map((d) => <Cell key={d.key} fill={Math.round(d.gap * 10) >= 0 ? ABOVE : BELOW} />);
  const tip = <Tooltip cursor={{ fill: 'rgb(15 118 110 / 0.05)' }} content={(p: TooltipContentProps<ValueType, NameType>) => <GapTip {...p} />} />;
  if (groupBy !== 'DAY') {
    // Categories (machines / stages / shifts) read best as horizontal bars: long names never collide.
    const ext = Math.ceil(Math.max(1, ...data.map((d) => Math.abs(d.gap))) * 1.15);
    const ticks = [-ext, -ext / 2, 0, ext / 2, ext];
    return (
      <div ref={ref} className="w-full" data-testid="yield-chart">
        <BarChart width={width} height={Math.max(120, data.length * 30 + 24)} data={data} layout="vertical" margin={{ top: 4, right: 40, bottom: 4, left: 4 }} barCategoryGap={8}>
          <XAxis type="number" domain={[-ext, ext]} ticks={ticks} tick={axisTick} tickLine={false} axisLine={false} tickFormatter={(v: number) => fmt(v)} />
          <YAxis type="category" dataKey="name" width={170} tick={{ ...axisTick, fill: INK, fontSize: 12 }} tickLine={false} axisLine={false} />
          <ReferenceLine x={0} stroke={INK} strokeOpacity={0.5} />
          {tip}
          <Bar dataKey="gap" radius={4} maxBarSize={18} isAnimationActive={false}>
            {cells}
            <LabelList dataKey="gap" content={(p) => {
              const x = Number(p.x), w = Number(p.width), y = Number(p.y), h = Number(p.height), v = Number(p.value);
              const neg = v < 0;
              return <text x={neg ? Math.min(x, x + w) - 6 : Math.max(x, x + w) + 6} y={y + h / 2} dy={4} textAnchor={neg ? 'end' : 'start'} fontSize={11} fontWeight={600} fill={INK}>{fmt(v)}</text>;
            }} />
          </Bar>
        </BarChart>
      </div>
    );
  }
  return (
    <div ref={ref} className="w-full" data-testid="yield-chart">
      <BarChart width={width} height={240} data={data} margin={{ top: 18, right: 8, bottom: 4, left: 0 }} barCategoryGap="28%">
        <XAxis dataKey="name" tick={axisTick} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={16} />
        <YAxis tick={axisTick} tickLine={false} axisLine={false} width={44} tickFormatter={(v: number) => fmt(v)} />
        <ReferenceLine y={0} stroke={INK} strokeOpacity={0.5} />
        {tip}
        <Bar dataKey="gap" radius={4} maxBarSize={36} isAnimationActive={false}>
          {cells}
          {data.length <= 12 && <LabelList dataKey="gap" position="top" formatter={fmt} style={{ fontSize: 11, fill: INK, fontWeight: 600 }} />}
        </Bar>
      </BarChart>
    </div>
  );
}

function GapTip({ active, payload }: TooltipContentProps<ValueType, NameType>) {
  if (!active || !payload?.length) return null;
  const r = payload[0].payload as YieldRow & { name: string };
  return (
    <ChartTooltipBox title={r.label}>
      <div>Yield {formatPct(r.yieldPct)} · target {formatPct(r.targetPct)}</div>
      <div>Gap {formatDeltaPts(r.gapPts)}</div>
      <div className="text-muted">{formatNumber(r.inputKg)} kg in → {formatNumber(r.outputKg)} kg out</div>
    </ChartTooltipBox>
  );
}

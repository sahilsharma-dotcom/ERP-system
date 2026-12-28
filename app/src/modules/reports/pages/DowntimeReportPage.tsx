import { useState } from 'react';
import { Bar, BarChart, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts';
import type { NameType, ValueType } from 'recharts/types/component/DefaultTooltipContent';
import { AlarmClockOff, Factory, ListOrdered, TimerOff, Wrench } from 'lucide-react';
import { api, useApi, useSession } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { EmptyState, ErrorState } from '@/components/EmptyState';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/misc';
import { formatNumber } from '@/lib/format';
import { formatDuration } from '@/lib/time';
import { DOWNTIME_REASONS, type DowntimeReason } from '@/types';
import { toCsv } from '../logic';
import type { DowntimeReportResult } from '../service';
import {
  ChartTooltipBox, FilterBar, FilterField, INK, LegendDot, PrintHeading, RangeBar, ReportActions, SERIES, StatTile, axisTick, useChartWidth, useReportRange,
} from '../components/ReportKit';

/** Colour follows the reason (fixed order in DOWNTIME_REASONS), never its rank. */
const reasonColor = (r: DowntimeReason) => SERIES[DOWNTIME_REASONS.indexOf(r) % SERIES.length];

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** S-A3: downtime pivot, machine × reason in minutes with totals and percentages. */
export function DowntimeReportPage() {
  const s = useSession();
  const range = useReportRange('30D');
  const [stage, setStage] = useState('');
  const { data, error, loading } = useApi(() => api.reports.downtime({ ...range.range, stage: stage || undefined }), [range.range.from, range.range.to, stage, s?.plant]);

  const csv = () => {
    if (!data || data.isEmpty) return;
    const header = ['Machine', ...data.reasons.map((r) => r.reason), 'Total min', '% of total'];
    const lines = data.machines.map((m) => [m.name, ...data.reasons.map((r) => m.cells[r.reason] ?? 0), m.total, m.pct]);
    lines.push(['Total', ...data.reasons.map((r) => r.total), data.grandTotal, 100]);
    lines.push(['% of total', ...data.reasons.map((r) => r.pct), 100, '']);
    download(`downtime-${range.range.from}-${range.range.to}`, toCsv(header, lines));
  };

  const top = data?.reasons.slice().sort((a, b) => b.total - a.total)[0];
  const worst = data?.machines[0];

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Reports" title="Downtime report" subtitle="Minutes lost by machine and reason, so maintenance can be prioritised."
        actions={<ReportActions onCsv={csv} disabled={!data || data.isEmpty} />} />
      <PrintHeading title="Downtime report · machine × reason" range={range.range} />

      <FilterBar>
        <RangeBar ctl={range} />
        <FilterField label="Stage" htmlFor="dt-stage">
          <Select id="dt-stage" className="h-9 w-44 text-[13px]" value={stage} placeholder="All stages" options={data?.stageOptions ?? []} onChange={(e) => setStage(e.target.value)} />
        </FilterField>
      </FilterBar>

      {error ? <ErrorState message={error.message} /> : loading || !data ? <Skeleton className="h-64" /> : data.isEmpty ? (
        <div className="card">
          <EmptyState icon={<AlarmClockOff />} title="No downtime in this range" message="No downtime was recorded on any shift log for these dates. Widen the range or clear the stage filter." />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatTile label="Downtime" icon={<TimerOff />} tone="warn" value={formatDuration(data.grandTotal)} sub={`${formatNumber(data.grandTotal)} min across ${data.logs} shift logs`} />
            <StatTile label="Stoppages" icon={<ListOrdered />} tone="info" value={formatNumber(data.events)} sub={`Avg ${Math.round(data.grandTotal / Math.max(1, data.events))} min per stop`} />
            <StatTile label="Top reason" icon={<Wrench />} tone="violet" value={<span className="text-[20px]">{top?.reason}</span>} sub={top && `${formatDuration(top.total)} · ${top.pct.toFixed(1)}% of downtime`} />
            <StatTile label="Most affected" icon={<Factory />} tone="bad" value={<span className="text-[20px]">{worst?.name}</span>} sub={worst && `${formatDuration(worst.total)} · ${worst.pct.toFixed(1)}%`} />
          </div>

          <Card className="animate-enter">
            <CardHeader icon={<TimerOff />} title="Minutes lost by machine" subtitle="Stacked by reason"
              actions={<div className="hidden max-w-[520px] flex-wrap justify-end gap-x-3 gap-y-1 lg:flex">{data.reasons.map((r) => <LegendDot key={r.reason} color={reasonColor(r.reason)} label={r.reason} />)}</div>} />
            <CardBody>
              <div className="mb-3 flex flex-wrap gap-x-3 gap-y-1 lg:hidden">{data.reasons.map((r) => <LegendDot key={r.reason} color={reasonColor(r.reason)} label={r.reason} />)}</div>
              <MachineChart data={data} />
            </CardBody>
          </Card>

          <Pivot data={data} />
        </>
      )}
    </div>
  );
}

function Pivot({ data }: { data: DowntimeReportResult }) {
  const max = Math.max(...data.machines.flatMap((m) => Object.values(m.cells) as number[]));
  const heat = (v: number) => (v > 0 ? { background: `rgb(13 148 136 / ${(0.06 + 0.3 * (v / max)).toFixed(3)})` } : undefined);
  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
        <div>
          <h3 className="text-[15px] font-semibold">Machine × reason (minutes)</h3>
          <p className="text-[12.5px] text-muted">Cell shade grows with minutes lost</p>
        </div>
      </div>
      <div className="scrollbar-thin overflow-x-auto">
        <table data-testid="downtime-pivot" className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-line bg-canvas/60 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted">
              <th scope="col" className="px-4 py-2.5 text-left">Machine</th>
              {data.reasons.map((r) => (
                <th key={r.reason} scope="col" className="whitespace-nowrap px-3 py-2.5 text-right">
                  <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-[3px]" style={{ background: reasonColor(r.reason) }} />{r.reason}</span>
                </th>
              ))}
              <th scope="col" className="px-3 py-2.5 text-right">Total</th>
              <th scope="col" className="px-4 py-2.5 text-right">%</th>
            </tr>
          </thead>
          <tbody>
            {data.machines.map((m) => (
              <tr key={m.id} className="border-b border-line/70">
                <th scope="row" className="whitespace-nowrap px-4 py-2.5 text-left font-medium text-ink">{m.name}</th>
                {data.reasons.map((r) => {
                  const v = m.cells[r.reason] ?? 0;
                  return <td key={r.reason} className="num px-3 py-2.5 text-right text-ink-2" style={heat(v)}>{v ? formatNumber(v) : <span className="text-faint">·</span>}</td>;
                })}
                <td className="num px-3 py-2.5 text-right font-semibold text-ink">{formatNumber(m.total)}</td>
                <td className="num px-4 py-2.5 text-right text-ink-2">{m.pct.toFixed(1)}%</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t border-line-strong bg-canvas/60 font-semibold text-ink">
            <tr>
              <th scope="row" className="px-4 py-2.5 text-left">Total</th>
              {data.reasons.map((r) => <td key={r.reason} className="num px-3 py-2.5 text-right">{formatNumber(r.total)}</td>)}
              <td data-testid="pivot-grand" className="num px-3 py-2.5 text-right">{formatNumber(data.grandTotal)}</td>
              <td className="num px-4 py-2.5 text-right">100.0%</td>
            </tr>
            <tr className="text-[12px] font-medium text-muted">
              <th scope="row" className="px-4 pb-2.5 text-left font-medium">% of total</th>
              {data.reasons.map((r) => <td key={r.reason} className="num px-3 pb-2.5 text-right">{r.pct.toFixed(1)}%</td>)}
              <td className="num px-3 pb-2.5 text-right">100.0%</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

function MachineChart({ data }: { data: DowntimeReportResult }) {
  const [ref, width] = useChartWidth(720);
  const rows = data.machines.map((m) => ({ name: m.name, total: m.total, ...m.cells }));
  return (
    <div ref={ref} className="w-full" data-testid="downtime-chart">
      <BarChart width={width} height={Math.max(140, rows.length * 40 + 16)} data={rows} layout="vertical" margin={{ top: 4, right: 24, bottom: 4, left: 4 }} barCategoryGap={10}>
        <XAxis type="number" tick={axisTick} tickLine={false} axisLine={false} tickFormatter={(v: number) => `${v}m`} />
        <YAxis type="category" dataKey="name" width={130} tick={{ ...axisTick, fill: INK, fontSize: 12 }} tickLine={false} axisLine={false} />
        <Tooltip cursor={{ fill: 'rgb(15 118 110 / 0.05)' }} content={(p: TooltipContentProps<ValueType, NameType>) => <MTip {...p} />} />
        {data.reasons.map((r, i) => (
          <Bar key={r.reason} dataKey={r.reason} stackId="m" fill={reasonColor(r.reason)} maxBarSize={22} isAnimationActive={false} stroke="#fff" strokeWidth={2}
            radius={i === data.reasons.length - 1 ? [0, 4, 4, 0] : undefined} />
        ))}
      </BarChart>
    </div>
  );
}

function MTip({ active, payload }: TooltipContentProps<ValueType, NameType>) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload as { name: string; total: number } & Partial<Record<DowntimeReason, number>>;
  return (
    <ChartTooltipBox title={`${row.name} · ${formatDuration(row.total)}`}>
      {DOWNTIME_REASONS.filter((r) => row[r]).map((r) => (
        <div key={r} className="flex items-center gap-1.5"><span className="size-2 rounded-sm" style={{ background: reasonColor(r) }} />{r}: {row[r]} min</div>
      ))}
    </ChartTooltipBox>
  );
}

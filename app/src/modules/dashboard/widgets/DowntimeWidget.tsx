import { useState } from 'react';
import { Bar, BarChart, LabelList, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts';
import type { NameType, ValueType } from 'recharts/types/component/DefaultTooltipContent';
import { TimerOff } from 'lucide-react';
import { api, useApi, useSession } from '@/api';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/misc';
import { EmptyState } from '@/components/EmptyState';
import { formatDuration } from '@/lib/time';
import type { ReasonTotal } from '../logic';
import { axisTick, INK, SERIES } from './chartTheme';
import { useWidth } from './useWidth';

/** S-55: downtime minutes by reason over the last 7 days, filterable by stage. */
export function DowntimeWidget() {
  const s = useSession();
  const [stage, setStage] = useState('');
  const { data } = useApi(() => api.dashboard.downtime(stage || undefined), [stage, s?.plant]);
  const [ref, width] = useWidth<HTMLDivElement>(560);
  const rows = data?.rows ?? [];
  const height = Math.max(140, rows.length * 40 + 16);

  return (
    <Card data-testid="widget-downtime" className="animate-enter">
      <CardHeader icon={<TimerOff />} title="Downtime reasons · last 7 days"
        subtitle={data ? `${formatDuration(data.totalMin)} lost in total` : 'Minutes lost by reason'}
        actions={data && (
          <div className="flex items-center gap-2">
            <label htmlFor="dt-stage" className="text-[12.5px] font-medium text-muted">Stage</label>
            <Select id="dt-stage" className="h-9 w-44 text-[13px]" value={stage} placeholder="All stages" onChange={(e) => setStage(e.target.value)}
              options={data.stages.map((x) => ({ value: x.id, label: x.name }))} />
          </div>
        )} />
      <CardBody>
        {!data ? <Skeleton className="h-40" /> : !rows.length ? (
          <EmptyState icon={<TimerOff />} title="No downtime logged" message="No downtime was recorded in the last 7 days for this selection." />
        ) : (
          <>
            <div ref={ref} className="w-full" data-testid="downtime-chart">
              <BarChart width={width} height={height} data={rows} layout="vertical" margin={{ top: 4, right: 72, bottom: 4, left: 4 }} barCategoryGap={10}>
                <XAxis type="number" hide domain={[0, 'dataMax']} />
                <YAxis type="category" dataKey="reason" width={150} tick={{ ...axisTick, fill: INK, fontSize: 12 }} tickLine={false} axisLine={false} />
                <Tooltip cursor={{ fill: 'rgb(15 118 110 / 0.05)' }} content={(p: TooltipContentProps<ValueType, NameType>) => <DtTooltip {...p} />} />
                <Bar dataKey="minutes" fill={SERIES[0]} radius={[0, 4, 4, 0]} maxBarSize={22} isAnimationActive={false}>
                  <LabelList dataKey="minutes" position="right" formatter={(v: unknown) => `${v} min`} style={{ fontSize: 11.5, fill: INK, fontWeight: 600, whiteSpace: "nowrap" }} />
                </Bar>
              </BarChart>
            </div>
            <table className="sr-only" data-testid="downtime-table">
              <caption>Downtime minutes by reason</caption>
              <thead><tr><th>Reason</th><th>Minutes</th><th>Events</th></tr></thead>
              <tbody>{rows.map((r) => <tr key={r.reason}><td>{r.reason}</td><td>{r.minutes}</td><td>{r.events}</td></tr>)}</tbody>
            </table>
          </>
        )}
      </CardBody>
    </Card>
  );
}

function DtTooltip({ active, payload }: TooltipContentProps<ValueType, NameType>) {
  if (!active || !payload?.length) return null;
  const r = payload[0].payload as ReasonTotal;
  return (
    <div className="rounded-xl border border-line bg-surface/95 px-3 py-2 shadow-[var(--shadow-pop)] backdrop-blur">
      <div className="text-[12px] font-semibold text-ink">{r.reason}</div>
      <div className="num text-[12px] text-ink-2">{r.minutes} min · {r.events} {r.events === 1 ? 'stop' : 'stops'}</div>
    </div>
  );
}

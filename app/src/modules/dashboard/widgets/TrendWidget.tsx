import { useMemo, useState } from 'react';
import { CartesianGrid, Line, LineChart, ReferenceLine, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts';
import type { NameType, ValueType } from 'recharts/types/component/DefaultTooltipContent';
import { LineChart as LineIcon } from 'lucide-react';
import { api, useApi, useSession } from '@/api';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/misc';
import { EmptyState } from '@/components/EmptyState';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { axisTick, GRID, MUTED, SERIES, TARGET } from './chartTheme';
import { useWidth } from './useWidth';

const short = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleString('en-IN', { day: '2-digit', month: 'short', timeZone: 'UTC' });

/** S-52: 30-day daily yield per line of a stage against its target. */
export function TrendWidget() {
  const s = useSession();
  const [stage, setStage] = useState<string>('');
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const { data } = useApi(() => api.dashboard.trend(stage || undefined), [stage, s?.plant]);
  const [ref, width] = useWidth<HTMLDivElement>();

  const rows = useMemo(() => (data ? data.dates.map((d, i) => {
    const r: Record<string, number | string | null> = { date: d, label: short(d) };
    for (const x of data.series) r[x.machineId] = x.points[i];
    return r;
  }) : []), [data]);

  const domain = useMemo((): [number, number] => {
    const vals = (data?.series ?? []).filter((x) => !hidden.has(x.machineId)).flatMap((x) => x.points).filter((v): v is number => v !== null);
    if (data?.target != null) vals.push(data.target);
    if (!vals.length) return [0, 100];
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    const pad = Math.max(1, (hi - lo) * 0.25);
    let step = Math.max(1, Math.ceil((hi - lo + 2 * pad) / 4));
    let a = Math.max(0, Math.floor((lo - pad) / step) * step);
    while (a + step * 4 < hi + pad / 2) {
      step += 1;
      a = Math.max(0, Math.floor((lo - pad) / step) * step);
    }
    return [a, a + step * 4];
  }, [data, hidden]);

  const toggle = (id: string) => setHidden((h) => {
    const n = new Set(h);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  });
  const hasPoints = data?.series.some((x) => x.points.some((p) => p !== null));
  const color = (i: number) => SERIES[i % SERIES.length];

  return (
    <Card data-testid="widget-trend" className="animate-enter">
      <CardHeader icon={<LineIcon />} title="Yield trend · 30 days" subtitle="Daily yield per line against the stage target"
        actions={data && (
          <div className="flex items-center gap-2">
            <label htmlFor="trend-stage" className="text-[12.5px] font-medium text-muted">Stage</label>
            <Select id="trend-stage" className="h-9 w-44 text-[13px]" value={data.stage} onChange={(e) => { setStage(e.target.value); setHidden(new Set()); }}
              options={data.stages.map((x) => ({ value: x.id, label: x.name }))} />
          </div>
        )} />
      <CardBody>
        {!data ? <Skeleton className="h-64" /> : !hasPoints ? (
          <EmptyState icon={<LineIcon />} title="No logs in the last 30 days" message="Pick another stage, or post shift logs to see the trend." />
        ) : (
          <>
            <div className="mb-2 flex flex-wrap items-center gap-2" aria-label="Legend">
              {data.series.map((x, i) => {
                const off = hidden.has(x.machineId);
                return (
                  <button key={x.machineId} type="button" aria-pressed={!off} data-testid="trend-legend" onClick={() => toggle(x.machineId)}
                    className={cn('inline-flex h-7 items-center gap-2 rounded-full border px-3 text-[12px] font-medium transition',
                      off ? 'border-line bg-surface text-faint line-through' : 'border-line bg-surface text-ink-2 hover:border-line-strong hover:shadow-[var(--shadow-card)]')}>
                    <span className="h-[3px] w-3.5 rounded-full" style={{ background: off ? '#d6dbe4' : color(i) }} />
                    {x.name}
                  </button>
                );
              })}
              {data.target != null && (
                <span className="inline-flex h-7 items-center gap-2 px-2 text-[12px] text-muted">
                  <svg width="16" height="4" aria-hidden><line x1="0" y1="2" x2="16" y2="2" stroke={TARGET} strokeWidth="1.5" strokeDasharray="4 3" /></svg>
                  Target {data.target}%
                </span>
              )}
            </div>
            <div ref={ref} className="w-full" data-testid="trend-chart">
              <LineChart width={width} height={260} data={rows} margin={{ top: 12, right: 16, bottom: 0, left: -8 }}>
                <CartesianGrid stroke={GRID} vertical={false} />
                <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={{ stroke: GRID }} interval="preserveStartEnd" minTickGap={28} />
                <YAxis tick={axisTick} tickLine={false} axisLine={false} width={44} domain={domain} ticks={Array.from({ length: 5 }, (_, i) => domain[0] + ((domain[1] - domain[0]) / 4) * i)} tickFormatter={(v) => `${v}%`} allowDecimals={false} />
                <Tooltip content={(p: TooltipContentProps<ValueType, NameType>) => <TrendTooltip {...p} names={Object.fromEntries(data.series.map((x, i) => [x.machineId, { name: x.name, color: color(i) }]))} target={data.target} />}
                  cursor={{ stroke: '#d6dbe4', strokeWidth: 1 }} />
                {data.target != null && <ReferenceLine y={data.target} stroke={TARGET} strokeDasharray="5 4" strokeWidth={1.5} ifOverflow="extendDomain" />}
                {data.series.map((x, i) => (
                  <Line key={x.machineId} type="monotone" dataKey={x.machineId} name={x.name} stroke={color(i)} strokeWidth={2} dot={false}
                    activeDot={{ r: 4.5, strokeWidth: 2, stroke: '#fff' }} hide={hidden.has(x.machineId)} connectNulls={false} isAnimationActive={false} />
                ))}
              </LineChart>
            </div>
            <table className="sr-only">
              <caption>Daily yield %, {data.stages.find((x) => x.id === data.stage)?.name}</caption>
              <thead><tr><th>Date</th>{data.series.map((x) => <th key={x.machineId}>{x.name}</th>)}</tr></thead>
              <tbody>{data.dates.map((d, i) => <tr key={d}><td>{formatDate(d)}</td>{data.series.map((x) => <td key={x.machineId}>{x.points[i] ?? 'No log'}</td>)}</tr>)}</tbody>
            </table>
          </>
        )}
      </CardBody>
    </Card>
  );
}

function TrendTooltip({ active, payload, names, target }: TooltipContentProps<ValueType, NameType> & { names: Record<string, { name: string; color: string }>; target: number | null }) {
  if (!active || !payload?.length) return null;
  const date = (payload[0].payload as { date: string }).date;
  return (
    <div className="min-w-44 rounded-xl border border-line bg-surface/95 px-3 py-2.5 shadow-[var(--shadow-pop)] backdrop-blur">
      <div className="mb-1.5 text-[12px] font-semibold text-ink">{formatDate(date)}</div>
      <div className="space-y-1">
        {payload.map((p) => {
          const meta = names[String(p.dataKey)];
          const v = p.value as number | null;
          return (
            <div key={String(p.dataKey)} className="flex items-center justify-between gap-4 text-[12px]">
              <span className="inline-flex items-center gap-1.5 text-ink-2"><span className="size-2 rounded-full" style={{ background: meta?.color }} />{meta?.name}</span>
              <span className={cn('num font-semibold', v !== null && target !== null && v < target ? 'text-bad' : 'text-ink')}>{v === null || v === undefined ? '—' : `${v.toFixed(1)}%`}</span>
            </div>
          );
        })}
      </div>
      {target !== null && <div className="mt-1.5 border-t border-line pt-1.5 text-[11px]" style={{ color: MUTED }}>Target {target}%</div>}
    </div>
  );
}

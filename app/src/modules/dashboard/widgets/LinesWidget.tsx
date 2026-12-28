import { useNavigate } from 'react-router-dom';
import { Rows3 } from 'lucide-react';
import { api, useApi, useSession } from '@/api';
import { Card, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/misc';
import { DataTable, type Column } from '@/components/DataTable';
import { bandFor } from '@/components/KpiTile';
import { formatDate, formatDeltaPts, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { LineRow } from '../logic';

const bandText = { GREEN: 'text-ok', AMBER: 'text-warn', RED: 'text-bad' } as const;
const bandBg = { GREEN: 'bg-ok', AMBER: 'bg-warn', RED: 'bg-bad' } as const;

const columns: Column<LineRow>[] = [
  { key: 'machine', header: 'Machine', accessor: (r) => r.machineName, cell: (r) => <span className="font-semibold text-ink">{r.machineName}</span> },
  { key: 'stage', header: 'Stage', accessor: (r) => r.stageName, cell: (r) => <span className="text-muted">{r.stageName}</span> },
  { key: 'input', header: 'Input', align: 'right', accessor: (r) => r.inputKg, cell: (r) => (r.logged ? <span className="num">{formatNumber(r.inputKg)} kg</span> : <Badge tone="neutral">Not logged</Badge>) },
  { key: 'output', header: 'Output', align: 'right', accessor: (r) => r.outputKg, cell: (r) => (r.logged ? <span className="num">{formatNumber(r.outputKg)} kg</span> : <span className="text-faint">—</span>) },
  {
    key: 'yield', header: 'Yield %', align: 'right', accessor: (r) => r.yieldPct,
    cell: (r) => {
      if (r.yieldPct === null) return <span className="text-faint">—</span>;
      const b = bandFor(r.yieldPct, r.target);
      return (
        <span data-band={b} className={cn('num inline-flex items-center gap-1.5 font-semibold', bandText[b])}>
          <span className={cn('size-1.5 rounded-full', bandBg[b])} />{r.yieldPct.toFixed(1)}%
        </span>
      );
    },
  },
  { key: 'target', header: 'Target', align: 'right', accessor: (r) => r.target, cell: (r) => <span className="num text-muted">{r.target}%</span> },
  {
    key: 'gap', header: 'Gap', align: 'right', accessor: (r) => r.gap,
    cell: (r) => (r.gap === null ? <span className="text-faint">—</span> : (
      <Badge tone={r.gap >= 0 ? 'ok' : r.gap >= -3 ? 'warn' : 'bad'} className="num">{formatDeltaPts(r.gap)}</Badge>
    )),
  },
  { key: 'downtime', header: 'Downtime', align: 'right', accessor: (r) => r.downtimeMin, cell: (r) => (r.downtimeMin === null ? <span className="text-faint">—</span> : <span className={cn('num', r.downtimeMin > 0 ? 'text-ink' : 'text-muted')}>{r.downtimeMin} min</span>) },
  { key: 'supervisor', header: 'Supervisor', accessor: (r) => r.supervisor, cell: (r) => r.supervisor ?? <span className="text-faint">—</span> },
];

/** S-53: every machine's performance this shift, worst gap first. */
export function LinesWidget() {
  const s = useSession();
  const nav = useNavigate();
  const { data, loading } = useApi(() => api.dashboard.lines(), [s?.plant]);
  return (
    <Card data-testid="widget-lines" className="animate-enter overflow-hidden">
      <CardHeader icon={<Rows3 />} title="Lines this shift"
        subtitle={data ? `Shift ${data.shift} · ${formatDate(data.shiftDate)} · sorted by gap to target, worst first` : 'Sorted by gap to target, worst first'}
        actions={data && <Badge tone={data.logged === data.rows.length ? 'ok' : 'neutral'} className="num">{data.logged} / {data.rows.length} logged</Badge>} />
      <DataTable<LineRow> data={data?.rows ?? []} columns={columns} rowKey={(r) => r.machineId} loading={loading} pageSize={50} dense
        emptyMessage="No machines configured for this plant." onRowClick={(r) => r.logId && nav(`/production/shift-logs/${r.logId}`)}
        rowClassName={(r) => (r.logged ? undefined : 'opacity-70')} className="border-0 shadow-none rounded-none" />
    </Card>
  );
}

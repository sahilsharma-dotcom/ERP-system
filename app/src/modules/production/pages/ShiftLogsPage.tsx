import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Activity, ClipboardList, Clock3, Plus, TrendingDown, Weight } from 'lucide-react';
import { api, useApi, useSession } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { DataTable, type Column } from '@/components/DataTable';
import { KpiTile } from '@/components/KpiTile';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Segmented } from '@/components/ui/tabs';
import { Switch } from '@/components/ui/misc';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { formatDate, formatNumber } from '@/lib/format';
import { addDays, today } from '@/lib/time';
import type { ShiftCode } from '@/types';
import type { ShiftLogRow } from '../service';
import { YieldPill } from '../components/yield';
import { ShiftLogDetailView } from '../components/ShiftLogDetailView';

type Period = '7' | '30' | 'custom';

/** S-23: browse and filter shift logs. */
export function ShiftLogsPage() {
  const session = useSession();
  const t = today();
  // Deep links from the dashboard (S-51/S-53): ?stage=&from=&to=&shift=
  const [params] = useSearchParams();
  const qFrom = params.get('from');
  const qTo = params.get('to');
  const [period, setPeriod] = useState<Period>(qFrom || qTo ? 'custom' : '30');
  const [from, setFrom] = useState(qFrom ?? addDays(t, -30));
  const [to, setTo] = useState(qTo ?? t);
  const [shift, setShift] = useState<'' | ShiftCode>((params.get('shift') as ShiftCode | null) ?? '');
  const [stage, setStage] = useState(params.get('stage') ?? '');
  const [machineId, setMachineId] = useState('');
  const [below, setBelow] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  const stages = useApi(() => api.masters.stages(), [session?.plant]);
  const machines = useApi(() => api.machines.list(), [session?.plant]);
  const filter = { from, to, shift: shift || undefined, stage: stage || undefined, machineId: machineId || undefined, belowTarget: below || undefined };
  const { data, loading } = useApi(() => api.production.list(filter), [from, to, shift, stage, machineId, below, session?.plant]);
  const rows = useMemo(() => data ?? [], [data]);

  const choosePeriod = (p: Period) => {
    setPeriod(p);
    if (p === '7') { setFrom(addDays(t, -6)); setTo(t); }
    if (p === '30') { setFrom(addDays(t, -30)); setTo(t); }
  };

  const kpi = useMemo(() => {
    const inK = rows.reduce((s, r) => s + r.input.kg, 0);
    const outK = rows.reduce((s, r) => s + r.output.kg, 0);
    return {
      yield: inK > 0 ? (outK / inK) * 100 : null, outK, dt: rows.reduce((s, r) => s + r.downtimeMin, 0),
      below: rows.filter((r) => r.yieldPct < r.targetYield).length,
    };
  }, [rows]);

  const machineOptions = (machines.data ?? []).filter((m) => !stage || m.stage === stage).map((m) => ({ value: m.id, label: m.name }));

  const columns: Column<ShiftLogRow>[] = [
    { key: 'date', header: 'Date', accessor: (r) => `${r.date}|${'ABC'.indexOf(r.shift)}`, cell: (r) => <span className="num whitespace-nowrap">{formatDate(r.date)}</span>, csv: (r) => r.date },
    { key: 'shift', header: 'Shift', accessor: (r) => r.shift, cell: (r) => <span className="inline-grid size-6 place-items-center rounded-md bg-ink/[0.05] text-[12px] font-bold text-ink-2">{r.shift}</span> },
    { key: 'machine', header: 'Machine', accessor: (r) => r.machineName, cell: (r) => <span className="whitespace-nowrap"><span className="font-medium text-ink">{r.machineName}</span><span className="block text-[11.5px] text-muted">{r.stageName}</span></span> },
    { key: 'input', header: 'Input', align: 'right', accessor: (r) => r.input.kg, cell: (r) => formatNumber(r.input.kg) },
    { key: 'output', header: 'Output', align: 'right', accessor: (r) => r.output.kg, cell: (r) => formatNumber(r.output.kg) },
    { key: 'waste', header: 'Waste', align: 'right', accessor: (r) => r.wasteKg, cell: (r) => formatNumber(r.wasteKg) },
    { key: 'yield', header: 'Yield %', align: 'right', accessor: (r) => r.yieldPct, cell: (r) => <YieldPill value={r.yieldPct} band={r.band} data-testid="yield-cell" data-log={r.id} /> },
    { key: 'downtime', header: 'Downtime', align: 'right', accessor: (r) => r.downtimeMin, cell: (r) => (r.downtimeMin ? <span className="text-warn">{r.downtimeMin} min</span> : <span className="text-faint">—</span>) },
    { key: 'supervisor', header: 'Supervisor', accessor: (r) => r.supervisor, cell: (r) => <span className="whitespace-nowrap">{r.supervisor}</span> },
    { key: 'lot', header: 'Lot', accessor: (r) => r.lotNo ?? '', cell: (r) => (r.lotNo ? <span className="whitespace-nowrap font-mono text-[12px] text-ink-2">{r.lotNo}</span> : <span className="text-faint">—</span>) },
  ];

  const canLog = session?.role === 'SS' || session?.role === 'PH';

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Production" title="Shift logs" subtitle="Every logged shift with yield against the machine's target. Click a row for the full record."
        actions={canLog && <Button asChild><Link to="/production/log-shift"><Plus />Log a shift</Link></Button>} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiTile label="Logs in view" value={rows.length} decimals={0} icon={<ClipboardList />} />
        <KpiTile label="Weighted yield" value={kpi.yield} unit="%" icon={<Activity />} hint={<span className="text-muted">output ÷ input</span>} />
        <KpiTile label="Output" value={kpi.outK / 1000} unit="MT" decimals={1} icon={<Weight />} />
        <KpiTile label="Below target" value={kpi.below} decimals={0} icon={<TrendingDown />} band={kpi.below ? 'AMBER' : 'GREEN'} hint={<span className="num text-muted"><Clock3 className="mr-0.5 inline size-3" />{formatNumber(kpi.dt)} min downtime</span>} />
      </div>

      <div className="card flex flex-wrap items-end gap-4 p-4">
        <div className="grid gap-1.5">
          <span className="text-[13px] font-medium text-ink-2">Period</span>
          <Segmented<Period> value={period} onChange={choosePeriod} options={[{ value: '7', label: 'Last 7 days' }, { value: '30', label: 'Last 30 days' }, { value: 'custom', label: 'Custom' }]} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="f-from">From</Label>
          <Input id="f-from" type="date" value={from} max={to} onChange={(e) => { setPeriod('custom'); setFrom(e.target.value); }} className="w-40" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="f-to">To</Label>
          <Input id="f-to" type="date" value={to} min={from} onChange={(e) => { setPeriod('custom'); setTo(e.target.value); }} className="w-40" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="f-shift">Shift</Label>
          <Select id="f-shift" className="w-28" value={shift} onChange={(e) => setShift(e.target.value as ShiftCode | '')} placeholder="All"
            options={[{ value: 'A', label: 'A' }, { value: 'B', label: 'B' }, { value: 'C', label: 'C' }]} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="f-stage">Stage</Label>
          <Select id="f-stage" className="w-48" value={stage} placeholder="All stages" onChange={(e) => { setStage(e.target.value); setMachineId(''); }}
            options={(stages.data ?? []).map((s) => ({ value: s.id, label: s.name }))} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="f-machine">Machine</Label>
          <Select id="f-machine" className="w-52" value={machineId} placeholder="All machines" onChange={(e) => setMachineId(e.target.value)} options={machineOptions} />
        </div>
        <div className="flex h-10 items-center">
          <Switch id="f-below" checked={below} onCheckedChange={setBelow} label="Below target only" />
        </div>
        <span data-testid="log-count" className="num ml-auto self-center text-[13px] font-medium text-muted">{rows.length.toLocaleString('en-IN')} logs</span>
      </div>

      <DataTable data={rows} columns={columns} rowKey={(r) => r.id} loading={loading} pageSize={15} csvName="shift-logs" searchPlaceholder="Search machine, supervisor, lot…"
        onRowClick={(r) => setOpen(r.id)} emptyMessage="No shift logs match these filters" emptyIcon={<ClipboardList />} initialSort={{ key: 'date', desc: true }} />

      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        {open && (
          <DialogContent side="right" title="Shift log" description="Read-only record with its stock movements">
            <ShiftLogDetailView id={open} compact />
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}

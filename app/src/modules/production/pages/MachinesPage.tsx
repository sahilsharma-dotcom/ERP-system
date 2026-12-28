import { useMemo, useState } from 'react';
import { Cog, Factory, Gauge, Lock, Pencil } from 'lucide-react';
import { api, useAction, useApi, useSession } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { StatusChip } from '@/components/StatusChip';
import { KpiTile } from '@/components/KpiTile';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Input, Label } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/misc';
import { formatNumber } from '@/lib/format';
import { notify } from '@/lib/notify';
import type { MachineStatus } from '@/types';
import type { MachineRow } from '../service';
import { StatusDot, targetText } from '../components/yield';

const STATUS_OPTIONS = [
  { value: 'RUNNING', label: 'Running' },
  { value: 'IDLE', label: 'Idle' },
  { value: 'BREAKDOWN', label: 'Breakdown' },
];

function EditMachineDialog({ machine, onClose }: { machine: MachineRow; onClose: () => void }) {
  const [target, setTarget] = useState(String(machine.targetYield));
  const [status, setStatus] = useState<MachineStatus>(machine.status);
  const save = useAction(api.machines.update);
  const submit = async () => {
    const r = await save.run(machine.id, { targetYield: Number(target), status });
    if (r) {
      notify.success('Machine updated', `${machine.name}: target ${targetText(r.targetYield)}`);
      onClose();
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={`Edit ${machine.name}`} description={`${machine.code} · ${machine.stageName}`} size="sm"
        footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={submit} loading={save.pending}>Save</Button></>}>
        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="m-target">Target yield %</Label>
            <Input id="m-target" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} trailing="%" />
            <p className="text-[12.5px] text-muted">0–100, at most one decimal. Yields are coloured against this.</p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="m-status">Status</Label>
            <Select id="m-status" options={STATUS_OPTIONS} value={status} onChange={(e) => setStatus(e.target.value as MachineStatus)} />
          </div>
          {save.error && <p role="alert" className="text-[13px] font-medium text-bad">{save.error.message}</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** S-20: machine master grouped by stage in process order. Only PH edits target and status. */
export function MachinesPage() {
  const session = useSession();
  const canEdit = session?.role === 'PH';
  const { data, loading } = useApi(() => api.machines.list(), [session?.plant]);
  const [editing, setEditing] = useState<MachineRow | null>(null);

  const groups = useMemo(() => {
    const out: { id: string; name: string; order: number; rows: MachineRow[] }[] = [];
    for (const m of data ?? []) {
      let g = out.find((x) => x.id === m.stage);
      if (!g) out.push((g = { id: m.stage, name: m.stageName, order: m.stageOrder, rows: [] }));
      g.rows.push(m);
    }
    return out.sort((a, b) => a.order - b.order);
  }, [data]);

  const all = data ?? [];
  const capacity = all.reduce((s, m) => s + m.capacityKgHr, 0);

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Production · Masters" title="Lines & machines"
        subtitle="Every machine by process stage, with the target yield its shift logs are measured against."
        actions={!canEdit && <span className="inline-flex items-center gap-1.5 rounded-full bg-ink/[0.05] px-3 py-1 text-[12.5px] font-medium text-muted"><Lock className="size-3.5" />Read-only — Plant Head edits targets</span>} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiTile label="Machines" value={all.length} decimals={0} icon={<Factory />} hint={<span className="text-muted">{groups.length} stages</span>} />
        <KpiTile label="Running" value={all.filter((m) => m.status === 'RUNNING').length} decimals={0} icon={<Cog />} band="GREEN" />
        <KpiTile label="Idle / breakdown" value={all.filter((m) => m.status !== 'RUNNING').length} decimals={0} icon={<Cog />} band={all.some((m) => m.status === 'BREAKDOWN') ? 'RED' : 'AMBER'} />
        <KpiTile label="Rated capacity" value={capacity / 1000} unit="MT/hr" decimals={1} icon={<Gauge />} />
      </div>

      {loading && <div className="card space-y-3 p-5">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-10" />)}</div>}

      <div className="grid gap-6">
        {groups.map((g, gi) => (
          <section key={g.id} aria-labelledby={`stage-${g.id}`} className="card animate-enter overflow-hidden" style={{ animationDelay: `${gi * 40}ms` }}>
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
              <div className="flex items-center gap-3">
                <span className="num grid size-8 place-items-center rounded-lg brand-gradient font-display text-[13px] font-bold text-white">{g.order}</span>
                <h2 id={`stage-${g.id}`} className="font-display text-[16px] font-semibold">{g.name}</h2>
              </div>
              <span className="text-[12.5px] text-muted">{g.rows.length} machine{g.rows.length === 1 ? '' : 's'}</span>
            </div>
            <div className="scrollbar-thin overflow-x-auto">
              <table className="w-full border-collapse text-[13.5px]">
                <thead>
                  <tr className="border-b border-line bg-canvas/60 text-[11.5px] uppercase tracking-[0.06em] text-muted">
                    <th scope="col" className="px-5 py-2.5 text-left font-semibold">Code</th>
                    <th scope="col" className="px-4 py-2.5 text-left font-semibold">Name</th>
                    <th scope="col" className="px-4 py-2.5 text-left font-semibold">Stage</th>
                    <th scope="col" className="px-4 py-2.5 text-right font-semibold">Capacity (kg/hr)</th>
                    <th scope="col" className="px-4 py-2.5 text-right font-semibold">Target yield %</th>
                    <th scope="col" className="px-4 py-2.5 text-left font-semibold">Status</th>
                    {canEdit && <th scope="col" className="w-14 px-4 py-2.5"><span className="sr-only">Actions</span></th>}
                  </tr>
                </thead>
                <tbody>
                  {g.rows.map((m) => (
                    <tr key={m.id} data-testid={`machine-row-${m.id}`} className="border-b border-line/70 last:border-0 hover:bg-canvas/50">
                      <td className="px-5 py-3 font-mono text-[12.5px] text-muted">{m.code}</td>
                      <td className="px-4 py-3 font-medium text-ink"><span className="inline-flex items-center gap-2"><StatusDot status={m.status} />{m.name}</span></td>
                      <td className="px-4 py-3 text-ink-2">{m.stageName}</td>
                      <td className="num px-4 py-3 text-right text-ink-2">{formatNumber(m.capacityKgHr)}</td>
                      <td className="num px-4 py-3 text-right font-semibold text-ink">{targetText(m.targetYield)}</td>
                      <td className="px-4 py-3"><StatusChip status={m.status} /></td>
                      {canEdit && (
                        <td className="px-4 py-2 text-right">
                          <Button variant="ghost" size="icon-sm" aria-label={`Edit ${m.name}`} onClick={() => setEditing(m)}><Pencil /></Button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))}
      </div>
      {editing && <EditMachineDialog machine={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownToLine, CheckCircle2, FileText, PackageOpen, Radio, Scale, Truck } from 'lucide-react';
import { api, useApi, useSession } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { EmptyState } from '@/components/EmptyState';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/misc';
import { formatKg, formatTime } from '@/lib/format';
import { notify } from '@/lib/notify';
import { cn } from '@/lib/utils';
import { simulateWeight, validateWeight, WEIGHT_MAX, WEIGHT_MIN } from '../logic';
import { Elapsed } from '../components/bits';
import { useSubmit } from '../components/useSubmit';
import { WEIGH_ROLES } from '../roles';
import type { QueueRow } from '../service';

/** S-11: weighbridge queues — gross, unloading, tare — with inline capture. */
export function WeighbridgePage() {
  const session = useSession();
  const canWeigh = !!session && WEIGH_ROLES.includes(session.role);
  const { data, loading } = useApi(() => api.procurement.weighbridgeQueue(), []);

  return (
    <div>
      <PageHeader eyebrow="Gate & Weighbridge" title="Weighbridge" subtitle="Gross on arrival, tare after unloading — net is calculated automatically."
        actions={!canWeigh && <span className="rounded-full bg-info-soft px-3 py-1 text-[12.5px] font-semibold text-info">View + Mark Unloaded only</span>} />
      {loading || !data ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-64 rounded-2xl" />)}</div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Queue title="Awaiting Gross" icon={<Truck />} tone="info" rows={data.awaitingGross} empty="No trucks waiting at the bridge."
              render={(r) => (canWeigh ? <WeightEntry row={r} kind="gross" /> : <ReadOnlyNote />)} />
            <Queue title="Unloading" icon={<PackageOpen />} tone="brand" rows={data.unloading} empty="Nothing being unloaded."
              render={(r) => <UnloadAction row={r} />} />
            <Queue title="Awaiting Tare" icon={<ArrowDownToLine />} tone="violet" rows={data.awaitingTare} empty="No empty trucks waiting."
              render={(r) => (canWeigh ? <WeightEntry row={r} kind="tare" /> : <ReadOnlyNote />)} />
          </div>
          <section className="card mt-6 overflow-hidden" aria-label="Weighed today">
            <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
              <div className="flex items-center gap-2.5"><CheckCircle2 className="size-4 text-ok" /><h3 className="text-[15px] font-semibold">Weighed today</h3></div>
              <span className="num text-[12.5px] text-muted">{data.completedToday.length} trucks</span>
            </div>
            {data.completedToday.length === 0 ? <EmptyState className="py-8" icon={<Scale />} message="Completed weighments appear here with their slip." /> : (
              <div className="divide-y divide-line">
                {data.completedToday.map((r) => (
                  <div key={r.id} className="grid grid-cols-2 items-center gap-3 px-5 py-3 text-[13.5px] sm:grid-cols-[1.2fr_1.6fr_repeat(3,1fr)_auto]">
                    <span className="font-mono font-bold text-ink">{r.vehicleNo}</span>
                    <span className="truncate text-muted">{r.dealerName}</span>
                    <span className="num text-right text-ink-2">G {formatKg(r.gross)}</span>
                    <span className="num text-right text-ink-2">T {formatKg(r.tare)}</span>
                    <span className="num text-right font-semibold text-ink">N {formatKg(r.net)}</span>
                    <Button asChild variant="ghost" size="sm"><Link to={`/gate/weigh-slip/${r.id}`}><FileText /> Weigh slip</Link></Button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

const TONES = { info: 'bg-info-soft text-info', brand: 'bg-brand-soft text-brand', violet: 'bg-violet-soft text-violet' };

function Queue({ title, icon, tone, rows, empty, render }: { title: string; icon: ReactNode; tone: keyof typeof TONES; rows: QueueRow[]; empty: string; render: (r: QueueRow) => ReactNode }) {
  return (
    <section aria-label={title} className="card flex flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <div className={cn('grid size-8 place-items-center rounded-lg [&_svg]:size-4', TONES[tone])}>{icon}</div>
          <h3 className="text-[15px] font-semibold">{title}</h3>
        </div>
        <span data-testid="queue-count" className="num rounded-full bg-ink/[0.06] px-2.5 py-0.5 text-[13px] font-bold text-ink">{rows.length}</span>
      </div>
      {rows.length === 0 ? <EmptyState className="py-10" icon={icon} message={empty} /> : (
        <ul className="flex flex-col gap-3 p-3">
          {rows.map((r) => (
            <li key={r.id} data-testid="queue-row" className="rounded-2xl border border-line bg-surface p-3.5 shadow-[var(--shadow-card)]">
              <div className="mb-3 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-mono text-[16px] font-bold tracking-wide text-ink">{r.vehicleNo}</div>
                  <div className="truncate text-[12.5px] text-muted">{r.dealerName}</div>
                </div>
                <div className="text-right text-[12px] text-muted">
                  <div>IN {formatTime(r.inAt)}</div>
                  <div className="font-semibold text-ink-2"><Elapsed since={r.statusAt} /></div>
                </div>
              </div>
              {render(r)}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const ReadOnlyNote = () => <p className="rounded-xl bg-canvas px-3 py-2 text-[12.5px] text-muted">Weighing is done by the weighbridge operator.</p>;

function UnloadAction({ row }: { row: QueueRow }) {
  const s = useSubmit();
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="num text-[13px] text-ink-2">Gross <b className="text-ink">{formatKg(row.gross)}</b></span>
      <Button size="sm" variant="soft" loading={s.pending} aria-label={`Mark Unloaded ${row.vehicleNo}`}
        onClick={async () => {
          const res = await s.submit(() => api.procurement.markUnloaded(row.id));
          if (res.ok) notify.success(`${row.vehicleNo} unloaded`, 'Send the empty truck back to the bridge for tare');
          else notify.error(res.error);
        }}>
        <PackageOpen /> Mark Unloaded
      </Button>
    </div>
  );
}

function WeightEntry({ row, kind }: { row: QueueRow; kind: 'gross' | 'tare' }) {
  const [value, setValue] = useState('');
  const s = useSubmit();
  const kg = value === '' ? undefined : Number(value);
  let error: string | undefined;
  if (kg !== undefined) {
    try {
      validateWeight(kg, kind === 'gross' ? 'Gross' : 'Tare');
      if (kind === 'tare' && row.gross !== undefined && kg >= row.gross) error = `Tare must be less than gross (${formatKg(row.gross)})`;
    } catch (e) {
      error = (e as Error).message;
    }
  }
  const net = kind === 'tare' && kg !== undefined && row.gross !== undefined && !error ? row.gross - kg : undefined;
  const label = kind === 'gross' ? 'Gross' : 'Tare';

  const save = async () => {
    if (kg === undefined || error) return;
    const res = await s.submit(() => (kind === 'gross' ? api.procurement.recordGross(row.id, kg) : api.procurement.recordTare(row.id, kg)));
    if (res.ok) notify.success(`${label} recorded · ${row.vehicleNo}`, kind === 'gross' ? `Slip ${res.value.weighSlipNo}` : `Net ${formatKg(res.value.net)}`);
    else notify.error(res.error);
  };

  return (
    <div className="flex flex-col gap-2">
      {kind === 'tare' && <div className="num text-[12.5px] text-muted">Gross {formatKg(row.gross)}</div>}
      <div className="flex gap-2">
        <Input aria-label={`${label} weight ${row.vehicleNo}`} inputMode="numeric" placeholder={`${label} kg`} value={value} trailing="kg"
          onChange={(e) => setValue(e.target.value.replace(/[^\d.-]/g, ''))} aria-invalid={!!error || undefined} min={WEIGHT_MIN} max={WEIGHT_MAX}
          className="num h-11 text-[16px] font-semibold" />
        <Button variant="secondary" size="icon" className="size-11 shrink-0" aria-label="Capture from weighbridge" title="Capture from weighbridge"
          onClick={() => setValue(String(simulateWeight(kind, row.gross)))}><Radio /></Button>
      </div>
      {error && <p role="alert" className="text-[12.5px] font-medium text-bad">{error}</p>}
      {net !== undefined && <div className="num flex items-center justify-between rounded-xl bg-ok-soft px-3 py-2 text-[13px] font-semibold text-ok"><span>Net</span><span>{formatKg(net)}</span></div>}
      <Button onClick={() => void save()} disabled={kg === undefined || !!error} loading={s.pending}><Scale /> Record {label.toLowerCase()}</Button>
    </div>
  );
}

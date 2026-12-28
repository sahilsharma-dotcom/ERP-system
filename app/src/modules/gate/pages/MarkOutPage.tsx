import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Clock, DoorOpen, Hourglass, LogOut, Printer, ShieldCheck, XCircle } from 'lucide-react';
import { api, useAction, useApi } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { MobileActionButton } from '@/components/MobileActionButton';
import { StatusChip } from '@/components/StatusChip';
import { ErrorState } from '@/components/EmptyState';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/misc';
import { formatDateTime, formatTime } from '@/lib/format';
import { notify } from '@/lib/notify';
import { cn } from '@/lib/utils';
import { DocLink, Elapsed, TypeBadge, typeBar } from '../components/bits';
import type { CheckItem, ExitChecklist } from '../service';

/** S-81: Mark a vehicle OUT after the pass-type checklist is complete. */
export function MarkOutPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const [sealNo, setSealNo] = useState('');
  const [vehicleNo, setVehicleNo] = useState('');
  const { data, error, loading } = useApi(() => api.gate.pass(id, { sealNo: sealNo || undefined }), [id, sealNo]);
  const out = useAction(api.gate.markOut);

  if (error && !data) return <div className="mx-auto max-w-xl"><ErrorState message={error.message} /></div>;
  if (loading || !data) return <div className="mx-auto flex max-w-xl flex-col gap-3"><Skeleton className="h-10 w-48" /><Skeleton className="h-40 rounded-3xl" /><Skeleton className="h-56 rounded-2xl" /></div>;

  const { pass: gp, card, checklist: c } = data;
  const done = c.kind === 'DONE';
  const awaiting = c.reason === 'Awaiting approval';
  const label = c.canExit ? 'Mark OUT' : awaiting ? 'Awaiting approval' : 'Mark OUT';

  const submit = async () => {
    const r = await out.run(id, { sealNo: sealNo || undefined, vehicleNo: vehicleNo || undefined });
    if (r) {
      notify.success(`${r.vehicleNo ?? r.passNo} marked OUT`, `${r.passNo} · ${formatTime(r.outAt)}`);
      nav(r.type === 'RETURNABLE' ? `/gate/returnable/${r.id}` : '/gate');
    }
  };

  return (
    <div className="mx-auto w-full max-w-xl">
      <PageHeader eyebrow="Gate · Mark OUT" title={card.vehicleNo ?? gp.passNo} breadcrumbs={[{ label: 'Gate', to: '/gate' }, { label: gp.passNo }]}
        actions={<Link to={`/gate/passes/${gp.id}/print`} className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line-strong bg-surface px-3 text-[13px] font-medium text-ink-2 shadow-[var(--shadow-card)]"><Printer className="size-4" />Pass</Link>} />

      <section className="card mb-5 overflow-hidden animate-enter">
        <div className={cn('h-1.5', typeBar(gp.type))} />
        <div className="flex flex-col gap-3 p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2"><TypeBadge type={gp.type} /><span className="num text-[13px] text-muted">{gp.passNo}</span></div>
              <div className="mt-1.5 truncate text-[15px] font-semibold text-ink">{data.partyName}</div>
              {card.materialType && <div className="truncate text-[13px] text-muted">{card.materialType}</div>}
            </div>
            <StatusChip status={gp.status} />
          </div>
          {card.docs.length > 0 && <div className="flex flex-wrap gap-x-4 gap-y-1">{card.docs.map((d) => <DocLink key={d.kind + d.id} doc={d} />)}</div>}
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-ink-2">
            {gp.inAt && <span>IN <span className="num font-semibold text-ink">{formatDateTime(gp.inAt)}</span></span>}
            {!done && <span className="inline-flex items-center gap-1"><Clock className="size-3.5 text-faint" /><Elapsed since={gp.inAt ?? gp.createdAt} className="font-semibold text-ink" /></span>}
            {gp.outAt && <span>OUT <span className="num font-semibold text-ink">{formatDateTime(gp.outAt)}</span></span>}
            {gp.driverName && <span>Driver <span className="font-semibold text-ink">{gp.driverName}</span></span>}
          </div>
        </div>
      </section>

      {done ? (
        <div className="card flex items-center gap-4 p-5 animate-enter">
          <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-ok-soft text-ok"><DoorOpen className="size-6" /></div>
          <div>
            <div className="font-display text-[16px] font-bold">{gp.status === 'CANCELLED' ? 'Pass cancelled' : 'Already out'}</div>
            <div className="text-[13px] text-muted">{gp.outAt ? `Left the gate at ${formatTime(gp.outAt)}.` : 'Nothing to do at the gate.'}</div>
          </div>
        </div>
      ) : (
        <>
          <Checklist c={c} />

          {gp.type === 'OUTWARD' && (
            <div className="card mb-5 p-5">
              <label htmlFor="seal-no" className="mb-1.5 block text-[13px] font-semibold text-ink">Seal no.</label>
              <Input id="seal-no" inputSize="lg" placeholder="e.g. SL-4471" value={sealNo} onChange={(e) => setSealNo(e.target.value.toUpperCase())} autoComplete="off" />
              <p className="mt-1.5 text-[12.5px] text-muted">Check the seal on the truck and type its number.</p>
            </div>
          )}

          {gp.type === 'RETURNABLE' && (
            <div className="card mb-5 p-5">
              <div className="mb-3 text-[13px] font-semibold text-ink">Items going out</div>
              <ul className="mb-4 flex flex-col gap-2">
                {(gp.items ?? []).map((it, i) => (
                  <li key={i} className="flex items-center justify-between rounded-xl bg-canvas px-3 py-2.5 text-[14px]">
                    <span className="font-medium text-ink">{it.desc}{it.mark && <span className="num ml-2 text-[12.5px] text-muted">{it.mark}</span>}</span>
                    <span className="num font-semibold">× {it.qty}</span>
                  </li>
                ))}
              </ul>
              <label htmlFor="rt-vehicle" className="mb-1.5 block text-[13px] font-semibold text-ink">Vehicle no. <span className="font-normal text-muted">(if any)</span></label>
              <Input id="rt-vehicle" inputSize="lg" placeholder={gp.vehicleNo ?? 'UK06AB1234'} value={vehicleNo} onChange={(e) => setVehicleNo(e.target.value.toUpperCase())} autoComplete="off" />
            </div>
          )}

          {out.error && <div role="alert" className="mb-4 rounded-xl bg-bad-soft px-4 py-3 text-[13.5px] font-medium text-bad">{out.error.message}</div>}

          <div className="sticky bottom-3 z-10">
            <MobileActionButton label={label} sublabel={c.canExit ? 'Records the out-time and closes the pass' : awaiting ? 'The Plant Head has not approved this pass yet' : c.missing.join(' · ')}
              icon={c.canExit ? <LogOut /> : awaiting ? <Hourglass /> : <XCircle />} tone={c.canExit ? 'primary' : 'secondary'}
              disabled={!c.canExit || out.pending} onClick={submit} />
          </div>
        </>
      )}

      <div className="mt-6 text-center">
        <Link to="/gate" className="inline-flex min-h-11 items-center gap-1.5 text-[13.5px] font-semibold text-brand"><ArrowLeft className="size-4" /> Back to gate</Link>
      </div>
    </div>
  );
}

function Checklist({ c }: { c: ExitChecklist }) {
  const title = { INWARD_SCRAP: 'Inward scrap', INWARD_PO: 'Inward against PO', INWARD: 'Inward', OUTWARD: 'Outward dispatch', APPROVAL: 'Approval', DONE: '' }[c.kind];
  return (
    <section aria-label="Exit checklist" className="card mb-5 p-5 animate-enter">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="inline-flex items-center gap-2 font-display text-[16px] font-bold"><ShieldCheck className="size-5 text-brand" />Document check</h2>
        <span className="text-[12.5px] text-muted">{title}</span>
      </div>
      {c.items.length === 0 ? (
        <p className="text-[13.5px] text-muted">No documents to check for this pass.</p>
      ) : (
        <ul className="flex flex-col gap-2">{c.items.map((i) => <CheckRow key={i.key} i={i} pending={c.approval === 'PENDING'} />)}</ul>
      )}
    </section>
  );
}

function CheckRow({ i, pending }: { i: CheckItem; pending: boolean }) {
  const Icon = i.done ? CheckCircle2 : pending ? Hourglass : XCircle;
  return (
    <li data-testid={`check-${i.key}`} data-done={i.done}
      className={cn('flex min-h-14 items-center gap-3 rounded-2xl border px-4', i.done ? 'border-ok/25 bg-ok-soft' : pending ? 'border-warn/25 bg-warn-soft' : 'border-bad/25 bg-bad-soft')}>
      <Icon className={cn('size-6 shrink-0', i.done ? 'text-ok' : pending ? 'text-warn' : 'text-bad')} />
      <span className="flex-1 text-[15px] font-semibold text-ink">{i.label}</span>
      <span className={cn('text-[12.5px] font-semibold', i.done ? 'text-ok' : pending ? 'text-warn' : 'text-bad')}>{i.done ? 'OK' : i.missing}</span>
    </li>
  );
}

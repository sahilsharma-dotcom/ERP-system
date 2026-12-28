import { useState } from 'react';
import { CheckCircle2, ClipboardCheck, Truck } from 'lucide-react';
import { api, useAction, useApi, useSession } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { MobileActionButton } from '@/components/MobileActionButton';
import { EmptyState } from '@/components/EmptyState';
import { StatusChip } from '@/components/StatusChip';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/FormField';
import { Segmented } from '@/components/ui/tabs';
import { formatDate, formatQty, formatTime } from '@/lib/format';
import { notify } from '@/lib/notify';
import { cn } from '@/lib/utils';
import type { GatePass } from '@/types';
import { Meter } from '../components/bits';

/** S-62 AC1: gate IN form, "Against PO" mode — pick an open PO, the truck is linked to it (no scrap receipt). */
export function GateInPoPage() {
  const s = useSession();
  const pos = useApi(() => api.purchasing.openForGate(), [s?.plant]);
  const [poId, setPoId] = useState('');
  const [vehicle, setVehicle] = useState('');
  const [driver, setDriver] = useState('');
  const [mobile, setMobile] = useState('');
  const [done, setDone] = useState<GatePass | null>(null);
  const act = useAction(api.purchasing.truckIn);
  const po = pos.data?.find((p) => p.id === poId);

  const submit = async () => {
    const gp = await act.run({ poId, vehicle, driverName: driver, driverMobile: mobile || undefined });
    if (gp) {
      notify.success(`${gp.passNo} · ${gp.vehicleNo} in`, `Linked to ${po?.poNo}`);
      setDone(gp); setPoId(''); setVehicle(''); setDriver(''); setMobile('');
    }
  };

  return (
    <div data-testid="page-gate-in-po" className="mx-auto max-w-3xl space-y-6 pb-24">
      <PageHeader eyebrow="Gate · Inward" title="Truck in" subtitle="Purchased material arriving against a purchase order" />
      <div className="flex items-center justify-between gap-3">
        <Segmented value="PO" onChange={() => {}} options={[{ value: 'PO', label: 'Against PO' }]} />
        <span className="text-[12.5px] text-muted">{pos.data?.length ?? 0} open PO{pos.data?.length === 1 ? '' : 's'}</span>
      </div>

      {done && (
        <div role="status" className="animate-enter flex items-center gap-3 rounded-2xl border border-ok/30 bg-ok-soft/60 p-4">
          <CheckCircle2 className="size-6 text-ok" />
          <div className="text-[14px]"><b>{done.passNo}</b> — {done.vehicleNo} is inside. The store keeper can now receive it.</div>
        </div>
      )}

      <section aria-label="Open purchase orders" className="space-y-2.5">
        <h2 className="eyebrow">1 · Pick the purchase order</h2>
        {pos.data && pos.data.length === 0 && <Card><EmptyState icon={<ClipboardCheck />} title="No open POs" message="Every PO is fully received. Scrap trucks use the Scrap mode." /></Card>}
        <div role="radiogroup" aria-label="Purchase order" className="grid grid-cols-1 gap-2.5">
          {(pos.data ?? []).map((p) => (
            <button key={p.id} type="button" role="radio" aria-checked={poId === p.id} data-testid="gate-po-option" onClick={() => setPoId(p.id)}
              className={cn('card card-hover flex min-h-16 w-full items-center gap-4 p-4 text-left transition-all',
                poId === p.id ? 'ring-2 ring-brand shadow-[var(--shadow-lift)]' : '')}>
              <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl [&_svg]:size-5', poId === p.id ? 'brand-gradient text-white' : 'bg-brand-soft text-brand')}><Truck /></span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2"><span className="num font-semibold text-ink">{p.poNo}</span><StatusChip status={p.status} /></span>
                <span className="mt-0.5 block truncate text-[13px] text-ink-2">{p.supplierName} · {p.itemSummary}</span>
                <span className="mt-1.5 flex flex-wrap items-center gap-2 text-[12px] text-muted"><Meter pct={p.receivedPct} className="w-24" />
                  <span className="num">Balance {formatQty(p.orderedQty - p.receivedQtyTotal, p.uom)}</span>{p.deliveryDate && <span>· due {formatDate(p.deliveryDate)}</span>}</span>
              </span>
            </button>
          ))}
        </div>
      </section>

      <section aria-label="Vehicle" className="card space-y-4 p-5">
        <h2 className="eyebrow">2 · Vehicle and driver</h2>
        <Field label="Vehicle no." htmlFor="gi-vehicle" required error={act.error?.message.match(/vehicle/i) ? act.error.message : undefined}>
          <Input id="gi-vehicle" inputSize="lg" autoCapitalize="characters" placeholder="UK06AB1234" value={vehicle} onChange={(e) => setVehicle(e.target.value.toUpperCase())} className="num uppercase tracking-wider" />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Driver name" htmlFor="gi-driver"><Input id="gi-driver" inputSize="lg" value={driver} onChange={(e) => setDriver(e.target.value)} /></Field>
          <Field label="Driver mobile" htmlFor="gi-mobile"><Input id="gi-mobile" inputSize="lg" inputMode="numeric" maxLength={10} value={mobile} onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))} /></Field>
        </div>
        {act.error && !act.error.message.match(/vehicle/i) && <p role="alert" className="text-[13px] font-medium text-bad">{act.error.message}</p>}
      </section>

      <div className="sticky bottom-3 z-10">
        <MobileActionButton label="Truck in against PO" sublabel={po ? `${po.poNo} · ${po.supplierName}` : 'Pick a PO first'} icon={<Truck />} disabled={!poId || !vehicle || act.pending} onClick={submit} />
      </div>
      <InsideList />
    </div>
  );
}

function InsideList() {
  const s = useSession();
  const { data } = useApi(() => api.purchasing.trucksInside(), [s?.plant]);
  if (!data?.length) return null;
  return (
    <section aria-label="Inside against PO" className="space-y-2">
      <h2 className="eyebrow">Inside now · against PO</h2>
      {data.map((t) => (
        <div key={t.gatePass.id} className="flex items-center justify-between rounded-xl border border-line bg-surface px-4 py-3 text-[13px]">
          <span><b className="num">{t.gatePass.vehicleNo}</b> · {t.po.poNo} · {t.po.supplierName}</span>
          <span className="flex items-center gap-2 text-muted">{formatTime(t.gatePass.inAt)} {t.grnDone ? <StatusChip status="GRN_DONE" label="GRN done" /> : <StatusChip status="INSIDE" />}</span>
        </div>
      ))}
    </section>
  );
}

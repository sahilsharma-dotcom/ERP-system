import { useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Camera, Check, ImageIcon, Plus, Truck, UserPlus, X } from 'lucide-react';
import { api, useApi } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { MobileActionButton } from '@/components/MobileActionButton';
import { Field } from '@/components/FormField';
import { Combobox } from '@/components/ui/combobox';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/misc';
import { isValidMobile, isValidVehicleNo, normaliseVehicleNo } from '@/lib/validators';
import { notify } from '@/lib/notify';
import { cn } from '@/lib/utils';
import { DealerFormDialog } from '../components/DealerFormDialog';
import { useSubmit } from '../components/useSubmit';
import { num } from '../components/bits';

const MATERIALS = ['PET bales', 'Mixed plastic', 'Other'];

interface Errors { vehicle?: string; dealerId?: string; driverMobile?: string; approxQty?: string }

/** S-10 AC2/AC3: the gate IN form. */
export function TruckInPage() {
  const nav = useNavigate();
  const dealers = useApi(() => api.parties.list({ type: 'supplier', kind: 'SCRAP_DEALER' }), []);
  const [vehicle, setVehicle] = useState('');
  const [driverName, setDriverName] = useState('');
  const [driverMobile, setDriverMobile] = useState('');
  const [dealerId, setDealerId] = useState('');
  const [materialType, setMaterialType] = useState(MATERIALS[0]);
  const [approxQty, setApproxQty] = useState('');
  const [photo, setPhoto] = useState<{ ref: string; name: string } | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [quickAdd, setQuickAdd] = useState<{ open: boolean; name: string }>({ open: false, name: '' });
  const fileRef = useRef<HTMLInputElement>(null);
  const save = useSubmit();

  const options = useMemo(() => (dealers.data ?? []).map((p) => ({
    value: p.id, label: `${p.name}, ${p.town}`, hint: p.mobile, badge: p.gstRegistered ? <Badge tone="ok">GST</Badge> : undefined,
  })), [dealers.data]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const er: Errors = {};
    if (!vehicle) er.vehicle = 'Enter the vehicle no.';
    else if (!isValidVehicleNo(vehicle)) er.vehicle = 'Use the Indian format, e.g. UK06AB1234';
    if (!dealerId) er.dealerId = 'Select the dealer';
    if (driverMobile && !isValidMobile(driverMobile)) er.driverMobile = 'Mobile must be 10 digits';
    if (approxQty && (num(approxQty) === undefined || num(approxQty)! < 0)) er.approxQty = 'Enter kg as a number';
    setErrors(er);
    if (Object.keys(er).length) return;
    const res = await save.submit(() => api.gate.truckIn({ vehicle, dealerId, driverName, driverMobile, materialType, approxQty: num(approxQty), photoRef: photo?.ref }));
    if (!res.ok) {
      if (res.error.code === 'VEHICLE_ALREADY_INSIDE' || res.error.message.toLowerCase().includes('vehicle')) setErrors({ vehicle: res.error.message });
      else notify.error(res.error);
      return;
    }
    notify.success(`${res.value.gatePass.vehicleNo} marked IN`, `${res.value.gatePass.passNo} · ${res.value.receipt.receiptNo}`);
    nav('/gate/inward');
  };

  return (
    <div className="mx-auto w-full max-w-xl">
      <PageHeader eyebrow="Gate · Inward" title="Truck IN" subtitle="A gate pass and a scrap receipt are created on save."
        actions={<Button variant="ghost" size="sm" onClick={() => nav('/gate/inward')}><ArrowLeft /> Back</Button>} />
      <form noValidate onSubmit={submit} className="flex flex-col gap-5">
        <section className="card flex flex-col gap-4 p-5">
          <div className="flex items-center gap-3">
            <div className="grid size-10 place-items-center rounded-xl bg-brand-soft text-brand"><Truck className="size-5" /></div>
            <div><h2 className="text-[15px] font-semibold">Vehicle & driver</h2><p className="text-[12.5px] text-muted">Number plate is auto-capitalised</p></div>
          </div>
          <Field label="Vehicle no." htmlFor="ti-vehicle" error={errors.vehicle} required>
            <Input id="ti-vehicle" inputSize="lg" autoComplete="off" autoCapitalize="characters" placeholder="UK06AB1234" value={vehicle}
              onChange={(e) => setVehicle(normaliseVehicleNo(e.target.value))} aria-invalid={!!errors.vehicle || undefined}
              className="font-mono text-[18px] font-bold tracking-[0.12em]" />
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Driver name" htmlFor="ti-driver">
              <Input id="ti-driver" inputSize="lg" value={driverName} onChange={(e) => setDriverName(e.target.value)} placeholder="Ramesh Kumar" />
            </Field>
            <Field label="Driver mobile" htmlFor="ti-mobile" error={errors.driverMobile}>
              <Input id="ti-mobile" inputSize="lg" inputMode="numeric" maxLength={10} value={driverMobile} onChange={(e) => setDriverMobile(e.target.value.replace(/\D/g, ''))}
                aria-invalid={!!errors.driverMobile || undefined} placeholder="10 digits" />
            </Field>
          </div>
        </section>

        <section className="card flex flex-col gap-4 p-5">
          <Field label="Dealer" htmlFor="ti-dealer" error={errors.dealerId} required>
            <Combobox id="ti-dealer" aria-label="Dealer" inputSize="lg" options={options} value={dealerId} invalid={!!errors.dealerId}
              onChange={(v) => { setDealerId(v); setErrors((x) => ({ ...x, dealerId: undefined })); }} placeholder="Search dealer by name or town"
              footer={(q, close) => (
                <button type="button" className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-[14px] font-semibold text-brand hover:bg-brand-soft"
                  onClick={() => { close(); setQuickAdd({ open: true, name: q }); }}>
                  <UserPlus className="size-4" /> Add new dealer{q ? ` “${q}”` : ''}
                </button>
              )} />
          </Field>
          <Field label="Material">
            <div role="radiogroup" aria-label="Material type" className="grid grid-cols-3 gap-2">
              {MATERIALS.map((m) => (
                <button key={m} type="button" role="radio" aria-checked={materialType === m} onClick={() => setMaterialType(m)}
                  className={cn('flex min-h-12 items-center justify-center gap-1.5 rounded-xl border px-2 text-[13.5px] font-semibold transition-all',
                    materialType === m ? 'border-brand bg-brand-soft text-brand-strong ring-2 ring-brand/15' : 'border-line-strong bg-surface text-ink-2 hover:bg-canvas')}>
                  {materialType === m && <Check className="size-4" />}{m}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Approx. quantity (kg)" htmlFor="ti-qty" error={errors.approxQty} hint="Optional — as told by the driver">
            <Input id="ti-qty" inputSize="lg" inputMode="numeric" value={approxQty} onChange={(e) => setApproxQty(e.target.value.replace(/[^\d.]/g, ''))} placeholder="e.g. 12000" trailing="kg" />
          </Field>
        </section>

        <section className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <div><h2 className="text-[15px] font-semibold">Photo</h2><p className="text-[12.5px] text-muted">Number plate or the load (mock upload)</p></div>
          </div>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" aria-label="Truck photo" className="sr-only"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) setPhoto({ ref: `photo://gate/${Date.now()}-${f.name}`, name: f.name }); }} />
          {photo ? (
            <div data-testid="photo-thumb" className="flex items-center gap-3 rounded-2xl border border-line bg-canvas/70 p-3">
              <div className="grid size-16 place-items-center rounded-xl bg-gradient-to-br from-brand-soft to-brand-tint text-brand"><ImageIcon className="size-7" /></div>
              <div className="min-w-0 flex-1"><div className="truncate text-[13.5px] font-semibold text-ink">{photo.name}</div><div className="text-[12px] text-muted">Attached · placeholder thumbnail</div></div>
              <Button variant="ghost" size="icon-sm" aria-label="Remove photo" onClick={() => setPhoto(null)}><X /></Button>
            </div>
          ) : (
            <button type="button" onClick={() => fileRef.current?.click()}
              className="flex min-h-24 w-full flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-line-strong text-muted transition-colors hover:border-brand hover:text-brand">
              <Camera className="size-6" /><span className="text-[13.5px] font-semibold">Take or attach photo</span>
            </button>
          )}
        </section>

        <div className="sticky bottom-[84px] z-10 md:bottom-4">
          <MobileActionButton type="submit" label="Save & mark IN" icon={<Plus />} disabled={save.pending} />
        </div>
      </form>

      <DealerFormDialog quick open={quickAdd.open} initialName={quickAdd.name} onOpenChange={(o) => setQuickAdd((x) => ({ ...x, open: o }))}
        onSaved={(p) => { setDealerId(p.id); setErrors((x) => ({ ...x, dealerId: undefined })); dealers.reload(); }} />
    </div>
  );
}

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PackageOpen, Plus, Send, Trash2 } from 'lucide-react';
import { api, useApi } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { Field } from '@/components/FormField';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { addDays, today } from '@/lib/time';
import { isAppError } from '@/lib/errors';
import { notify } from '@/lib/notify';

interface Row { desc: string; mark: string; qty: string }
const blank = (): Row => ({ desc: '', mark: '', qty: '1' });

/** S-82 AC1: raise a returnable pass (goes to the Plant Head for approval). */
export function NewReturnablePage() {
  const nav = useNavigate();
  const { data: parties } = useApi(() => api.gate.returnableParties(), []);
  const [party, setParty] = useState('');
  const [rows, setRows] = useState<Row[]>([blank()]);
  const [purpose, setPurpose] = useState('');
  const [expectedReturn, setExpectedReturn] = useState(addDays(today(), 7));
  const [vehicle, setVehicle] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const set = (i: number, k: keyof Row, v: string) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: v } : r)));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    const match = parties?.find((p) => p.name.toLowerCase() === party.trim().toLowerCase());
    setSaving(true);
    try {
      const gp = await api.gate.createReturnable({
        party: match?.id ?? party, purpose, expectedReturn, vehicleNo: vehicle || undefined,
        items: rows.filter((r) => r.desc.trim() || r.mark.trim()).map((r) => ({ desc: r.desc, mark: r.mark || undefined, qty: Number(r.qty) })),
      });
      notify.success(`${gp.passNo} sent for approval`, 'The Plant Head will see it in Approvals.');
      nav(`/gate/returnable/${gp.id}`);
    } catch (err) {
      const field = isAppError(err) ? ((err.details as { field?: string } | undefined)?.field ?? 'form') : 'form';
      setErrors({ [field.startsWith('items') ? 'items' : field]: isAppError(err) ? err.message : String(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-2xl">
      <PageHeader eyebrow="Gate · Returnable" title="New returnable pass" subtitle="Items sent out for repair or job work, to come back by a date."
        breadcrumbs={[{ label: 'Gate', to: '/gate' }, { label: 'Returnables', to: '/gate/returnable' }, { label: 'New' }]} />

      <form onSubmit={submit} noValidate className="flex flex-col gap-6">
        <section className="card flex flex-col gap-5 p-5 md:p-6">
          <Field label="Party" htmlFor="rt-party" required error={errors.party} hint="Pick a supplier or type the repair shop's name.">
            <Input id="rt-party" list="rt-party-list" inputSize="lg" value={party} onChange={(e) => setParty(e.target.value)} placeholder="e.g. Shree Engineering Works, Rudrapur" aria-invalid={!!errors.party} />
            <datalist id="rt-party-list">{(parties ?? []).map((p) => <option key={p.id} value={p.name} />)}</datalist>
          </Field>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[13px] font-semibold text-ink">Items<span className="ml-0.5 text-bad">*</span></span>
              <Button variant="soft" size="sm" onClick={() => setRows((r) => [...r, blank()])}><Plus /> Add item</Button>
            </div>
            <ul className="flex flex-col gap-3">
              {rows.map((r, i) => (
                <li key={i} data-testid="rt-item" className="grid grid-cols-[1fr_auto] gap-2 rounded-2xl border border-line bg-canvas/50 p-3 md:grid-cols-[1fr_9rem_6rem_auto]">
                  <Input aria-label={`Item ${i + 1} description`} placeholder="Die 600mm, nip roller…" value={r.desc} onChange={(e) => set(i, 'desc', e.target.value)} className="col-span-2 md:col-span-1" />
                  <Input aria-label={`Item ${i + 1} mark`} placeholder="Mark, e.g. D-17" value={r.mark} onChange={(e) => set(i, 'mark', e.target.value)} />
                  <Input aria-label={`Item ${i + 1} qty`} type="number" min={1} inputMode="decimal" value={r.qty} onChange={(e) => set(i, 'qty', e.target.value)} className="num text-right" />
                  <Button variant="ghost" size="icon" aria-label={`Remove item ${i + 1}`} disabled={rows.length === 1} onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}><Trash2 /></Button>
                </li>
              ))}
            </ul>
            {errors.items && <p className="mt-1.5 text-[12.5px] font-medium text-bad">{errors.items}</p>}
          </div>

          <Field label="Purpose" htmlFor="rt-purpose" required error={errors.purpose}>
            <Textarea id="rt-purpose" value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="Repair of worn die lips" aria-invalid={!!errors.purpose} />
          </Field>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <Field label="Expected return date" htmlFor="rt-back" required error={errors.expectedReturn}>
              <Input id="rt-back" type="date" inputSize="lg" min={today()} value={expectedReturn} onChange={(e) => setExpectedReturn(e.target.value)} aria-invalid={!!errors.expectedReturn} />
            </Field>
            <Field label="Vehicle no." htmlFor="rt-vehicle" hint="Optional — can be entered at the gate." error={errors.vehicleNo}>
              <Input id="rt-vehicle" inputSize="lg" value={vehicle} onChange={(e) => setVehicle(e.target.value.toUpperCase())} placeholder="UK06AB1234" />
            </Field>
          </div>
          {errors.form && <p role="alert" className="rounded-xl bg-bad-soft px-4 py-3 text-[13.5px] font-medium text-bad">{errors.form}</p>}
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 text-[13px] text-muted"><PackageOpen className="size-4" /> Goes to the Plant Head for approval, then the gate lets it out.</span>
          <Button type="submit" size="lg" loading={saving}><Send /> Send for approval</Button>
        </div>
      </form>
    </div>
  );
}

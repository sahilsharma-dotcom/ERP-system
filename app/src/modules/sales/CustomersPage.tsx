import { useMemo, useState } from 'react';
import { Building2, Globe2, MapPin, Plus, ShieldCheck, Users } from 'lucide-react';
import { api, useAction, useApi } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { DataTable, type Column } from '@/components/DataTable';
import { KpiTile } from '@/components/KpiTile';
import { Field } from '@/components/FormField';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/misc';
import { isValidGSTIN, normaliseGSTIN, stateFromGSTIN, stateName, STATES } from '@/lib/gstin';
import { notify } from '@/lib/notify';
import type { Address, Party } from '@/types';
import { salesApi } from './api';
import type { CustomerInput } from './customers.service';

const pos = (c: Party) => c.shippingAddress?.stateCode || c.stateCode;
const STATE_OPTIONS = Object.entries(STATES).map(([value, label]) => ({ value, label: `${label} (${value})` })).sort((a, b) => a.label.localeCompare(b.label));

const initials = (name: string) => name.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w)).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

/** S-70 AC1: customer master. */
export function CustomersPage() {
  const list = useApi(() => salesApi.customers(), []);
  const plant = useApi(() => api.masters.plant(), []);
  const [editing, setEditing] = useState<Party | 'new' | null>(null);
  const ourState = plant.data?.stateCode ?? '05';
  const rows = useMemo(() => list.data ?? [], [list.data]);
  const intra = rows.filter((c) => pos(c) === ourState).length;

  const columns: Column<Party>[] = [
    { key: 'name', header: 'Customer', accessor: (c) => c.name, cell: (c) => (
      <div className="flex items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-soft to-brand-tint font-display text-[12.5px] font-bold text-brand-strong">{initials(c.name)}</span>
        <div className="min-w-0">
          <div className="truncate font-semibold text-ink">{c.name}</div>
          <div className="text-[12px] text-muted">{c.id} · {c.billingAddress?.city ?? c.town}</div>
        </div>
      </div>
    ) },
    { key: 'gstin', header: 'GSTIN', accessor: (c) => c.gstin ?? '', cell: (c) => c.gstin ? <span className="num font-mono text-[12.5px] text-ink-2">{c.gstin}</span> : <Badge tone="neutral">Unregistered</Badge> },
    { key: 'state', header: 'Place of supply', accessor: (c) => stateName(pos(c)), cell: (c) => (
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-ink-2">{stateName(pos(c))}</span>
        {pos(c) === ourState ? <Badge tone="brand">CGST + SGST</Badge> : <Badge tone="violet">IGST</Badge>}
      </div>
    ) },
    { key: 'contact', header: 'Contact', accessor: (c) => c.contactPerson ?? '', cell: (c) => (
      <div><div className="text-ink-2">{c.contactPerson ?? '—'}</div>{c.mobile && <div className="num text-[12px] text-muted">{c.mobile}</div>}</div>
    ) },
    { key: 'terms', header: 'Terms', align: 'right', accessor: (c) => c.paymentTermsDays ?? null, cell: (c) => (c.paymentTermsDays !== undefined ? `${c.paymentTermsDays} days` : '—') },
  ];

  return (
    <div data-testid="page-customers" className="flex flex-col gap-6">
      <PageHeader eyebrow="Masters · Sales" title="Customers" subtitle="GST details, addresses and payment terms used by quotes and invoices."
        actions={<Button onClick={() => setEditing('new')}><Plus /> New customer</Button>} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiTile label="Customers" value={rows.length} decimals={0} icon={<Users />} />
        <KpiTile label="Intra-state (CGST + SGST)" value={intra} decimals={0} icon={<MapPin />} />
        <KpiTile label="Inter-state (IGST)" value={rows.length - intra} decimals={0} icon={<Globe2 />} />
        <KpiTile label="States served" value={new Set(rows.map(pos)).size} decimals={0} icon={<Building2 />} />
      </div>
      <DataTable data={rows} columns={columns} rowKey={(c) => c.id} loading={list.loading} csvName="customers" searchPlaceholder="Search name, city, GSTIN…"
        onRowClick={(c) => setEditing(c)} emptyMessage="No customers yet" emptyIcon={<Users />} />
      {editing && <CustomerDialog customer={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

const emptyAddr = (): Address => ({ line1: '', city: '', stateCode: '', pincode: '' });

export function CustomerDialog({ customer, onClose }: { customer?: Party; onClose: () => void }) {
  const [name, setName] = useState(customer?.name ?? '');
  const [gstin, setGstin] = useState(customer?.gstin ?? '');
  const [billing, setBilling] = useState<Address>(customer?.billingAddress ?? emptyAddr());
  const sameInit = !customer || JSON.stringify(customer.shippingAddress) === JSON.stringify(customer.billingAddress);
  const [same, setSame] = useState(sameInit);
  const [shipping, setShipping] = useState<Address>(customer?.shippingAddress ?? emptyAddr());
  const [contactPerson, setContact] = useState(customer?.contactPerson ?? '');
  const [mobile, setMobile] = useState(customer?.mobile ?? '');
  const [terms, setTerms] = useState(customer?.paymentTermsDays !== undefined ? String(customer.paymentTermsDays) : '30');
  const [touched, setTouched] = useState(false);

  const g = normaliseGSTIN(gstin);
  const derived = g ? stateFromGSTIN(g) : null;
  const gstinError = g && (touched || g.length >= 15) && !isValidGSTIN(g) ? 'Enter a valid 15-character GSTIN' : undefined;
  const ship = same ? { ...billing, stateCode: derived?.code ?? billing.stateCode } : shipping;

  const save = useAction((input: CustomerInput) => (customer ? salesApi.updateCustomer(customer.id, input) : salesApi.createCustomer(input)));

  const submit = async () => {
    setTouched(true);
    if (g && !isValidGSTIN(g)) return;
    const r = await save.run({
      name, gstin: g || undefined, billingAddress: { ...billing, stateCode: derived?.code ?? billing.stateCode }, shippingSameAsBilling: same,
      shippingAddress: same ? undefined : shipping, contactPerson, mobile, paymentTermsDays: terms === '' ? undefined : Number(terms),
    });
    if (r) {
      notify.success(customer ? 'Customer updated' : 'Customer added', r.name);
      onClose();
    }
  };

  const toggleSame = (v: boolean) => {
    if (!v) setShipping({ ...ship });
    setSame(v);
  };

  const addr = (prefix: 'Billing' | 'Shipping', a: Address, set: (a: Address) => void, disabled = false) => (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
      <Field label={`${prefix} address`} htmlFor={`${prefix}-line1`} className="sm:col-span-6" required>
        <Input id={`${prefix}-line1`} value={a.line1} disabled={disabled} onChange={(e) => set({ ...a, line1: e.target.value })} placeholder="Plot / street / area" />
      </Field>
      <Field label={`${prefix} city`} htmlFor={`${prefix}-city`} className="sm:col-span-2" required>
        <Input id={`${prefix}-city`} value={a.city} disabled={disabled} onChange={(e) => set({ ...a, city: e.target.value })} />
      </Field>
      <Field label={`${prefix} pincode`} htmlFor={`${prefix}-pin`} className="sm:col-span-2">
        <Input id={`${prefix}-pin`} inputMode="numeric" value={a.pincode ?? ''} disabled={disabled} onChange={(e) => set({ ...a, pincode: e.target.value })} className="num" />
      </Field>
      {prefix === 'Shipping' ? (
        <Field label="Shipping state" htmlFor="Shipping-state" className="sm:col-span-2" required>
          <Select id="Shipping-state" value={a.stateCode} disabled={disabled} onChange={(e) => set({ ...a, stateCode: e.target.value })} placeholder="Select state" options={STATE_OPTIONS} />
        </Field>
      ) : derived ? (
        <Field label="State" htmlFor="cust-state" className="sm:col-span-2" hint="Derived from the GSTIN">
          <Input id="cust-state" readOnly value={derived.name} className="font-medium" />
        </Field>
      ) : (
        <Field label="State" htmlFor="cust-state" className="sm:col-span-2" required>
          <Select id="cust-state" value={a.stateCode} onChange={(e) => set({ ...a, stateCode: e.target.value })} placeholder="Select state" options={STATE_OPTIONS} />
        </Field>
      )}
    </div>
  );

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="lg" title={customer ? `Edit ${customer.name}` : 'New customer'} description="GSTIN decides the state and the GST split on quotes and invoices."
        footer={<>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={save.pending} onClick={() => void submit()}>{customer ? 'Save changes' : 'Add customer'}</Button>
        </>}>
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Customer name" htmlFor="cust-name" required>
              <Input id="cust-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Ganga Spinning Mills" />
            </Field>
            <Field label="GSTIN" htmlFor="cust-gstin" error={gstinError} hint={derived ? `Registered in ${derived.name}` : 'Leave blank if unregistered'}>
              <Input id="cust-gstin" value={gstin} onChange={(e) => setGstin(e.target.value.toUpperCase())} onBlur={() => setTouched(true)} maxLength={15}
                aria-invalid={!!gstinError || undefined} className="num font-mono uppercase tracking-wide" placeholder="09AAACK1234L1Z2"
                trailing={derived ? <ShieldCheck className="size-4 text-ok" /> : undefined} />
            </Field>
          </div>

          <section className="flex flex-col gap-3">
            <h4 className="eyebrow">Billing</h4>
            {addr('Billing', billing, setBilling)}
          </section>

          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h4 className="eyebrow">Shipping</h4>
              <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] font-medium text-ink-2">
                <input type="checkbox" checked={same} onChange={(e) => toggleSame(e.target.checked)} className="size-4 accent-[var(--primary)]" />
                Shipping same as billing
              </label>
            </div>
            {addr('Shipping', ship, setShipping, same)}
          </section>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Contact person" htmlFor="cust-contact"><Input id="cust-contact" value={contactPerson} onChange={(e) => setContact(e.target.value)} /></Field>
            <Field label="Mobile" htmlFor="cust-mobile"><Input id="cust-mobile" inputMode="numeric" value={mobile} onChange={(e) => setMobile(e.target.value)} className="num" /></Field>
            <Field label="Payment terms (days)" htmlFor="cust-terms"><Input id="cust-terms" inputMode="numeric" value={terms} onChange={(e) => setTerms(e.target.value)} className="num" /></Field>
          </div>

          {save.error && <p role="alert" className="rounded-xl bg-bad-soft px-3 py-2 text-[13px] font-medium text-bad">{save.error.message}</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}

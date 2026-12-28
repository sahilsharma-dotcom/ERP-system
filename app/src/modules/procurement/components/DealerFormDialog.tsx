import { useEffect, useState } from 'react';
import { BadgeCheck } from 'lucide-react';
import { api } from '@/api';
import { useSubmit } from './useSubmit';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/misc';
import { Field } from '@/components/FormField';
import { isValidGSTIN, normaliseGSTIN, stateFromGSTIN } from '@/lib/gstin';
import { isValidMobile } from '@/lib/validators';
import { notify } from '@/lib/notify';
import type { Party } from '@/types';

export const DEALER_TOWNS = ['Kashipur', 'Rudrapur', 'Moradabad', 'Bareilly', 'Haldwani'];
const UP = ['Moradabad', 'Bareilly'];

interface Errors { name?: string; mobile?: string; town?: string; gstin?: string }

/** Create / edit a scrap dealer in the shared party master (S-10 quick-add, S-19). */
export function DealerFormDialog({ open, onOpenChange, initialName = '', dealer, onSaved, quick }: {
  open: boolean; onOpenChange: (o: boolean) => void; initialName?: string; dealer?: Party; onSaved?: (p: Party) => void; quick?: boolean;
}) {
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [town, setTown] = useState('');
  const [contact, setContact] = useState('');
  const [registered, setRegistered] = useState(false);
  const [gstin, setGstin] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const save = useSubmit();
  const doSave = () => {
    const input = {
      type: 'supplier' as const, kind: 'SCRAP_DEALER' as const, name: name.trim(), town: town.trim(), mobile: mobile.trim() || undefined,
      contactPerson: contact.trim() || undefined, gstRegistered: registered, gstin: registered ? normaliseGSTIN(gstin) : undefined,
      stateCode: registered ? undefined : UP.includes(town) ? '09' : '05',
    };
    return dealer ? api.parties.update(dealer.id, input) : api.parties.create(input);
  };

  useEffect(() => {
    if (!open) return;
    setName(dealer?.name ?? initialName);
    setMobile(dealer?.mobile ?? '');
    setTown(dealer?.town ?? '');
    setContact(dealer?.contactPerson ?? '');
    setRegistered(dealer?.gstRegistered ?? false);
    setGstin(dealer?.gstin ?? '');
    setErrors({});
  }, [open, dealer, initialName]);

  const state = registered ? stateFromGSTIN(gstin) : null;

  const submit = async () => {
    const e: Errors = {};
    if (!name.trim()) e.name = 'Enter the dealer name';
    if (!town.trim()) e.town = 'Pick a town';
    if (mobile.trim() && !isValidMobile(mobile.trim())) e.mobile = 'Mobile must be 10 digits';
    if (registered && !isValidGSTIN(normaliseGSTIN(gstin))) e.gstin = 'Enter a valid 15-character GSTIN';
    setErrors(e);
    if (Object.keys(e).length) return;
    const res = await save.submit(doSave);
    if (res.ok) {
      notify.success(dealer ? "Dealer updated" : "Dealer added", `${res.value.name}, ${res.value.town}`);
      onSaved?.(res.value);
      onOpenChange(false);
    } else setErrors(res.error.message.toLowerCase().includes("gstin") ? { gstin: res.error.message } : { name: res.error.message });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={dealer ? 'Edit dealer' : quick ? 'Add new dealer' : 'New scrap dealer'} description={quick ? 'Quick-add — the dealer joins the dealer master.' : 'GSTIN is checked only when the dealer is registered.'}
        footer={<><Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button><Button onClick={() => void submit()} loading={save.pending}>Save dealer</Button></>}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Dealer name" htmlFor="dlr-name" error={errors.name} required className="sm:col-span-2">
            <Input id="dlr-name" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!errors.name || undefined} placeholder="e.g. New Kabadi" />
          </Field>
          <Field label="Mobile" htmlFor="dlr-mobile" error={errors.mobile}>
            <Input id="dlr-mobile" inputMode="numeric" maxLength={10} value={mobile} onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))} aria-invalid={!!errors.mobile || undefined} placeholder="10 digits" />
          </Field>
          <Field label="Town" htmlFor="dlr-town" error={errors.town} required>
            <Select id="dlr-town" value={town} onChange={(e) => setTown(e.target.value)} placeholder="Select town" aria-invalid={!!errors.town || undefined}
              options={[...new Set([...DEALER_TOWNS, ...(town && !DEALER_TOWNS.includes(town) ? [town] : [])])].map((t) => ({ value: t, label: t }))} />
          </Field>
          {!quick && (
            <Field label="Contact person" htmlFor="dlr-contact" className="sm:col-span-2">
              <Input id="dlr-contact" value={contact} onChange={(e) => setContact(e.target.value)} />
            </Field>
          )}
          <div className="sm:col-span-2 rounded-xl border border-line bg-canvas/60 p-3.5">
            <Switch checked={registered} onCheckedChange={setRegistered} label={registered ? 'GST registered' : 'Unregistered (no GSTIN)'} />
            {registered && (
              <div className="mt-3">
                <Field label="GSTIN" htmlFor="dlr-gstin" error={errors.gstin} required hint={state ? undefined : '15 characters, e.g. 05AABCS1234F1Z5'}>
                  <Input id="dlr-gstin" value={gstin} maxLength={15} onChange={(e) => setGstin(e.target.value.toUpperCase())} aria-invalid={!!errors.gstin || undefined} className="font-mono uppercase tracking-wide" />
                </Field>
                {state && <p className="mt-2 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ok"><BadgeCheck className="size-4" /> State: {state.name} ({state.code})</p>}
              </div>
            )}
            {!registered && <p className="mt-2 text-[12.5px] text-muted">Purchases will be recorded on a self-invoice (RCM).</p>}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

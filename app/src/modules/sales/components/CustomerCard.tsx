import { Building2, MapPin, Phone, Truck } from 'lucide-react';
import { Badge } from '@/components/ui/misc';
import { stateName } from '@/lib/gstin';
import type { Party } from '@/types';

/** Customer summary with GST treatment (place of supply = shipping state). */
export function CustomerCard({ customer, ourState = '05' }: { customer: Party; ourState?: string }) {
  const pos = customer.shippingAddress?.stateCode || customer.stateCode;
  const b = customer.billingAddress;
  const s = customer.shippingAddress;
  const sameAddr = JSON.stringify(b) === JSON.stringify(s);
  return (
    <div data-testid="customer-card" className="flex flex-col gap-3 rounded-2xl border border-line bg-gradient-to-br from-canvas/80 to-surface p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-brand-soft text-brand"><Building2 className="size-5" /></span>
          <div>
            <div className="font-display text-[15px] font-bold text-ink">{customer.name}</div>
            <div className="num font-mono text-[12px] text-muted">{customer.gstin ?? 'GST unregistered'}</div>
          </div>
        </div>
        {pos === ourState ? <Badge tone="brand">Intra-state</Badge> : <Badge tone="violet">Inter-state</Badge>}
      </div>
      <div className="grid gap-2 text-[12.5px] text-ink-2">
        {b && <div className="flex gap-2"><MapPin className="mt-0.5 size-3.5 shrink-0 text-faint" /><span>{b.line1}, {b.city}, {stateName(b.stateCode)}{b.pincode ? ` ${b.pincode}` : ''}</span></div>}
        {s && !sameAddr && <div className="flex gap-2"><Truck className="mt-0.5 size-3.5 shrink-0 text-faint" /><span>Ship to: {s.line1}, {s.city}, {stateName(s.stateCode)}</span></div>}
        {(customer.contactPerson || customer.mobile) && <div className="flex gap-2"><Phone className="mt-0.5 size-3.5 shrink-0 text-faint" /><span>{customer.contactPerson}{customer.mobile ? ` · ${customer.mobile}` : ''}</span></div>}
        {customer.paymentTermsDays !== undefined && <div className="text-muted">Payment terms: <span className="font-semibold text-ink-2">{customer.paymentTermsDays} days</span></div>}
      </div>
    </div>
  );
}

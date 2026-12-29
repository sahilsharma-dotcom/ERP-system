/**
 * Ticket 14: the WEIGHT_HOLD approval type and its event hooks.
 * Approve = release the hold with a reason (typed in the detail panel); Reject = send the Dispatch back for reloading.
 * The hooks run inside the weighing / linking / invoicing transaction.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Scale, Truck } from 'lucide-react';
import { on } from '@/lib/events';
import { formatKg, formatNumber } from '@/lib/format';
import { Label, Textarea } from '@/components/ui/input';
import { registerApprovalType } from '@/modules/approvals/approval.registry';
import { registerHoldType } from '@/modules/tasks/task.registry';
import { registerExitCheck } from '@/modules/gate/exitCheck.registry';
import type { ApprovalItem } from '@/types';
import { onInvoiceCreated, onSlipChanged, releaseWeightHold, reloadDispatch, WEIGHT_HOLD, weightHoldCheck, type WeightHoldPayload } from './weightHold.service';

function WeightHoldDetail({ item, setFinalValues, readOnly }: { item: ApprovalItem; setFinalValues: (v: unknown) => void; readOnly: boolean }) {
  const p = item.payload as WeightHoldPayload;
  const [reason, setReason] = useState('');
  const short = p.diffKg < 0;
  return (
    <div data-testid="weight-hold-detail" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-[13px]">
        <span className="inline-flex items-center gap-1.5 font-semibold text-warn"><Scale className="size-4" /> {short ? 'Short loaded' : 'Over loaded'}</span>
        <span><span className="text-muted">Dispatch </span><Link to={`/sales/dispatches/${p.dispatchId}`} className="num font-semibold text-brand hover:underline">{p.dnNo}</Link></span>
        <span><span className="text-muted">Pass </span><span className="num font-semibold text-ink">{p.gatePassNo}</span></span>
        <span><span className="text-muted">Slip </span><span className="num font-semibold text-ink">{p.slipNo}</span></span>
        <span className="inline-flex items-center gap-1"><Truck className="size-3.5 text-faint" /><span className="num font-semibold">{p.vehicleNo}</span></span>
      </div>
      <dl className="grid grid-cols-3 gap-3">
        <div className="rounded-xl bg-canvas px-3 py-2.5"><dt className="text-[12px] text-muted">Loaded net</dt><dd className="num font-display text-[17px] font-bold text-ink">{formatKg(p.loadedNet)}</dd></div>
        <div className="rounded-xl bg-canvas px-3 py-2.5"><dt className="text-[12px] text-muted">{p.invoiced ? 'Invoiced' : 'Dispatched'}</dt><dd className="num font-display text-[17px] font-bold text-ink">{formatKg(p.invoicedKg)}</dd></div>
        <div className="rounded-xl bg-warn-soft px-3 py-2.5"><dt className="text-[12px] text-muted">Difference</dt><dd className="num font-display text-[17px] font-bold text-warn">{p.diffKg > 0 ? '+' : ''}{formatKg(p.diffKg)} ({p.diffPct > 0 ? '+' : ''}{formatNumber(p.diffPct, 2)}%)</dd></div>
      </dl>
      <p className="text-[12.5px] text-muted">Tolerance ±{formatNumber(p.tolerancePct, 2)}%. Approve releases the truck (a reason is required); Reject sends the Dispatch back for reloading and a new weighing.</p>
      {!readOnly && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="weight-hold-reason">Release reason</Label>
          <Textarea id="weight-hold-reason" value={reason} placeholder="e.g. Customer accepts the short load"
            onChange={(e) => { setReason(e.target.value); setFinalValues({ releaseReason: e.target.value }); }} />
        </div>
      )}
    </div>
  );
}

registerApprovalType({
  type: WEIGHT_HOLD,
  title: 'Weight hold',
  tabLabel: 'Weight holds',
  renderDetail: (item, ctx) => <WeightHoldDetail item={item} setFinalValues={ctx.setFinalValues} readOnly={ctx.readOnly} />,
  onApprove: (item, ctx) => releaseWeightHold(item, ctx),
  onReject: (item) => reloadDispatch(item),
});

// Gate Mark OUT (path #2, gate/service.ts): a pass on weight hold cannot leave. Path #1 (dispatch.service.ts) calls it directly.
registerExitCheck({ id: 'weightHold', types: ['OUTWARD'], check: (gp) => weightHoldCheck(gp.id) });

// My Next Tasks (ticket 21): the Weighbridge Operator re-weighs or waits for the Plant Head; the task opens the Dispatch.
registerHoldType({
  approvalType: WEIGHT_HOLD, roles: ['WB'],
  link: (a) => {
    const dispatchId = (a.payload as { dispatchId?: string } | undefined)?.dispatchId;
    return dispatchId ? `/sales/dispatches/${dispatchId}` : `/approvals?id=${a.id}`;
  },
});

on('weighSlip.completed', ({ slipId }) => onSlipChanged(slipId));
on('weighSlip.linked', ({ slipId }) => onSlipChanged(slipId));
on('invoice.created', ({ invoiceId }) => onInvoiceCreated(invoiceId));

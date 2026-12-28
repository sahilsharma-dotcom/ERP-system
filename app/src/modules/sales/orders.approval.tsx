/** S-72 AC2/3: the SALES_DISCOUNT approval type (list vs offered price, discount % per line). */
import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { registerApprovalType, getApprovalType } from '@/modules/approvals/approval.registry';
import { formatINR, formatNumber, formatPct } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { ApprovalItem } from '@/types';
import { onDiscountApproved, onDiscountRejected, SALES_DISCOUNT, type DiscountPayload } from './orders.service';

function SalesDiscountDetail({ item, readOnly, setFinalValues }: { item: ApprovalItem; readOnly: boolean; setFinalValues: (v: unknown) => void }) {
  const p = item.payload as DiscountPayload;
  const decided = (item.finalValues ?? undefined) as Record<string, number> | undefined;
  const [rates, setRates] = useState<Record<string, string>>({});

  const change = (key: string, v: string) => {
    const next = { ...rates, [key]: v };
    setRates(next);
    const orig = (item.originalValues ?? {}) as Record<string, number>;
    const fv: Record<string, number> = { ...orig };
    for (const [k, s] of Object.entries(next)) if (s !== '' && Number(s) > 0) fv[k] = Number(s);
    setFinalValues(fv);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-[13px]">
        <span><span className="text-muted">Customer </span><span className="font-semibold text-ink">{p.customerName}</span></span>
        <span><span className="text-muted">Order </span><span className="num font-semibold text-ink">{p.soNo}</span></span>
        <span className="inline-flex items-center gap-1.5 text-warn"><AlertTriangle className="size-3.5" />Allowed without approval: up to {formatPct(p.thresholdPct, 0)} below list</span>
      </div>
      <div className="overflow-hidden rounded-xl border border-line">
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-line bg-canvas/70 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
              <th className="px-3 py-2 text-left">Line</th>
              <th className="px-3 py-2 text-right">Qty</th>
              <th className="px-3 py-2 text-right">List</th>
              <th className="px-3 py-2 text-right">Offered</th>
              <th className="px-3 py-2 text-right">Below list</th>
              {!readOnly && <th className="px-3 py-2 text-right">Final rate</th>}
            </tr>
          </thead>
          <tbody>
            {p.lines.map((d) => (
              <tr key={d.key} data-testid="discount-line" data-offending={d.needsApproval} className={cn('border-b border-line/70 last:border-0', d.needsApproval && 'bg-warn-soft/40')}>
                <td className="px-3 py-2.5">
                  <div className="font-medium text-ink">{d.label}</div>
                  {d.needsApproval && <div className="text-[11.5px] font-semibold text-warn">Needs approval</div>}
                </td>
                <td className="num whitespace-nowrap px-3 py-2.5 text-right">{formatNumber(d.qty)} {d.uom}</td>
                <td className="num px-3 py-2.5 text-right">{d.listRate ? formatINR(d.listRate) : '—'}</td>
                <td className={cn('num px-3 py-2.5 text-right font-semibold', d.needsApproval ? 'text-bad' : 'text-ink')}>{formatINR(d.offeredRate)}</td>
                <td className="num px-3 py-2.5 text-right">
                  <span className={cn('rounded-md px-1.5 py-px font-semibold', d.needsApproval ? 'bg-bad-soft text-bad' : 'bg-ok-soft text-ok')}>{formatPct(d.discountPct, 2)}</span>
                </td>
                {!readOnly && (
                  <td className="px-3 py-2 text-right">
                    {d.needsApproval ? (
                      <input aria-label={`Final rate ${d.key}`} inputMode="decimal" placeholder={String(d.offeredRate)} value={rates[d.key] ?? ''}
                        onChange={(e) => change(d.key, e.target.value)}
                        className="num h-8 w-24 rounded-lg border border-line-strong bg-surface px-2 text-right text-[13px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/12" />
                    ) : <span className="text-faint">—</span>}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!readOnly && <p className="text-[12px] text-muted">Optionally enter a counter rate before approving; it replaces the offered rate on the order.</p>}
      {decided && <p className="text-[12px] text-muted">Final rates were set by the approver.</p>}
    </div>
  );
}

export function registerSalesDiscountType() {
  if (getApprovalType(SALES_DISCOUNT)) return;
  registerApprovalType({
    type: SALES_DISCOUNT,
    title: 'Sales discount',
    tabLabel: 'Sales Discount',
    renderDetail: (item, ctx) => <SalesDiscountDetail item={item} readOnly={ctx.readOnly} setFinalValues={ctx.setFinalValues} />,
    onApprove: (item, ctx) => onDiscountApproved(item, ctx.finalValues),
    onReject: (item, reason) => onDiscountRejected(item, reason),
  });
}

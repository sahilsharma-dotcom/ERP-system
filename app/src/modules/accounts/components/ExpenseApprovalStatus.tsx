import { Hourglass, XCircle } from 'lucide-react';
import { api, useApi } from '@/api';
import { formatDateTime, formatINR } from '@/lib/format';
import { isModified } from '@/modules/approvals/logic';
import type { VoucherStatus } from '../types';

/** On a DE voucher: waiting for the Plant Head, the last rejection's reason, or "modified by the Plant Head" (ticket 03). */
export function ExpenseApprovalStatus({ voucherId, status }: { voucherId: string; status: VoucherStatus }) {
  const ap = useApi(() => api.accounts.expenseApproval(voucherId), [voucherId, status]);
  const a = ap.data;
  if (!a) return null;
  if (a.status === 'PENDING' && status === 'PENDING_APPROVAL') {
    return (
      <p data-testid="expense-approval-status" className="col-span-full flex items-center gap-2 rounded-xl bg-warn-soft px-3 py-2 text-[13px] text-warn">
        <Hourglass className="size-4" /> Waiting for Plant Head approval since {formatDateTime(a.raisedAt)}: above the {formatINR((a.payload as { threshold?: number } | undefined)?.threshold ?? 0)} threshold. Not posted.
      </p>
    );
  }
  if (a.status === 'REJECTED' && status === 'OPEN') {
    return (
      <p data-testid="expense-approval-status" className="col-span-full flex items-center gap-2 rounded-xl bg-bad-soft px-3 py-2 text-[13px] text-bad">
        <XCircle className="size-4" /> Rejected by the Plant Head{a.decidedAt ? ` on ${formatDateTime(a.decidedAt)}` : ''}: {a.reason}
      </p>
    );
  }
  if (a.status === 'APPROVED' && isModified(a)) {
    return <p data-testid="expense-approval-status" className="col-span-full text-[13px] text-ink-2">Amount modified by the Plant Head on approval.</p>;
  }
  return null;
}

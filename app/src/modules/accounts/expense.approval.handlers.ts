// Expense voucher approval handlers (ticket 03). Both run INSIDE the approvals transaction: a throw rolls back
// the approval decision and every voucher/posting write together.
import type { ApproveContext } from '@/modules/approvals/approval.registry';
import type { ApprovalItem } from '@/types';
import { applyApprovedRates, onRejectExpense } from './expense.approval.service';
import { postExpense } from './expense.service';

export function onApproveExpense(item: ApprovalItem, ctx: ApproveContext): void {
  applyApprovedRates(item.refId, ctx.finalValues);
  postExpense(item.refId, { approved: true });
}

export { onRejectExpense };

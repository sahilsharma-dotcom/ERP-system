// Expense voucher approval (ticket 03). Spread into `api.accounts`.
import { apiCall } from '@/api/client';
import * as a from './expense.approval.service';

export const expenseApprovalApi = {
  /** The plant's Direct expense approval threshold (₹; default 25,000). */
  expenseApprovalThreshold: () => apiCall(() => a.expenseApprovalThreshold()),
  /** Change the threshold. Plant Head only. */
  setExpenseApprovalThreshold: (amount: number) => apiCall(() => a.setExpenseApprovalThreshold(amount)),
  /** "List of Pending Approval": this plant's DE vouchers waiting for the Plant Head, oldest first. */
  pendingExpenses: () => apiCall(() => a.pendingExpenses()),
  /** The latest Expense voucher approval of a voucher (pending, approved or rejected with its reason). */
  expenseApproval: (voucherId: string) => apiCall(() => a.expenseApprovalOf(voucherId) ?? null),
};

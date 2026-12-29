// Direct expense voucher (ticket 02). Spread into `api.accounts`.
import { apiCall } from '@/api/client';
import * as e from './expense.service';

export const expenseApi = {
  /** HSN/SAC and GST rate a new Direct expense line starts with, from its Debit A/c. */
  expenseLineDefaults: (accountId: string) => apiCall(() => e.expenseLineDefaults(accountId)),
  /** Bill From details: address, GSTIN, PAN, state. */
  billFromDetails: (partyId: string) => apiCall(() => e.billFromDetails(partyId)),
  /** Save a Direct expense as Open (with `id`: update that Open voucher). Refuses a repeated Bill No. */
  saveExpense: (input: e.ExpenseInput & { id?: string }) => apiCall(() => e.saveExpense(input)),
  /** Post an Open Direct expense: DE number + balanced postings. */
  postExpense: (id: string) => apiCall(() => e.postExpense(id)),
};

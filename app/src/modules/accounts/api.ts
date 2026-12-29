// Owned by the accounts lane. Thin async wrappers (apiCall) over this module's service functions.
import { apiCall } from '@/api/client';
import type { PlantCode } from '@/types';
import * as s from './service';
import { sourceLink } from './sourceLinks';
import { paymentApi } from './payment.api';
import { receiptApi } from './receipt.api';
import { expenseApi } from './expense.api';
import { voucherActionsApi } from './voucher.actions.api';
import { expenseApprovalApi } from './expense.approval.api';
import { costCentreApi } from './costCentre.api';
import { registersApi } from './registers.api';
import { recurringApi } from './recurring.api';
import { paymentRunApi } from './paymentRun.api';
import { balancesApi } from './balances.api';
import { smartDefaultsApi } from './smartDefaults.api';
import { gstChecklistApi } from './gstChecklist.api';

export const accountsApi = {
  /** The eight account heads in chart order. */
  heads: () => apiCall(() => s.ACCOUNT_HEADS),
  /** Chart of accounts (stored ledgers + every Party as a virtual account). Active only unless `includeInactive`. */
  list: (f?: s.AccountFilter) => apiCall(() => s.listAccounts(f)),
  get: (id: string) => apiCall(() => s.getAccount(id)),
  create: (input: s.AccountInput) => apiCall(() => s.createAccount(input)),
  deactivate: (id: string) => apiCall(() => s.deactivateAccount(id)),
  /** Create and post a Journal voucher (refused unless debits = credits). */
  createJournal: (input: s.JournalInput) => apiCall(() => s.createJournal(input)),
  voucher: (id: string) => apiCall(() => s.getVoucher(id)),
  vouchers: (f?: s.VoucherFilter) => apiCall(() => s.listVouchers(f)),
  /** Opening, entries with running balance, closing. Debit-positive. */
  statement: (q: s.StatementQuery) => apiCall(() => s.accountStatement(q)),
  /** Sync id helpers. */
  std: (plant: PlantCode, code: s.StandardAccount): string => s.stdAccountId(plant, code),
  partyAccountId: (partyId: string): string => s.partyAccountId(partyId),
  /** Sync: the screen a posting source opens (JV/DE/... vouchers, PB/SIV bills, INV/SINV invoices), or undefined. */
  sourceLink: (type: string, id: string): string | undefined => sourceLink(type, id),
  ...paymentApi,
  ...receiptApi,
  ...expenseApi,
  ...voucherActionsApi,
  ...expenseApprovalApi,
  ...costCentreApi,
  ...registersApi,
  ...recurringApi,
  ...paymentRunApi,
  ...balancesApi,
  ...smartDefaultsApi,
  ...gstChecklistApi,
};

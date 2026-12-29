// Recurring vouchers (ticket 18). Spread into `api.accounts`.
import { apiCall } from '@/api/client';
import * as r from './recurring.service';

export const recurringApi = {
  /** Recurring voucher definitions at this plant, by name. */
  recurringVouchers: () => apiCall(() => r.listRecurring()),
  recurringVoucher: (id: string) => apiCall(() => r.getRecurring(id)),
  /** Set one up from an existing Direct expense (party, accounts, lines, allocation), with a frequency and day of month. */
  createRecurring: (input: r.RecurringInput) => apiCall(() => r.createRecurring(input)),
  pauseRecurring: (id: string) => apiCall(() => r.pauseRecurring(id)),
  resumeRecurring: (id: string) => apiCall(() => r.resumeRecurring(id)),
  endRecurring: (id: string) => apiCall(() => r.endRecurring(id)),
  /** The definition and period a voucher was drafted from, or null. */
  recurringFor: (voucherId: string) => apiCall(() => r.recurringFor(voucherId)),
};

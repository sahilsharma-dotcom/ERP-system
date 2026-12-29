// Month-end GST checklist (ticket 22). Spread into `api.accounts`.
import { apiCall } from '@/api/client';
import * as c from './gstChecklist.service';

export const gstChecklistApi = {
  /** RCM payable, GST input booked, Open / Pending vouchers and missing Self-invoices for a month (YYYY-MM). */
  gstChecklist: (month: string) => apiCall(() => c.gstChecklist(month)),
};

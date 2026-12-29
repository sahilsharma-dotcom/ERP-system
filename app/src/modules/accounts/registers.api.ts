// Day Book, GST input register and RCM register (ticket 09). Spread into `api.accounts`.
import { apiCall } from '@/api/client';
import * as r from './registers.service';

export const registersApi = {
  /** Every voucher and automatic posting of a date (YYYY-MM-DD). Cancelled rows flagged, not totalled. */
  dayBook: (date: string) => apiCall(() => r.dayBook(date)),
  /** GST input register for a month (YYYY-MM): Purchase bills, Self-invoices, posted Direct expenses. */
  gstInputRegister: (month: string) => apiCall(() => r.gstInputRegister(month)),
  /** RCM liability register for a month (YYYY-MM). */
  rcmRegister: (month: string) => apiCall(() => r.rcmRegister(month)),
};

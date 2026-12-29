// Payment run (ticket 17). Spread into `api.accounts`.
import { apiCall } from '@/api/client';
import * as s from './paymentRun.service';

export const paymentRunApi = {
  paymentRunThreshold: () => apiCall(() => s.paymentRunThreshold()),
  /** Plant Head only. */
  setPaymentRunThreshold: (amount: number) => apiCall(() => s.setPaymentRunThreshold(amount)),
  /** Unpaid bills due by `dueBy`, grouped by party; held and already-drafted bills are flagged. */
  paymentRunCandidates: (dueBy: string) => apiCall(() => s.paymentRunCandidates(dueBy)),
  /** Draft one Payment voucher per party against the ticked bills; over the threshold it waits for the Plant Head. */
  createPaymentRun: (input: s.PaymentRunInput) => apiCall(() => s.createPaymentRun(input)),
  /** Post an Open run's vouchers, all or none. */
  postPaymentRun: (id: string) => apiCall(() => s.postPaymentRun(id)),
  paymentRuns: () => apiCall(() => s.listPaymentRuns()),
  paymentRun: (id: string) => apiCall(() => s.getPaymentRun(id)),
};

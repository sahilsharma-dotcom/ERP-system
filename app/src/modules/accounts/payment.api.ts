// Payment voucher against bills (ticket 08). Spread into `api.accounts`.
import { apiCall } from '@/api/client';
import * as s from './payment.service';

export const paymentApi = {
  /** A party's open Purchase bills and Direct Expense vouchers, oldest first, with outstanding amounts. */
  openItems: (partyId: string) => apiCall(() => s.openItems(partyId)),
  /** Record a Payment voucher (Dr party, Cr Cash/Bank) adjusted against open items; posts unless `post: false`. */
  createPayment: (input: s.PaymentInput) => apiCall(() => s.createPayment(input)),
  /** Post an OPEN (draft) Payment voucher. */
  postPayment: (id: string) => apiCall(() => s.postPayment(id)),
};

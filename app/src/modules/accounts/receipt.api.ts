// Receipt vouchers and invoice balances (ticket 07). Spread into `api.accounts`.
import { apiCall } from '@/api/client';
import * as r from './receipt.service';

export const receiptApi = {
  /** Record and post a Receipt voucher, adjusted against open invoices or kept on account. */
  createReceipt: (input: r.ReceiptInput) => apiCall(() => r.createReceipt(input)),
  /** A customer's or scrap buyer's invoices with something outstanding, oldest first. */
  openInvoices: (partyId: string) => apiCall(() => r.openInvoices(partyId)),
  /** Received and outstanding amounts of one invoice. */
  invoiceBalance: (invoiceId: string) => apiCall(() => r.invoiceBalance(invoiceId)),
};

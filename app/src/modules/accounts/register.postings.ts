// Accounts lane: automatic postings from documents other modules raise (ticket 06: purchases).
// The owning modules only emit domain events; the Accounts module listens here.
import { on } from '@/lib/events';
import { registerSourceLink } from './sourceLinks';
import { postBillPayment, postPurchaseBill } from './purchase.postings';
import { postSalesInvoice, reverseSalesInvoice } from './sales.postings';
import { releaseReceipts } from './receipt.service';
import { cancelPaymentVoucherOf } from './voucher.actions.service';

// Where each posting source opens (statements, registers, voucher screens).
for (const t of ['JV', 'DE', 'PV', 'RV', 'DBN', 'CRN']) registerSourceLink(t, (id) => `/accounts/vouchers/${id}`);
registerSourceLink('PB', (id) => `/procurement/bills/${id}`);
registerSourceLink('SIV', (id) => `/procurement/bills/${id}`);

on('bill.created', ({ billId }) => {
  postPurchaseBill(billId);
});
on('bill.paymentRecorded', ({ billId, index }) => {
  postBillPayment(billId, index);
});
on('bill.paymentReversed', ({ billId, index }) => {
  cancelPaymentVoucherOf(billId, index);
});

// Ticket 07: sales. Tax invoices and Scrap sale invoices post; a cancelled invoice reverses.
registerSourceLink('INV', (id) => `/sales/invoices/${id}`);
registerSourceLink('SINV', (id) => `/sales/invoices/${id}`);

on('invoice.created', ({ invoiceId }) => {
  postSalesInvoice(invoiceId);
});
on('scrapSale.invoiced', ({ invoiceId }) => {
  postSalesInvoice(invoiceId);
});
on('invoice.cancelled', ({ invoiceId, reason }) => {
  reverseSalesInvoice(invoiceId, { reason });
});
// Receipts adjusted against a cancelled invoice are released to on account (they stay posted).
on('invoice.cancelled', ({ invoiceId }) => {
  releaseReceipts(invoiceId);
});

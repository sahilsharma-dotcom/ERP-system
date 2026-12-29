// Accounts lane: automatic postings from documents other modules raise (ticket 06: purchases).
// The owning modules only emit domain events; the Accounts module listens here.
import { on } from '@/lib/events';
import { SOURCE_LINKS } from './service';
import { postBillPayment, postPurchaseBill } from './purchase.postings';
import { postSalesInvoice, reverseSalesInvoice } from './sales.postings';
import { assertNoReceipts } from './receipt.service';
import { cancelPaymentVoucherOf } from './voucher.actions.service';

SOURCE_LINKS.PB = (id) => `/procurement/bills/${id}`;
SOURCE_LINKS.SIV = (id) => `/procurement/bills/${id}`;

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
SOURCE_LINKS.INV = (id) => `/sales/invoices/${id}`;
SOURCE_LINKS.SINV = (id) => `/sales/invoices/${id}`;

on('invoice.created', ({ invoiceId }) => {
  postSalesInvoice(invoiceId);
});
on('scrapSale.invoiced', ({ invoiceId }) => {
  postSalesInvoice(invoiceId);
});
on('invoice.cancelled', ({ invoiceId, reason }) => {
  reverseSalesInvoice(invoiceId, { reason });
});
// An invoice with receipts adjusted against it cannot be cancelled (throwing rolls the cancel back).
on('invoice.cancelled', ({ invoiceId }) => {
  assertNoReceipts(invoiceId);
});

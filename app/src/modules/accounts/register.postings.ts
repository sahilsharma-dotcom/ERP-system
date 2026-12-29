// Accounts lane: automatic postings from documents other modules raise (ticket 06: purchases).
// The owning modules only emit domain events; the Accounts module listens here.
import { on } from '@/lib/events';
import { SOURCE_LINKS } from './service';
import { postBillPayment, postPurchaseBill } from './purchase.postings';

SOURCE_LINKS.PB = (id) => `/procurement/bills/${id}`;
SOURCE_LINKS.SIV = (id) => `/procurement/bills/${id}`;

on('bill.created', ({ billId }) => {
  postPurchaseBill(billId);
});
on('bill.paymentRecorded', ({ billId, index }) => {
  postBillPayment(billId, index);
});

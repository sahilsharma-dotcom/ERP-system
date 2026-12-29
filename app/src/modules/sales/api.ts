// Owned by the sales lane. Thin async wrappers (apiCall) over this module's service functions.
// Files: customers.* (S-70), quotes.* (S-71), orders.* (S-72). Later stories add dispatch.* / invoices.*.
import { apiCall } from '@/api/client';
import * as customers from './customers.service';
import * as quotes from './quotes.service';
import * as orders from './orders.service';
import * as soStatus from './soStatus.service';
import * as dispatch from './dispatch.service';
import * as invoices from './invoice.service';
import * as scrap from './scrapSale.service';
import * as weightHold from './weightHold.service';
import type { SalesOrderStatus } from '@/types';

export const salesApi = {
  // S-70 customers
  customers: (q?: string) => apiCall(() => customers.listCustomers(q)),
  customer: (id: string) => apiCall(() => customers.getCustomer(id)),
  createCustomer: (input: customers.CustomerInput) => apiCall(() => customers.createCustomer(input)),
  updateCustomer: (id: string, input: customers.CustomerInput) => apiCall(() => customers.updateCustomer(id, input)),
  // S-70 price list
  priceList: () => apiCall(() => customers.listPriceList()),
  addPrice: (input: customers.PriceInput) => apiCall(() => customers.addPrice(input)),
  priceFor: (itemId: string, gradeId?: string, date?: string) => apiCall(() => customers.priceFor(itemId, gradeId, date)),
  fgStock: () => apiCall(() => customers.fgStock()),
  // S-71 quotes
  quotes: (f?: quotes.QuoteFilter) => apiCall(() => quotes.listQuotes(f)),
  quoteSummaries: (f?: quotes.QuoteFilter) => apiCall(() => quotes.listQuoteSummaries(f)),
  quote: (id: string) => apiCall(() => quotes.getQuote(id)),
  quoteView: (id: string) => apiCall(() => quotes.quoteView(id)),
  createQuote: (input: quotes.QuoteInput) => apiCall(() => quotes.createQuote(input)),
  updateQuote: (id: string, input: quotes.QuoteInput) => apiCall(() => quotes.updateQuote(id, input)),
  markSent: (id: string) => apiCall(() => quotes.markSent(id)),
  markAccepted: (id: string) => apiCall(() => quotes.markAccepted(id)),
  markDraft: (id: string) => apiCall(() => quotes.markDraft(id)),
  previewTotals: (customerId: string | undefined, lines: Parameters<typeof quotes.previewTotals>[1]) => apiCall(() => quotes.previewTotals(customerId, lines)),
  // S-72 sales orders
  orders: (f?: { status?: SalesOrderStatus | SalesOrderStatus[]; customerId?: string }) => apiCall(() => orders.listSalesOrders(f)),
  orderSummaries: (f?: { status?: SalesOrderStatus | SalesOrderStatus[]; customerId?: string }) => apiCall(() => orders.listOrderSummaries(f)),
  order: (id: string) => apiCall(() => orders.getSalesOrder(id)),
  orderView: (id: string) => apiCall(() => orders.orderView(id)),
  createOrder: (input: orders.SalesOrderInput) => apiCall(() => orders.createSalesOrder(input)),
  convertQuote: (quoteId: string, opts?: { dueDate?: string }) => apiCall(() => orders.convertQuoteToSO(quoteId, opts)),
  resubmitOrder: (id: string, input?: Parameters<typeof orders.resubmitSalesOrder>[1]) => apiCall(() => orders.resubmitSalesOrder(id, input)),
  // S-73 order status
  orderProgress: (id: string) => apiCall(() => soStatus.soProgress(orders.getSalesOrder(id))),
  orderLiveStatus: (id: string) => apiCall(() => soStatus.liveStatus(orders.getSalesOrder(id))),
  // S-74 dispatch
  dispatchPlan: () => apiCall(() => dispatch.dispatchPlan()),
  /** S-54: dispatchable SOs (pending qty > 0) due today in the active plant. */
  dispatchesDueToday: () => apiCall(() => dispatch.dispatchPlan().filter((r) => r.dueToday && r.pending > 0).length),
  pickPlan: (soId: string) => apiCall(() => dispatch.pickPlan(soId)),
  pickableLots: (itemId: string, gradeId?: string, soLineId?: string) => apiCall(() => dispatch.pickableLots(itemId, gradeId, soLineId)),
  checkDispatch: (input: dispatch.DispatchInput) => apiCall(() => dispatch.checkDispatch(input)),
  createDispatch: (input: dispatch.DispatchInput) => apiCall(() => dispatch.createDispatch(input)),
  dispatches: (f?: Parameters<typeof dispatch.listDispatches>[0]) => apiCall(() => dispatch.listDispatches(f)),
  dispatch: (id: string) => apiCall(() => dispatch.getDispatch(id)),
  dispatchView: (id: string) => apiCall(() => dispatch.dispatchView(id)),
  // Gate passes created by sales (OUTWARD for dispatches, SCRAP for scrap sales) — read by the gate lane (S-80..S-83)
  gatePasses: (f?: Parameters<typeof dispatch.listSalesGatePasses>[0]) => apiCall(() => dispatch.listSalesGatePasses(f)),
  gatePassOutCheck: (gatePassId: string, sealNo?: string) => apiCall(() => dispatch.gatePassOutCheck(gatePassId, sealNo)),
  markGatePassOut: (gatePassId: string, opts?: { sealNo?: string }) => apiCall(() => dispatch.markSalesGatePassOut(gatePassId, opts)),
  // S-75 invoices
  invoicePreview: (dispatchId: string) => apiCall(() => invoices.invoicePreview(dispatchId)),
  createInvoice: (dispatchId: string) => apiCall(() => invoices.createInvoiceFromDispatch(dispatchId)),
  invoices: (f?: invoices.InvoiceFilter) => apiCall(() => invoices.invoiceRegister(f)),
  invoice: (id: string) => apiCall(() => invoices.getInvoice(id)),
  invoiceView: (id: string) => apiCall(() => invoices.invoiceView(id)),
  /** Cancel a Tax invoice with a reason (ticket 07); Accounts reverses its posting. */
  cancelInvoice: (id: string, reason: string) => apiCall(() => invoices.cancelInvoice(id, reason)),
  // S-76 scrap sales
  scrapBuyers: () => apiCall(() => scrap.listScrapBuyers()),
  scrapYardStock: () => apiCall(() => scrap.scrapYardStock()),
  createScrapSale: (input: scrap.ScrapSaleInput) => apiCall(() => scrap.createScrapSale(input)),
  scrapSales: () => apiCall(() => scrap.listScrapSales()),
  scrapSaleView: (id: string) => apiCall(() => scrap.scrapSaleView(id)),
  /** S-54 dashboard: taxable value of scrap invoices whose passes closed this month. */
  scrapRevenueMTD: () => apiCall(() => scrap.scrapRevenueMTD()),
  /** Ticket 14: loaded net (weigh slip) vs invoiced weight, and the Gate pass's weight hold. */
  dispatchWeight: (dispatchId: string) => apiCall(() => weightHold.dispatchWeight(dispatchId)),
};

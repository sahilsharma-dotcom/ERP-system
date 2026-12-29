/**
 * Synchronous in-process domain events. Handlers run INSIDE the emitter's
 * transaction, so a throwing handler rolls the whole action back.
 * Use for cross-feature hooks without hard imports, e.g.
 *   on('so.confirmed', ({ soId }) => createProductionOrdersFor(soId))   // S-63
 * If nobody listens, emit() is a no-op (TC-S72-10 "if S-63 isn't registered, nothing fails").
 */
export interface DomainEvents {
  'gate.truckIn': { gatePassId: string; scrapReceiptId?: string };
  'gate.out': { gatePassId: string };
  'scrap.statusChanged': { receiptId: string; status: string };
  'grn.created': { grnId: string; poId?: string; scrapReceiptId?: string };
  'bill.created': { billId: string };
  'shiftLog.posted': { shiftLogId: string; productionOrderId?: string };
  'shiftLog.reversed': { shiftLogId: string };
  'lot.qcDecided': { lotId: string; decision: string };
  'so.confirmed': { soId: string };
  'so.changed': { soId: string };
  'dispatch.created': { dispatchId: string; soId: string };
  'invoice.created': { invoiceId: string; soId?: string };
  'approval.decided': { approvalId: string; status: string };
  'weighSlip.started': { slipId: string };
  'weighSlip.completed': { slipId: string };
  'weighSlip.linked': { slipId: string };
  /** A payment was added to a Purchase bill; `index` is its position in `bill.payments`. */
  'bill.paymentRecorded': { billId: string; index: number };
  /** A Scrap sale raised its Scrap invoice (ticket 07). */
  'scrapSale.invoiced': { invoiceId: string; scrapSaleId: string };
  /** A Tax or Scrap invoice was cancelled (ticket 07). */
  'invoice.cancelled': { invoiceId: string; reason?: string };
  /** A payment on a Purchase bill was reversed (its Payment voucher cancelled); `index` is its position in `bill.payments`. */
  'bill.paymentReversed': { billId: string; index: number };
  [custom: string]: Record<string, unknown>;
}

type Handler<E extends keyof DomainEvents> = (payload: DomainEvents[E]) => void;
const handlers = new Map<string, Set<Handler<never>>>();

export function on<E extends keyof DomainEvents>(event: E, handler: Handler<E>): () => void {
  const set = handlers.get(event as string) ?? new Set();
  set.add(handler as Handler<never>);
  handlers.set(event as string, set);
  return () => set.delete(handler as Handler<never>);
}

export function emit<E extends keyof DomainEvents>(event: E, payload: DomainEvents[E]): void {
  for (const h of handlers.get(event as string) ?? []) (h as Handler<E>)(payload);
}

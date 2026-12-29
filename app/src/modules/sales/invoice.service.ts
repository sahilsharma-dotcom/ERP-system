/** S-75: GST tax invoice from a dispatch (and the shared invoice register incl. scrap invoices, S-76). */
import { InvalidTransitionError, NotFoundError, ValidationError } from '@/lib/errors';
import { docNumber } from '@/lib/docNumber';
import { emit } from '@/lib/events';
import { amountInWords, round2 } from '@/lib/gst';
import { istDate, nowIso, today } from '@/lib/time';
import { getDb, newId, transact } from '@/store/db';
import { activePlant, requireRole } from '@/store/session';
import { getItem, getPlant, itemLabel } from '@/modules/masters/masters.service';
import { getParty } from '@/modules/masters/parties.service';
import { placeOfSupply, SALES_ROLES } from './customers.service';
import { netRate, salesTotals, type SalesTotals } from './quotes.logic';
import { ewayBillNo, mockIrn } from './fulfil.logic';
import { AlreadyInvoicedError } from './fulfil.errors';
import { getDispatch } from './dispatch.service';
import { refreshSOStatus } from './soStatus.service';
import type { Invoice, InvoiceLine, Party, PlantCode } from '@/types';

/** Next mock e-way bill no. (global sequence → 12 unique digits). */
export function nextEwayBill(): string {
  return transact((db) => {
    const n = (db.counters['sales:eway'] ?? 0) + 1;
    db.counters['sales:eway'] = n;
    return ewayBillNo(n);
  });
}

export interface InvoiceDraft {
  lines: InvoiceLine[];
  totals: SalesTotals;
  placeOfSupply: string;
  ourState: string;
}

/** Lines (HSN + GST rate from the item master, TC-S75-07) and GST totals by place of supply (TC-S75-01..03). */
export function invoiceTotals(lines: InvoiceLine[], pos: string, plant: PlantCode = activePlant()): InvoiceDraft {
  const ourState = getPlant(plant).stateCode;
  return { lines, totals: salesTotals(lines.map((l) => ({ qty: l.qty, rate: l.rate, gstRate: l.gstRate })), pos, ourState), placeOfSupply: pos, ourState };
}

export function makeLine(itemId: string, gradeId: string | undefined, qty: number, rate: number): InvoiceLine {
  const item = getItem(itemId);
  const l: InvoiceLine = { itemId, gradeId, hsn: item.hsn, qty: Math.round(qty * 1000) / 1000, uom: item.uom, rate: round2(rate), taxable: round2(qty * round2(rate)), gstRate: item.gstRate };
  if (!l.gradeId) delete l.gradeId;
  return l;
}

/** "Create invoice" pre-fill for a dispatch: one line per SO line, at the SO's net rate. */
export function invoicePreview(dispatchId: string): InvoiceDraft & { customer: Party } {
  const d = getDispatch(dispatchId);
  const db = getDb();
  const so = db.salesOrders[d.soId];
  const grouped = new Map<string, number>();
  for (const p of d.picks) grouped.set(p.soLineId, (grouped.get(p.soLineId) ?? 0) + p.qty);
  const lines = [...grouped.entries()].map(([lineId, qty]) => {
    const sl = so.lines.find((l) => l.id === lineId)!;
    return makeLine(sl.itemId, sl.gradeId, qty, netRate(sl.rate, sl.discountPct));
  });
  const customer = getParty(d.customerId);
  return { ...invoiceTotals(lines, placeOfSupply(customer), d.plant), customer };
}

/** Build + store an invoice row. Joins the caller's transaction. */
export function storeInvoice(input: { kind: Invoice['kind']; customerId: string; lines: InvoiceLine[]; date?: string; refs?: Partial<Pick<Invoice, 'dispatchId' | 'soId' | 'gatePassId' | 'scrapSaleId'>>; eway?: boolean }): Invoice {
  return transact((db) => {
    const plant = activePlant();
    const customer = getParty(input.customerId);
    const { totals, placeOfSupply: pos } = invoiceTotals(input.lines, placeOfSupply(customer), plant);
    const at = nowIso();
    const invoiceNo = docNumber.next(plant, input.kind === 'SCRAP' ? 'SINV' : 'INV', new Date(at));
    const inv: Invoice = {
      id: newId('inv'), plant, invoiceNo, kind: input.kind, customerId: customer.id, date: input.date ?? today(), placeOfSupply: pos,
      lines: input.lines, taxable: totals.taxable, cgst: totals.cgst, sgst: totals.sgst, igst: totals.igst, roundOff: totals.roundOff,
      total: totals.total, amountInWords: amountInWords(totals.total), ewayBillNo: input.eway === false ? undefined : nextEwayBill(),
      irn: input.kind === 'TAX' ? mockIrn(invoiceNo) : undefined, ...input.refs, status: 'ACTIVE', createdAt: at,
    };
    for (const k of Object.keys(inv) as (keyof Invoice)[]) if (inv[k] === undefined) delete inv[k];
    db.invoices[inv.id] = inv;
    return inv;
  });
}

/** Create the tax invoice for a dispatch; links dispatch, GPO and SO (TC-S75-11). */
export function createInvoiceFromDispatch(dispatchId: string): Invoice {
  requireRole(...SALES_ROLES);
  const d = getDispatch(dispatchId);
  if (d.invoiceId) throw new AlreadyInvoicedError(`${d.dnNo} is already invoiced (${getDb().invoices[d.invoiceId]?.invoiceNo ?? d.invoiceId})`);
  const pre = invoicePreview(dispatchId);
  if (!pre.lines.length) throw new ValidationError('The dispatch has no lines');
  return transact((db) => {
    const inv = storeInvoice({ kind: 'TAX', customerId: d.customerId, lines: pre.lines, refs: { dispatchId: d.id, soId: d.soId, gatePassId: d.gatePassId } });
    db.dispatches[d.id].invoiceId = inv.id;
    const gp = db.gatePasses[d.gatePassId];
    if (gp) {
      gp.invoiceId = inv.id;
      gp.ewayBillNo = inv.ewayBillNo;
    }
    const so = db.salesOrders[d.soId];
    for (const p of d.picks) {
      const l = so.lines.find((x) => x.id === p.soLineId);
      if (l) l.invoicedQty = Math.round((l.invoicedQty + p.qty) * 1000) / 1000;
    }
    refreshSOStatus(so.id);
    emit('invoice.created', { invoiceId: inv.id, soId: so.id });
    return inv;
  });
}

// ───────────── Read ─────────────

export function getInvoice(id: string): Invoice {
  const i = getDb().invoices[id];
  if (!i || i.plant !== activePlant()) throw new NotFoundError(`Invoice ${id} not found`);
  return i;
}

export interface InvoiceFilter {
  customerId?: string;
  kind?: Invoice['kind'];
  from?: string;
  to?: string;
  status?: Invoice['status'];
  q?: string;
}

export interface InvoiceRow extends Invoice {
  customerName: string;
  interState: boolean;
  dnNo?: string;
  soNo?: string;
  qty: number;
  uom: string;
}

export interface InvoiceRegister {
  rows: InvoiceRow[];
  totals: { count: number; taxable: number; cgst: number; sgst: number; igst: number; tax: number; total: number };
}

/** Invoice list with filters and the totals of the filtered set (S-75 AC5, TC-S75-13). Cancelled invoices are listed but not totalled. */
export function invoiceRegister(f: InvoiceFilter = {}): InvoiceRegister {
  const plant = activePlant();
  const db = getDb();
  const q = f.q?.trim().toLowerCase();
  const rows: InvoiceRow[] = Object.values(db.invoices)
    .filter((i) => i.plant === plant)
    .filter((i) => (!f.customerId || i.customerId === f.customerId) && (!f.kind || i.kind === f.kind) && (!f.status || i.status === f.status))
    .filter((i) => (!f.from || i.date >= f.from) && (!f.to || i.date <= f.to))
    .map((i) => ({
      ...i, customerName: db.parties[i.customerId]?.name ?? i.customerId, interState: i.igst > 0 || i.placeOfSupply !== getPlant(plant).stateCode,
      dnNo: i.dispatchId ? db.dispatches[i.dispatchId]?.dnNo : undefined, soNo: i.soId ? db.salesOrders[i.soId]?.soNo : undefined,
      qty: Math.round(i.lines.reduce((s, l) => s + l.qty, 0) * 1000) / 1000, uom: i.lines[0]?.uom ?? 'kg',
    }))
    .filter((r) => !q || `${r.invoiceNo} ${r.customerName} ${r.dnNo ?? ''} ${r.soNo ?? ''}`.toLowerCase().includes(q))
    .sort((a, b) => b.date.localeCompare(a.date) || b.invoiceNo.localeCompare(a.invoiceNo));
  const live = rows.filter((r) => r.status === 'ACTIVE');
  const add = (k: 'taxable' | 'cgst' | 'sgst' | 'igst' | 'total') => round2(live.reduce((s, r) => s + r[k], 0));
  const totals = { count: live.length, taxable: add('taxable'), cgst: add('cgst'), sgst: add('sgst'), igst: add('igst'), tax: 0, total: add('total') };
  totals.tax = round2(totals.cgst + totals.sgst + totals.igst);
  return { rows, totals };
}

export interface InvoiceView {
  invoice: Invoice;
  customer: Party;
  lines: (InvoiceLine & { label: string })[];
  totals: SalesTotals;
  ourState: string;
  dnNo?: string;
  soNo?: string;
  gatePassNo?: string;
  gateStatus?: string;
  vehicleNo?: string;
  transporter?: string;
  lrNo?: string;
  scrapSaleId?: string;
  /** Invoice date-time in IST for the print header. */
  issuedAt: string;
}

export function invoiceView(id: string): InvoiceView {
  const invoice = getInvoice(id);
  const db = getDb();
  const customer = getParty(invoice.customerId);
  const { totals, ourState } = invoiceTotals(invoice.lines, invoice.placeOfSupply, invoice.plant);
  const d = invoice.dispatchId ? db.dispatches[invoice.dispatchId] : undefined;
  const gp = invoice.gatePassId ? db.gatePasses[invoice.gatePassId] : undefined;
  return {
    invoice, customer, totals, ourState, lines: invoice.lines.map((l) => ({ ...l, label: itemLabel(l.itemId, l.gradeId) })),
    dnNo: d?.dnNo, soNo: invoice.soId ? db.salesOrders[invoice.soId]?.soNo : undefined, gatePassNo: gp?.passNo, gateStatus: gp?.status,
    vehicleNo: d?.vehicleNo ?? gp?.vehicleNo, transporter: d?.transporter, lrNo: d?.lrNo, scrapSaleId: invoice.scrapSaleId, issuedAt: istDate(new Date(invoice.createdAt)),
  };
}

// ───────────── Cancel (Maharishi parity ticket 07) ─────────────

/** Who may cancel a Tax invoice: sales and the Accountant. */
export const INVOICE_CANCEL_ROLES = [...SALES_ROLES, 'AC'] as const;

/**
 * Cancel a Tax invoice with a reason. The dispatch is freed for a new invoice and the SO's invoiced
 * qty is given back. Emits `invoice.cancelled`, on which Accounts writes the reversing postings.
 * Scrap invoices are cancelled by rejecting their gate pass instead.
 */
export function cancelInvoice(id: string, reason: string): Invoice {
  requireRole(...INVOICE_CANCEL_ROLES);
  const inv = getInvoice(id);
  const why = reason?.trim();
  if (!why) throw new ValidationError('Give a reason for cancelling', { field: 'reason' });
  if (inv.status === 'CANCELLED') throw new InvalidTransitionError(`${inv.invoiceNo} is already cancelled`);
  if (inv.kind !== 'TAX') throw new InvalidTransitionError('A scrap invoice is cancelled by rejecting its gate pass');
  return transact((db) => {
    const i = db.invoices[id];
    i.status = 'CANCELLED';
    i.cancelReason = why;
    i.cancelledAt = nowIso();
    const d = i.dispatchId ? db.dispatches[i.dispatchId] : undefined;
    if (d && d.invoiceId === i.id) {
      delete d.invoiceId;
      const gp = db.gatePasses[d.gatePassId];
      if (gp && gp.invoiceId === i.id) {
        delete gp.invoiceId;
        delete gp.ewayBillNo;
      }
      const so = db.salesOrders[d.soId];
      if (so) {
        for (const p of d.picks) {
          const l = so.lines.find((x) => x.id === p.soLineId);
          if (l) l.invoicedQty = Math.max(0, Math.round((l.invoicedQty - p.qty) * 1000) / 1000);
        }
        refreshSOStatus(so.id);
      }
    }
    emit('invoice.cancelled', { invoiceId: i.id, reason: why });
    return i;
  });
}

/** S-71: quotations. */
import { InvalidTransitionError, NotFoundError, ValidationError } from '@/lib/errors';
import { docNumber } from '@/lib/docNumber';
import { addDays, istAt, nowIso, today } from '@/lib/time';
import { getDb, newId, transact } from '@/store/db';
import { activePlant, requireRole } from '@/store/session';
import { getItem, getPlant } from '@/modules/masters/masters.service';
import { getCustomer, placeOfSupply, SALES_ROLES } from './customers.service';
import { normaliseLines, lineLabel, type SalesLineInput } from './lines';
import { canQuoteTransition, DEFAULT_QUOTE_TERMS, lineAmount, netRate, quoteStatus, salesTotals, type SalesTotals } from './quotes.logic';
import type { Party, Quote, QuoteStatus, SalesLine } from '@/types';

export interface QuoteInput {
  customerId: string;
  date?: string;
  validUntil?: string;
  lines: SalesLineInput[];
  terms?: string;
}

export const DEFAULT_VALIDITY_DAYS = 15;

/** The quote with its status derived at read time (EXPIRED). */
const view = (q: Quote): Quote => ({ ...q, status: quoteStatus(q, today()) });

function raw(id: string): Quote {
  const q = getDb().quotes[id];
  if (!q || q.plant !== activePlant()) throw new NotFoundError(`Quote ${id} not found`);
  return q;
}

export const getQuote = (id: string): Quote => view(raw(id));

export interface QuoteFilter {
  status?: QuoteStatus;
  customerId?: string;
}

export function listQuotes(f: QuoteFilter = {}): Quote[] {
  const plant = activePlant();
  return Object.values(getDb().quotes)
    .filter((q) => q.plant === plant)
    .map(view)
    .filter((q) => (!f.status || q.status === f.status) && (!f.customerId || q.customerId === f.customerId))
    .sort((a, b) => b.quoteNo.localeCompare(a.quoteNo));
}

function validateHeader(input: QuoteInput) {
  getCustomer(input.customerId);
  const date = input.date ?? today();
  const validUntil = input.validUntil ?? addDays(date, DEFAULT_VALIDITY_DAYS);
  if (validUntil < date) throw new ValidationError('Valid-until cannot be before the quote date', { field: 'validUntil' });
  return { date, validUntil };
}

export function createQuote(input: QuoteInput): Quote {
  requireRole(...SALES_ROLES);
  const { date, validUntil } = validateHeader(input);
  return transact((db) => {
    const lines = normaliseLines(input.lines, date, 'ql');
    const plant = activePlant();
    const q: Quote = {
      id: newId('qt'), plant, quoteNo: docNumber.next(plant, 'QT', istAt(date, 12)), customerId: input.customerId,
      date, validUntil, status: 'DRAFT', lines, terms: input.terms ?? DEFAULT_QUOTE_TERMS, createdAt: nowIso(),
    };
    db.quotes[q.id] = q;
    return view(q);
  });
}

/** Edit a DRAFT quote. */
export function updateQuote(id: string, input: QuoteInput): Quote {
  requireRole(...SALES_ROLES);
  const q = raw(id);
  if (q.status !== 'DRAFT') throw new InvalidTransitionError('Only draft quotes can be edited');
  const { date, validUntil } = validateHeader(input);
  return transact((db) => {
    const lines = normaliseLines(input.lines, date, 'ql');
    Object.assign(db.quotes[id], { customerId: input.customerId, date, validUntil, lines, terms: input.terms ?? q.terms });
    return view(db.quotes[id]);
  });
}

export function setQuoteStatus(id: string, to: QuoteStatus): Quote {
  requireRole(...SALES_ROLES);
  const q = getQuote(id);
  if (q.status === 'EXPIRED') throw new InvalidTransitionError(`Quote ${q.quoteNo} has expired`);
  if (!canQuoteTransition(q.status, to)) throw new InvalidTransitionError(`A ${q.status.toLowerCase()} quote cannot become ${to.toLowerCase()}`);
  return transact((db) => {
    db.quotes[id].status = to;
    return view(db.quotes[id]);
  });
}

export const markSent = (id: string) => setQuoteStatus(id, 'SENT');
export const markAccepted = (id: string) => setQuoteStatus(id, 'ACCEPTED');
export const markDraft = (id: string) => setQuoteStatus(id, 'DRAFT');

// ───────────── Document view (screen + print) ─────────────

export interface DocLine extends SalesLine {
  label: string;
  hsn: string;
  gstRate: number;
  netRate: number;
  amount: number;
  mto: boolean;
}

export interface SalesDocView {
  customer: Party;
  placeOfSupply: string;
  ourState: string;
  lines: DocLine[];
  totals: SalesTotals;
}

export function docLines(lines: SalesLine[]): DocLine[] {
  return lines.map((l) => {
    const item = getItem(l.itemId);
    return { ...l, label: lineLabel(l), hsn: item.hsn, gstRate: item.gstRate, netRate: netRate(l.rate, l.discountPct), amount: lineAmount(l), mto: !!item.mto };
  });
}

export function salesDocView(customerId: string, lines: SalesLine[]): SalesDocView {
  const customer = getCustomer(customerId);
  const dl = docLines(lines);
  const pos = placeOfSupply(customer);
  const ourState = getPlant().stateCode;
  return { customer, placeOfSupply: pos, ourState, lines: dl, totals: salesTotals(dl, pos, ourState) };
}

export interface QuoteView extends SalesDocView {
  quote: Quote;
}

export function quoteView(id: string): QuoteView {
  const quote = getQuote(id);
  return { quote, ...salesDocView(quote.customerId, quote.lines) };
}

/** Preview totals for an unsaved editor state. */
export function previewTotals(customerId: string | undefined, lines: { itemId: string; qty: number; rate: number; discountPct?: number }[]): SalesTotals {
  const ourState = getPlant().stateCode;
  const pos = customerId ? placeOfSupply(getCustomer(customerId)) : ourState;
  const db = getDb();
  const ls = lines.filter((l) => db.items[l.itemId]).map((l) => ({ qty: l.qty || 0, rate: l.rate || 0, discountPct: l.discountPct, gstRate: db.items[l.itemId].gstRate }));
  return salesTotals(ls, pos, ourState);
}

export interface QuoteSummary extends Quote {
  customerName: string;
  total: number;
  interState: boolean;
}

/** List rows with the customer and the grand total (for the quotes list). */
export function listQuoteSummaries(f: QuoteFilter = {}): QuoteSummary[] {
  return listQuotes(f).map((q) => {
    const v = salesDocView(q.customerId, q.lines);
    return { ...q, customerName: v.customer.name, total: v.totals.total, interState: v.totals.interState };
  });
}

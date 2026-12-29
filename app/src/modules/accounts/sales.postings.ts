/**
 * Automatic postings from sales (Maharishi parity ticket 07, stories 40–42).
 * Called from this module's event listeners (register.postings.ts); sales knows nothing of accounts.
 * Every function joins the caller's transaction and is idempotent, so a backfill seed can call them
 * over existing invoices safely.
 */
import { round2 } from '@/lib/gst';
import { istDate, nowIso } from '@/lib/time';
import { getDb, transact } from '@/store/db';
import type { Invoice, PlantCode } from '@/types';
import { partyAccountId, postEntries, STANDARD_ACCOUNTS, stdAccountId, type EntryInput, type StandardAccount } from './service';
import type { Posting } from './types';

/** Source type of an invoice's posting set: INV (Tax invoice) or SINV (Scrap sale invoice). */
export const invoiceSourceType = (i: Invoice): 'INV' | 'SINV' => (i.kind === 'SCRAP' ? 'SINV' : 'INV');

const sourcePostings = (type: string, id: string): Posting[] =>
  Object.values(getDb().postings ?? {}).filter((p) => p.source.type === type && p.source.id === id);

/** A standard account added after a plant was seeded (e.g. Round Off) is created on first use. */
function ensureStdAccount(plant: PlantCode, code: StandardAccount): string {
  const id = stdAccountId(plant, code);
  if (!getDb().accounts?.[id]) {
    transact((db) => {
      const a = STANDARD_ACCOUNTS[code];
      db.accounts[id] = { id, plant, name: a.name, head: a.head, active: true, system: true, createdAt: nowIso() };
    });
  }
  return id;
}

/**
 * Post an invoice.
 * - Tax invoice: Dr customer (total), Cr Sales (taxable) + Cr CGST/SGST/IGST Output.
 * - Scrap sale: Dr scrap buyer (total), Cr Scrap Sales (taxable) + Cr GST Output.
 * A non-zero round-off goes to Round Off.
 */
export function postSalesInvoice(invoiceId: string): Posting[] {
  const inv = getDb().invoices[invoiceId];
  if (!inv) return [];
  const type = invoiceSourceType(inv);
  if (sourcePostings(type, inv.id).length) return [];
  const plant = inv.plant;
  const narration = `${type === 'SINV' ? 'Scrap sale' : 'Tax invoice'} ${inv.invoiceNo}`;
  const entries: EntryInput[] = [
    { accountId: partyAccountId(inv.customerId), debit: inv.total },
    { accountId: stdAccountId(plant, type === 'SINV' ? 'SCRAP_SALES' : 'SALES'), credit: inv.taxable },
    { accountId: stdAccountId(plant, 'CGST_OUT'), credit: inv.cgst },
    { accountId: stdAccountId(plant, 'SGST_OUT'), credit: inv.sgst },
    { accountId: stdAccountId(plant, 'IGST_OUT'), credit: inv.igst },
  ].filter((e) => (e.debit ?? 0) > 0 || (e.credit ?? 0) > 0);
  const ro = round2(inv.roundOff ?? 0);
  if (ro !== 0) {
    const id = ensureStdAccount(plant, 'ROUND_OFF');
    entries.push(ro > 0 ? { accountId: id, credit: ro } : { accountId: id, debit: -ro });
  }
  return postEntries({ plant, date: inv.date, source: { type, id: inv.id, no: inv.invoiceNo }, entries: entries.map((e) => ({ ...e, narration })) });
}

/** True once an invoice's postings have been reversed (they net to zero on every account). */
function isReversed(ps: Posting[]): boolean {
  const net = new Map<string, number>();
  for (const p of ps) net.set(p.accountId, (net.get(p.accountId) ?? 0) + Math.round(p.debit * 100) - Math.round(p.credit * 100));
  return ps.length > 0 && [...net.values()].every((n) => n === 0);
}

/**
 * A cancelled invoice writes reversing postings under the same source, dated the cancellation day,
 * so the statement keeps both entries and nets to zero for the invoice.
 */
export function reverseSalesInvoice(invoiceId: string, opts: { date?: string; reason?: string } = {}): Posting[] {
  const inv = getDb().invoices[invoiceId];
  if (!inv) return [];
  const type = invoiceSourceType(inv);
  const ps = sourcePostings(type, inv.id);
  if (!ps.length || isReversed(ps)) return [];
  const narration = `Cancelled ${inv.invoiceNo}${opts.reason ? ` · ${opts.reason}` : ''}`;
  return postEntries({
    plant: inv.plant, date: opts.date ?? (inv.cancelledAt ? istDate(inv.cancelledAt) : inv.date), source: { type, id: inv.id, no: inv.invoiceNo },
    entries: ps.map((p) => ({ accountId: p.accountId, debit: p.credit, credit: p.debit, narration })),
  });
}

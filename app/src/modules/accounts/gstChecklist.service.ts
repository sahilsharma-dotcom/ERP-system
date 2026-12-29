/**
 * Month-end GST checklist (Maharishi parity ticket 22, story 72). Computed on read from the registers
 * (ticket 09) and the open documents of the month; nothing stored.
 */
import { ValidationError } from '@/lib/errors';
import { istDate } from '@/lib/time';
import { getDb } from '@/store/db';
import { activePlant, requireRole } from '@/store/session';
import { ACCOUNTS_ROLES } from './service';
import { sourceLink } from './sourceLinks';
import { gstInputRegister, rcmRegister } from './registers.service';
import type { Voucher, VoucherStatus } from './types';

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export type GstCheckId = 'OPEN_VOUCHERS' | 'PENDING_VOUCHERS' | 'SELF_INVOICE_MISSING';

export interface GstCheckItem {
  id: string;
  date: string;
  /** Document number, or a description when it has none yet. */
  label: string;
  href: string;
}

export interface GstCheck {
  id: GstCheckId;
  label: string;
  /** Nothing outstanding. */
  clear: boolean;
  count: number;
  items: GstCheckItem[];
}

export interface GstChecklist {
  month: string;
  /** RCM register total tax for the month. */
  rcmPayable: number;
  rcmHref: string;
  /** GST input register: input credit booked (eligible) and total tax. */
  gstInput: { eligible: number; total: number };
  gstInputHref: string;
  checks: GstCheck[];
}

const mk = (id: GstCheckId, label: string, items: GstCheckItem[]): GstCheck => ({ id, label, clear: items.length === 0, count: items.length, items });

const byDate = (a: GstCheckItem, b: GstCheckItem) => a.date.localeCompare(b.date) || a.label.localeCompare(b.label);

function voucherItems(plant: string, month: string, status: VoucherStatus): GstCheckItem[] {
  return Object.values(getDb().vouchers ?? {})
    .filter((v) => v.plant === plant && v.status === status && v.date.startsWith(`${month}-`))
    .map((v: Voucher) => ({
      id: v.id, date: v.date,
      label: [v.no ?? `${v.type} draft`, v.expense?.billFrom.name ?? v.narration].filter(Boolean).join(' · '),
      href: sourceLink(v.type, v.id) ?? `/accounts/vouchers/${v.id}`,
    }))
    .sort(byDate);
}

/** Approved Scrap receipts (GRN made) from unregistered dealers, dated in the month, with no Self-invoice yet. */
function missingSelfInvoices(plant: string, month: string): GstCheckItem[] {
  const db = getDb();
  return Object.values(db.scrapReceipts ?? {})
    .filter((r) => r.plant === plant && r.grnId && !r.billId && r.status !== 'REJECTED')
    .filter((r) => db.parties[r.dealerId] && !db.parties[r.dealerId].gstRegistered)
    .map((r) => ({ r, date: db.grns?.[r.grnId!]?.date ?? istDate(r.inAt) }))
    .filter(({ date }) => date.startsWith(`${month}-`))
    .map(({ r, date }) => ({ id: r.id, date, label: `${r.receiptNo} · ${db.parties[r.dealerId].name}`, href: `/procurement/receipts/${r.id}` }))
    .sort(byDate);
}

/** Month-end GST checklist for the active plant and a month (YYYY-MM). */
export function gstChecklist(month: string): GstChecklist {
  requireRole(...ACCOUNTS_ROLES);
  if (!month || !MONTH_RE.test(month)) throw new ValidationError('Pick a month', { field: 'month' });
  const plant = activePlant();
  const gst = gstInputRegister(month);
  const rcm = rcmRegister(month);
  return {
    month,
    rcmPayable: rcm.totals.tax,
    rcmHref: `/accounts/rcm?month=${month}`,
    gstInput: { eligible: gst.totals.eligibleTax, total: gst.totals.tax },
    gstInputHref: `/accounts/gst-input?month=${month}`,
    checks: [
      mk('OPEN_VOUCHERS', 'Vouchers still Open', voucherItems(plant, month, 'OPEN')),
      mk('PENDING_VOUCHERS', 'Vouchers Pending approval', voucherItems(plant, month, 'PENDING_APPROVAL')),
      mk('SELF_INVOICE_MISSING', 'Scrap receipts without a Self-invoice', missingSelfInvoices(plant, month)),
    ],
  };
}

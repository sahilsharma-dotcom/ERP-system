/**
 * My Next Tasks and the morning summary (ticket 21, stories 77, 82, 84). Everything here is a query over
 * the owning modules' interfaces (vouchers, approvals, bills, weigh slips): nothing is stored except the
 * morning summary snapshot the sweep writes once a day.
 */
import { formatDate, formatINR, formatKg, formatTime } from '@/lib/format';
import { addDays, istDate, now as clockNow } from '@/lib/time';
import { round2 } from '@/lib/gst';
import { getDb, transact } from '@/store/db';
import { activePlant, currentRole } from '@/store/session';
import { pendingForPlant } from '@/modules/approvals/service';
import { listVouchers } from '@/modules/accounts/service';
import { openExpenses } from '@/modules/accounts/payment.service';
import { billBalance } from '@/modules/procurement/service';
import { billHoldState, isBillOnHold } from '@/modules/procurement/paymentHold';
import { openSlips } from '@/modules/weighbridge/service';
import { ruleSetting } from '@/modules/automations/service';
import { getAutomationRule } from '@/modules/automations/rule.registry';
import type { Voucher } from '@/modules/accounts/types';
import type { PlantCode, PurchaseBill, RoleCode } from '@/types';
import { dueText, paymentDueBucket, summaryLines, type PaymentDueBucket } from './logic';
import { getHoldType } from './task.registry';
import type { MorningSummary, NextTask, SummaryPart, TaskGroup } from './types';

export const PAYMENT_DUE_RULE = 'tasks.paymentDue';
export const MORNING_SUMMARY_RULE = 'tasks.morningSummary';
export const DEFAULT_DAYS_AHEAD = 3;

/** Days before the due date a bill counts as "due soon" (the payment-due rule's setting). */
export const daysAhead = (plant: PlantCode): number =>
  getAutomationRule(PAYMENT_DUE_RULE) ? ruleSetting(PAYMENT_DUE_RULE, 'daysAhead', plant) : DEFAULT_DAYS_AHEAD;

// ───────────── payables due ─────────────

/** Something the plant owes: an unpaid Purchase bill or a posted Direct expense voucher with an open balance. */
export interface Payable {
  id: string;
  kind: 'BILL' | 'DE';
  no: string;
  partyName: string;
  dueDate: string;
  balance: number;
  link: string;
}

export interface DuePayable extends Payable {
  bucket: PaymentDueBucket;
}

const openBills = (plant: PlantCode): PurchaseBill[] =>
  Object.values(getDb().bills ?? {}).filter((b) => b.plant === plant && !!b.scrapReceiptId && b.paymentStatus !== 'PAID');

/** Unpaid bills that can be paid: a bill on payment hold (pending, or its difference rejected) is not due. */
const unpaidBills = (plant: PlantCode): PurchaseBill[] => openBills(plant).filter((b) => !isBillOnHold(b.id));

export const billLink = (id: string) => `/procurement/bills/${id}`;
const expenseLink = (id: string) => `/accounts/expense/${id}`;

/** Everything the plant can pay now: unpaid bills not on payment hold, and Direct expenses still owed (due on their bill date). */
function payables(plant: PlantCode): Payable[] {
  const parties = getDb().parties;
  const name = (id: string) => parties[id]?.name ?? id;
  return [
    ...unpaidBills(plant).map((b): Payable => ({
      id: b.id, kind: 'BILL', no: b.billNo, partyName: name(b.supplierId), dueDate: b.dueDate, balance: billBalance(b), link: billLink(b.id),
    })),
    ...openExpenses(plant).map((x): Payable => ({
      id: x.id, kind: 'DE', no: x.no, partyName: name(x.partyId), dueDate: x.dueDate!, balance: x.outstanding, link: expenseLink(x.id),
    })),
  ];
}

/** Payables of the plant that are overdue or due within `ahead` days of `today`, soonest first. */
export function duePayables(plant: PlantCode, today: string, ahead: number): DuePayable[] {
  return payables(plant)
    .map((p) => ({ ...p, bucket: paymentDueBucket(p.dueDate, today, ahead) }))
    .filter((x): x is DuePayable => x.bucket !== null)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.no.localeCompare(b.no));
}

// ───────────── My Next Tasks ─────────────

const VOUCHER_LABELS: Record<string, string> = {
  JV: 'Journal', DE: 'Direct expense', PV: 'Payment', RV: 'Receipt', DBN: 'Debit note', CRN: 'Credit note',
};

const voucherLink = (v: Voucher) => (v.type === 'DE' ? `/accounts/expense/${v.id}` : `/accounts/vouchers/${v.id}`);
const voucherAmount = (v: Voucher) => v.expense?.totals.net ?? round2(v.lines.reduce((s, l) => s + l.debit, 0));

function voucherTasks(): NextTask[] {
  return listVouchers({ status: 'OPEN' }).map((v) => ({
    id: v.id,
    title: `${VOUCHER_LABELS[v.type] ?? v.type} ${v.no ?? 'draft'}${v.expense?.billFrom ? ` · ${v.expense.billFrom.name}` : ''}`,
    detail: `${formatDate(v.date)} · ${formatINR(voucherAmount(v))} · Open, not posted`,
    link: voucherLink(v), tone: 'info', at: v.createdAt,
  }));
}

function approvalTasks(plant: PlantCode, role: RoleCode): NextTask[] {
  return pendingForPlant(plant)
    .filter((a) => a.raisedBy === role && !getHoldType(a.type))
    .map((a) => ({
      id: a.id, title: `${a.title}${a.refNo ? ` ${a.refNo}` : ''}`,
      detail: `Waiting for the Plant Head since ${formatDate(a.raisedAt)} ${formatTime(a.raisedAt)}`,
      link: `/approvals?id=${a.id}`, tone: 'neutral', at: a.raisedAt,
    }));
}

function holdTasks(plant: PlantCode, role: RoleCode): NextTask[] {
  return pendingForPlant(plant).flatMap((a) => {
    const h = getHoldType(a.type);
    if (!h || !h.roles.includes(role)) return [];
    return [{
      id: a.id, title: `${a.title}${a.refNo ? ` ${a.refNo}` : ''}`, detail: `On hold since ${formatDate(a.raisedAt)}`,
      link: h.link?.(a) ?? `/approvals?id=${a.id}`, tone: 'bad' as const, at: a.raisedAt,
    }];
  });
}

/** Unpaid bills whose payment hold the Plant Head rejected: stuck until the bill is corrected (the Accountant's to follow up). */
function blockedBillTasks(plant: PlantCode, role: RoleCode): NextTask[] {
  if (role !== 'AC') return [];
  const parties = getDb().parties;
  return openBills(plant).flatMap((b) => {
    const h = billHoldState(b.id);
    if (h.status !== 'REJECTED') return [];
    return [{
      id: b.id, title: `Blocked by payment hold · ${b.billNo} · ${parties[b.supplierId]?.name ?? b.supplierId}`,
      detail: `The Plant Head rejected its difference from the GRN${h.reason ? `: ${h.reason}` : ''}. Correct the bill to pay it.`,
      link: billLink(b.id), tone: 'bad' as const, at: b.date,
    }];
  });
}

function paymentTasks(plant: PlantCode, today: string): NextTask[] {
  return duePayables(plant, today, daysAhead(plant)).map((d) => ({
    id: d.id, title: `${d.no} · ${d.partyName}`,
    detail: `${dueText(d.dueDate, today)} · ${formatINR(d.balance)} to pay`,
    link: d.link, tone: d.bucket === 'OVERDUE' ? 'bad' : 'warn', at: d.dueDate,
  }));
}

function weighSlipTasks(): NextTask[] {
  return openSlips().map((s) => ({
    id: s.id, title: `${s.slipNo} · ${s.vehicleNo}`,
    detail: `First weight ${formatKg(s.firstWeight)} at ${formatTime(s.firstAt)} · second weight missing`,
    link: `/weighbridge?date=${s.date}`, tone: 'warn', at: s.firstAt,
  }));
}

const GROUPS: { id: TaskGroup['id']; label: string; roles?: RoleCode[]; list: (plant: PlantCode, role: RoleCode, today: string) => NextTask[] }[] = [
  { id: 'vouchers', label: 'Vouchers to finish', roles: ['AC'], list: () => voucherTasks() },
  { id: 'approvals', label: 'Approvals I\'m waiting on', list: (p, r) => (r === 'PH' ? [] : approvalTasks(p, r)) },
  { id: 'payments', label: 'Payments due', roles: ['AC'], list: (p, _r, t) => paymentTasks(p, t) },
  { id: 'holds', label: 'Holds to resolve', list: (p, r) => [...holdTasks(p, r), ...blockedBillTasks(p, r)] },
  { id: 'weighSlips', label: 'Weigh slips missing a second weight', roles: ['WB'], list: () => weighSlipTasks() },
];

/** The current role's tasks at the active plant, grouped; empty groups are left out. */
export function myNextTasks(at: Date = clockNow()): TaskGroup[] {
  const plant = activePlant();
  const role = currentRole();
  const today = istDate(at);
  return GROUPS.filter((g) => !g.roles || g.roles.includes(role))
    .map((g) => ({ id: g.id, label: g.label, items: g.list(plant, role, today) }))
    .filter((g) => g.items.length > 0);
}

// ───────────── morning summary ─────────────

const summaryKey = (plant: PlantCode, date: string) => `tasks:morning:${plant}:${date}`;
const SUMMARY_PREFIX = (plant: PlantCode) => `tasks:morning:${plant}:`;

/** Compute the morning summary for the plant's day at `at` (not stored). */
export function buildMorningSummary(plant: PlantCode, at: Date): MorningSummary {
  const db = getDb();
  const date = istDate(at);
  const yesterday = addDays(date, -1);
  const slips = Object.values(db.weighSlips ?? {}).filter((s) => s.plant === plant && s.status === 'COMPLETE' && s.date === yesterday);
  const expenses = Object.values(db.vouchers ?? {}).filter((v) => v.plant === plant && v.type === 'DE' && v.status === 'POSTED' && v.date === yesterday);
  const unpaid = payables(plant);
  const dueToday = unpaid.filter((p) => p.dueDate === date);
  const overdue = unpaid.filter((p) => p.dueDate < date);
  const amount = (ps: Payable[]) => round2(ps.reduce((s, p) => s + p.balance, 0));
  const base = {
    plant, date, yesterday, generatedAt: at.toISOString(),
    trucks: slips.length, netKg: slips.reduce((s, x) => s + (x.net ?? 0), 0),
    expenseCount: expenses.length, expenseTotal: round2(expenses.reduce((s, v) => s + voucherAmount(v), 0)),
    dueTodayCount: dueToday.length, dueTodayAmount: amount(dueToday),
    overdueCount: overdue.length, overdueAmount: amount(overdue),
    approvalsWaiting: pendingForPlant(plant).length,
  };
  const t = summaryLines(base);
  const parts: SummaryPart[] = [
    { id: 'trucks', label: `Trucks on ${formatDate(yesterday)}`, text: t.trucks, link: `/weighbridge?date=${yesterday}` },
    { id: 'expenses', label: 'Expenses booked', text: t.expenses, link: `/accounts/day-book?date=${yesterday}` },
    // Purchase bills (and their dues list) exist at the scrap plant only.
    { id: 'payments', label: 'Payments due today', text: t.payments, link: plant === 'PLX' ? '/procurement/receipts' : undefined },
    { id: 'approvals', label: 'Approvals', text: t.approvals, link: '/approvals' },
  ];
  for (const p of parts) if (p.link === undefined) delete p.link;
  return { ...base, parts };
}

/** Store the day's summary. Joins the caller's transaction (the sweep's `act`). */
export function saveMorningSummary(s: MorningSummary): void {
  transact((db) => {
    db.kv[summaryKey(s.plant, s.date)] = s;
  });
}

/** The active plant's latest stored morning summary, or null. */
export function latestMorningSummary(): MorningSummary | null {
  const prefix = SUMMARY_PREFIX(activePlant());
  const kv = getDb().kv ?? {};
  const key = Object.keys(kv).filter((k) => k.startsWith(prefix)).sort().pop();
  return key ? (kv[key] as MorningSummary) : null;
}

/**
 * Reports lane service (S-A0 … S-A3). Read-only: collections are read straight from `getDb()`
 * against the frozen types, scoped to the active plant. Missing collections are treated as empty.
 */
import { getDb } from '@/store/db';
import { activePlant, requireRole } from '@/store/session';
import type { DowntimeReason, Invoice, PaymentStatus, PlantCode, PurchaseBill, ShiftCode, ShiftLog } from '@/types';
import {
  downtimePivot, gradeSummary, inRange, registrationSplit, salesTotals, yieldReport,
  type DateRange, type DowntimePivot, type GradeRow, type MoneyTotals, type PurchaseLineIn, type YieldGroupBy, type YieldRow,
} from './logic';

export const REPORT_ROLES = {
  yield: ['PH', 'SS'],
  purchases: ['PH', 'PO'],
  sales: ['PH', 'SD'],
  downtime: ['PH', 'SS'],
} as const;

const vals = <T>(rec: Record<string, T> | undefined): T[] => Object.values(rec ?? {});
const onPlant = <T extends { plant: PlantCode }>(rec: Record<string, T> | undefined, plant: PlantCode) => vals(rec).filter((x) => x.plant === plant);

export interface Option { value: string; label: string }

function machineStageCtx(plant: PlantCode) {
  const db = getDb();
  const machines = onPlant(db.machines, plant);
  const stages = onPlant(db.stages, plant).sort((a, b) => a.order - b.order);
  return { machines, stages };
}

function logsInScope(plant: PlantCode, f: { from?: string; to?: string; stage?: string; machineId?: string; shift?: ShiftCode }): ShiftLog[] {
  return onPlant(getDb().shiftLogs, plant).filter((l) =>
    inRange(l.date, f) && (!f.stage || l.stage === f.stage) && (!f.machineId || l.machineId === f.machineId) && (!f.shift || l.shift === f.shift));
}

// ───────────────────────────── S-A0 ─────────────────────────────
export interface YieldReportFilter extends Partial<DateRange> { groupBy: YieldGroupBy; stage?: string; machineId?: string; shift?: ShiftCode }
export interface YieldReportResult {
  groupBy: YieldGroupBy;
  rows: YieldRow[];
  total: YieldRow;
  belowTarget: number;
  stages: Option[];
  machines: (Option & { stage: string })[];
}

export function getYieldReport(f: YieldReportFilter): YieldReportResult {
  requireRole(...REPORT_ROLES.yield);
  const plant = activePlant();
  const { machines, stages } = machineStageCtx(plant);
  const { rows, total } = yieldReport(logsInScope(plant, f), f.groupBy, { machines, stages });
  return {
    groupBy: f.groupBy, rows, total,
    belowTarget: rows.filter((r) => r.gapPts !== null && r.gapPts <= -0.05).length,
    stages: stages.map((s) => ({ value: s.id, label: s.name })),
    machines: machines.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })).map((m) => ({ value: m.id, label: m.name, stage: m.stage })),
  };
}

// ───────────────────────────── S-A1 ─────────────────────────────
export type Registration = 'ALL' | 'REG' | 'UNREG';
export interface PurchaseRegisterFilter extends Partial<DateRange> { supplierId?: string; registration?: Registration }

export interface PurchaseBillRow {
  id: string;
  billNo: string;
  date: string;
  kind: PurchaseBill['kind'];
  supplierId: string;
  supplierName: string;
  supplierInvoiceNo?: string;
  registered: boolean;
  gstin?: string;
  grnNo?: string;
  receiptNo?: string;
  kg: number;
  avgRate: number | null;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
  rcm: boolean;
  paymentStatus: PaymentStatus;
}

export interface PurchaseRegisterResult {
  bills: PurchaseBillRow[];
  grades: GradeRow[];
  split: ReturnType<typeof registrationSplit>;
  totals: MoneyTotals & { kg: number };
  suppliers: Option[];
}

export function getPurchaseRegister(f: PurchaseRegisterFilter = {}): PurchaseRegisterResult {
  requireRole(...REPORT_ROLES.purchases);
  const plant = activePlant();
  const db = getDb();
  const party = (id: string) => db.parties?.[id];
  const all = onPlant(db.bills, plant).filter((b) => inRange(b.date, f));
  const suppliers = [...new Set(all.map((b) => b.supplierId))]
    .map((id) => ({ value: id, label: party(id) ? `${party(id)!.name}, ${party(id)!.town}` : id }))
    .sort((a, b) => a.label.localeCompare(b.label));

  const regOf = (b: PurchaseBill) => party(b.supplierId)?.gstRegistered ?? b.kind === 'SUPPLIER_INVOICE';
  const bills = all.filter((b) => (!f.supplierId || b.supplierId === f.supplierId)
    && (!f.registration || f.registration === 'ALL' || (f.registration === 'REG') === regOf(b)));

  const lines: PurchaseLineIn[] = [];
  const rows: PurchaseBillRow[] = bills.map((b) => {
    const grn = db.grns?.[b.grnId];
    const p = party(b.supplierId);
    const registered = regOf(b);
    const okLines = (grn?.lines ?? []).filter((l) => l.status !== 'REJECTED_RETURN');
    for (const l of okLines) {
      lines.push({
        itemId: l.itemId, gradeId: l.gradeId, kg: l.qty, rate: l.rate, registered,
        itemName: db.items?.[l.itemId]?.name, gradeName: l.gradeId ? db.grades?.[l.gradeId]?.name ?? l.gradeId : undefined,
      });
    }
    const kg = okLines.reduce((a, l) => a + l.qty, 0);
    const value = okLines.reduce((a, l) => a + l.qty * l.rate, 0);
    return {
      id: b.id, billNo: b.billNo, date: b.date, kind: b.kind, supplierId: b.supplierId, supplierName: p ? `${p.name}, ${p.town}` : b.supplierId,
      supplierInvoiceNo: b.supplierInvoiceNo, registered, gstin: p?.gstin, grnNo: grn?.grnNo,
      receiptNo: b.scrapReceiptId ? db.scrapReceipts?.[b.scrapReceiptId]?.receiptNo : undefined,
      kg, avgRate: kg > 0 ? Math.round((value / kg) * 100) / 100 : null,
      taxable: b.taxable, cgst: b.cgst, sgst: b.sgst, igst: b.igst, total: b.total, rcm: b.rcm, paymentStatus: b.paymentStatus,
    };
  }).sort((a, b) => b.date.localeCompare(a.date) || b.billNo.localeCompare(a.billNo));

  return {
    bills: rows,
    grades: gradeSummary(lines),
    split: registrationSplit(rows),
    totals: { ...salesTotals(rows), kg: rows.reduce((a, r) => a + r.kg, 0) },
    suppliers,
  };
}

// ───────────────────────────── S-A2 ─────────────────────────────
export type InvoiceKindFilter = 'ALL' | 'TAX' | 'SCRAP';
export interface SalesRegisterFilter extends Partial<DateRange> { kind?: InvoiceKindFilter; customerId?: string }

export interface SalesRegisterRow {
  id: string;
  invoiceNo: string;
  date: string;
  kind: Invoice['kind'];
  customerId: string;
  customerName: string;
  gstin?: string;
  placeOfSupply: string;
  interState: boolean;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
  status: Invoice['status'];
}

export interface SalesRegisterResult {
  rows: SalesRegisterRow[];
  /** Totals of ACTIVE invoices only (cancelled invoices are listed but not counted). */
  totals: MoneyTotals;
  byKind: { TAX: MoneyTotals; SCRAP: MoneyTotals };
  customers: Option[];
}

export function getSalesRegister(f: SalesRegisterFilter = {}): SalesRegisterResult {
  requireRole(...REPORT_ROLES.sales);
  const plant = activePlant();
  const db = getDb();
  const home = db.plants?.[plant]?.stateCode ?? '05';
  const all = onPlant(db.invoices, plant).filter((i) => inRange(i.date, f));
  const customers = [...new Set(all.map((i) => i.customerId))]
    .map((id) => ({ value: id, label: db.parties?.[id]?.name ?? id }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const rows: SalesRegisterRow[] = all
    .filter((i) => (!f.kind || f.kind === 'ALL' || i.kind === f.kind) && (!f.customerId || i.customerId === f.customerId))
    .map((i) => {
      const p = db.parties?.[i.customerId];
      return {
        id: i.id, invoiceNo: i.invoiceNo, date: i.date, kind: i.kind, customerId: i.customerId, customerName: p?.name ?? i.customerId,
        gstin: p?.gstin, placeOfSupply: i.placeOfSupply, interState: i.placeOfSupply !== home,
        taxable: i.taxable, cgst: i.cgst, sgst: i.sgst, igst: i.igst, total: i.total, status: i.status,
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.invoiceNo.localeCompare(a.invoiceNo));
  const active = rows.filter((r) => r.status !== 'CANCELLED');
  return {
    rows,
    totals: salesTotals(active),
    byKind: { TAX: salesTotals(active.filter((r) => r.kind === 'TAX')), SCRAP: salesTotals(active.filter((r) => r.kind === 'SCRAP')) },
    customers,
  };
}

// ───────────────────────────── S-A3 ─────────────────────────────
export interface DowntimeReportFilter extends Partial<DateRange> { stage?: string; machineId?: string }
export interface DowntimeReportResult extends DowntimePivot {
  events: number;
  logs: number;
  /** Minutes lost per day across the range (for the trend strip). */
  byDay: { date: string; minutes: number }[];
  stageOptions: Option[];
  machineOptions: (Option & { stage: string })[];
}

export function getDowntimeReport(f: DowntimeReportFilter = {}): DowntimeReportResult {
  requireRole(...REPORT_ROLES.downtime);
  const plant = activePlant();
  const { machines, stages } = machineStageCtx(plant);
  const name = new Map(machines.map((m) => [m.id, m.name]));
  const logs = logsInScope(plant, f);
  const rows = logs.flatMap((l) => l.downtime.map((d) => ({ machineId: l.machineId, machineName: name.get(l.machineId) ?? l.machineId, reason: d.reason as DowntimeReason, minutes: d.minutes, date: l.date })));
  const byDayMap = new Map<string, number>();
  for (const r of rows) byDayMap.set(r.date, (byDayMap.get(r.date) ?? 0) + r.minutes);
  return {
    ...downtimePivot(rows),
    events: rows.filter((r) => r.minutes > 0).length,
    logs: logs.length,
    byDay: [...byDayMap.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, minutes]) => ({ date, minutes })),
    stageOptions: stages.map((s) => ({ value: s.id, label: s.name })),
    machineOptions: machines.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })).map((m) => ({ value: m.id, label: m.name, stage: m.stage })),
  };
}

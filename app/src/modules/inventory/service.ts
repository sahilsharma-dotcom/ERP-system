/**
 * Inventory service (S-40..S-44). Sync business logic over the store; every stock
 * number comes from `@/lib/stock` (getStock / stockBalances / listMovements).
 */
import { ValidationError, NotFoundError } from '@/lib/errors';
import * as ledger from '@/lib/stock';
import { InsufficientStockError, LotBlockedError } from '@/lib/stock';
import { docNumber } from '@/lib/docNumber';
import { addDays, nowIso, today } from '@/lib/time';
import { getDb, newId, transact } from '@/store/db';
import { activePlant, requireRole } from '@/store/session';
import type { Item, MaterialIssue, QcStatus, RefType, ZoneCode, ZoneTransfer } from '@/types';
import { buildLedger, coverBand, daysOfCover, toAltUom, toKg, type CoverBand, type LedgerRow } from './logic';
import { docHref } from './docLinks';

const r3 = (n: number) => Math.round(n * 1000) / 1000;
const gradeName = (id?: string) => (id ? getDb().grades[id]?.name : undefined);

function plantZones() {
  const plant = activePlant();
  return Object.values(getDb().zones).filter((z) => z.plant === plant).sort((a, b) => a.sort - b.sort);
}

function requireItem(itemId: string): Item {
  const item = getDb().items[itemId];
  if (!item || item.plant !== activePlant()) throw new ValidationError('Pick an item');
  return item;
}

function requireZone(zoneId: string, label: string) {
  const z = getDb().zones[zoneId];
  if (!z || z.plant !== activePlant()) throw new ValidationError(`Pick the ${label} zone`);
  return z;
}

const hasGrades = (itemId: string) => Object.values(getDb().grades).some((g) => g.itemId === itemId);

/** Indicative storage capacity per zone (kg) for the fill bars. Prototype values, not in the master. */
export const ZONE_CAPACITY_KG: Partial<Record<ZoneCode, number>> = {
  BALE_YARD: 250000, RM_STORE: 200000, WIP: 60000, FG_GODOWN: 150000, SCRAP_YARD: 40000, STORES: 15000,
};

// ───────────────────────────── S-40 ─────────────────────────────

export interface ZoneSummary {
  zoneId: string;
  code: ZoneCode;
  name: string;
  onHandKg: number;
  availableKg: number;
  heldKg: number;
  /** Distinct item × grade lines with stock. */
  items: number;
  /** Lines held in a non-kg base UOM (nos / litre) with no kg conversion. */
  countLines: number;
  capacityKg?: number;
  lastMovementAt?: string;
}

export function zoneSummaries(): ZoneSummary[] {
  const db = getDb();
  return plantZones().map((z) => {
    const rows = ledger.stockBalances({ zoneId: z.id });
    const lines = new Set<string>();
    const itemIds = new Set<string>();
    let last: string | undefined;
    for (const r of rows) {
      lines.add(`${r.itemId}|${r.gradeId ?? ''}`);
      itemIds.add(r.itemId);
      if (!last || r.lastMovementAt > last) last = r.lastMovementAt;
    }
    let onHandKg = 0;
    let availableKg = 0;
    let countLines = 0;
    for (const itemId of itemIds) {
      const item = db.items[itemId];
      const onHand = ledger.getStock({ zoneId: z.id, itemId });
      const avail = ledger.getStock({ zoneId: z.id, itemId, available: true });
      if (item.uom !== 'kg' && !item.kgPerUnit) countLines += 1;
      onHandKg += toKg(onHand, item);
      availableKg += toKg(avail, item);
    }
    return {
      zoneId: z.id, code: z.code, name: z.name, onHandKg: r3(onHandKg), availableKg: r3(availableKg), heldKg: r3(onHandKg - availableKg),
      items: lines.size, countLines, capacityKg: ZONE_CAPACITY_KG[z.code], lastMovementAt: last,
    };
  });
}

export interface ZoneStockRow {
  key: string;
  itemId: string;
  itemName: string;
  itemCode: string;
  category: Item['category'];
  gradeId?: string;
  gradeName?: string;
  uom: string;
  onHand: number;
  available: number;
  heldQty: number;
  held: boolean;
  alt: string | null;
  lots: number;
  lastMovementAt: string;
  lotId?: string;
  lotNo?: string;
  qcStatus?: QcStatus;
  reservedFor?: string;
}

export function zoneStock(f: { zoneId: string; groupBy?: 'item' | 'lot' }): ZoneStockRow[] {
  const db = getDb();
  const rows = ledger.stockBalances({ zoneId: f.zoneId });
  const groups = new Map<string, typeof rows>();
  for (const r of rows) {
    const key = f.groupBy === 'lot' ? `${r.itemId}|${r.gradeId ?? ''}|${r.lotId ?? ''}` : `${r.itemId}|${r.gradeId ?? ''}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const out: ZoneStockRow[] = [];
  for (const [key, g] of groups) {
    const first = g[0];
    const item = db.items[first.itemId];
    const filter = { zoneId: f.zoneId, itemId: first.itemId, gradeId: first.gradeId, lotId: f.groupBy === 'lot' ? first.lotId : undefined };
    // Grade-less lines: the item total minus graded lines (getStock without gradeId spans grades).
    const gradeless = !first.gradeId && rows.some((r) => r.itemId === first.itemId && r.gradeId);
    const onHand = gradeless || (f.groupBy === 'lot' && !first.lotId) ? r3(g.reduce((s, r) => s + r.qty, 0)) : ledger.getStock(filter);
    const available = gradeless || (f.groupBy === 'lot' && !first.lotId)
      ? r3(g.filter((r) => !r.blocked).reduce((s, r) => s + r.qty, 0))
      : ledger.getStock({ ...filter, available: true });
    const lotIds = new Set(g.filter((r) => r.lotId && r.qty > 0).map((r) => r.lotId!));
    const lot = f.groupBy === 'lot' && first.lotId ? db.lots[first.lotId] : undefined;
    out.push({
      key, itemId: item.id, itemName: item.name, itemCode: item.code, category: item.category, gradeId: first.gradeId, gradeName: gradeName(first.gradeId),
      uom: item.uom, onHand, available, heldQty: r3(onHand - available), held: onHand - available > 1e-9, alt: toAltUom(onHand, item),
      lots: lotIds.size, lastMovementAt: g.reduce((m, r) => (r.lastMovementAt > m ? r.lastMovementAt : m), ''),
      lotId: lot?.id, lotNo: lot?.lotNo, qcStatus: lot?.qcStatus,
    });
  }
  return out.sort((a, b) => a.itemName.localeCompare(b.itemName) || (a.gradeName ?? '').localeCompare(b.gradeName ?? '') || (a.lotNo ?? '').localeCompare(b.lotNo ?? ''));
}

// ───────────────────────────── S-41 ─────────────────────────────

export interface LedgerFilter {
  itemId: string;
  zoneId?: string;
  gradeId?: string;
  from?: string;
  to?: string;
}

export interface LedgerViewRow extends LedgerRow {
  zoneName: string;
  gradeName?: string;
  lotNo?: string;
  href?: string;
}

export interface ItemLedger {
  itemId: string;
  itemName: string;
  itemCode: string;
  uom: string;
  opening: number;
  closing: number;
  totalIn: number;
  totalOut: number;
  rows: LedgerViewRow[];
}

export function itemLedger(f: LedgerFilter): ItemLedger {
  const db = getDb();
  const item = db.items[f.itemId];
  if (!item || item.plant !== activePlant()) throw new NotFoundError(`Item ${f.itemId} not found`);
  const mv = ledger.listMovements({ itemId: f.itemId, zoneId: f.zoneId || undefined, gradeId: f.gradeId || undefined });
  const l = buildLedger(mv, { from: f.from || undefined, to: f.to || undefined });
  return {
    itemId: item.id, itemName: item.name, itemCode: item.code, uom: item.uom, opening: l.opening, closing: l.closing,
    totalIn: l.totalIn, totalOut: l.totalOut,
    rows: l.rows.map((r) => ({
      ...r, zoneName: db.zones[r.zoneId]?.name ?? r.zoneId, gradeName: gradeName(r.gradeId),
      lotNo: r.lotId ? db.lots[r.lotId]?.lotNo : undefined, href: docHref(r.refType, r.refId), refNo: r.refNo ?? refLabel(r.refType, r.refId),
    })),
  };
}

/** Items of the active plant that have at least one movement (ledger picker). */
export function ledgerItems(): { itemId: string; name: string; code: string; category: Item['category']; movements: number }[] {
  const counts = new Map<string, number>();
  for (const m of ledger.listMovements()) counts.set(m.itemId, (counts.get(m.itemId) ?? 0) + 1);
  const plant = activePlant();
  return Object.values(getDb().items)
    .filter((i) => i.plant === plant)
    .map((i) => ({ itemId: i.id, name: i.name, code: i.code, category: i.category, movements: counts.get(i.id) ?? 0 }))
    .sort((a, b) => b.movements - a.movements || a.name.localeCompare(b.name));
}

// ───────────────────────────── S-42 ─────────────────────────────

export interface AvailableQuery {
  itemId: string;
  gradeId?: string;
  lotId?: string;
  zoneId: string;
}

/** Free, unblocked qty in a zone (what can be moved or issued). */
export function availableQty(q: AvailableQuery): { available: number; onHand: number; held: number; uom: string; lotBlocked: boolean } {
  const db = getDb();
  const item = db.items[q.itemId];
  const f = { itemId: q.itemId, zoneId: q.zoneId, gradeId: q.gradeId || undefined, lotId: q.lotId || undefined };
  const onHand = ledger.getStock({ ...f, reservedFor: null });
  const available = ledger.getStock({ ...f, reservedFor: null, available: true });
  return { available, onHand, held: r3(onHand - available), uom: item?.uom ?? 'kg', lotBlocked: !!(q.lotId && db.lots[q.lotId]?.blocked) };
}

/** Lots of an item (and grade) with stock in a zone, for the transfer form. */
export function lotsInZone(q: { itemId: string; gradeId?: string; zoneId: string }) {
  const db = getDb();
  return ledger.stockBalances({ itemId: q.itemId, zoneId: q.zoneId })
    .filter((r) => r.lotId && r.qty > 0 && (!q.gradeId || r.gradeId === q.gradeId))
    .map((r) => ({ lotId: r.lotId!, lotNo: db.lots[r.lotId!]?.lotNo ?? r.lotId!, qty: r.qty, blocked: r.blocked, qcStatus: db.lots[r.lotId!]?.qcStatus }));
}

export interface ZoneTransferInput {
  itemId: string;
  gradeId?: string;
  lotId?: string;
  fromZoneId: string;
  toZoneId: string;
  qty: number;
  remark?: string;
}

export function createZoneTransfer(input: ZoneTransferInput): ZoneTransfer {
  requireRole('SK', 'PH');
  const item = requireItem(input.itemId);
  const from = requireZone(input.fromZoneId, 'from');
  const to = requireZone(input.toZoneId, 'to');
  if (from.id === to.id) throw new ValidationError('From and To zones must be different');
  const qty = Number(input.qty);
  if (!Number.isFinite(qty) || qty <= 0) throw new ValidationError('Enter a quantity above zero');
  const gradeId = input.gradeId || undefined;
  const lotId = input.lotId || undefined;
  if (!lotId && hasGrades(item.id) && !gradeId) throw new ValidationError('Pick a grade');
  if (lotId) {
    const lot = getDb().lots[lotId];
    if (!lot) throw new ValidationError('Unknown lot');
    if (lot.blocked) throw new LotBlockedError(`Lot ${lot.lotNo} is on ${lot.qcStatus === 'HOLD' ? 'hold' : 'QC block'} and cannot be moved`);
  }
  const { available } = availableQty({ itemId: item.id, gradeId, lotId, zoneId: from.id });
  if (qty > available + 1e-9) throw new InsufficientStockError(`Only ${available} ${item.uom} of ${item.name} available in ${from.name}`, { available });

  return transact((db) => {
    const plant = activePlant();
    const id = newId('zt');
    const ztNo = docNumber.next(plant, 'ZT');
    const base = { itemId: item.id, gradeId, uom: item.uom, refType: 'ZT' as RefType, refId: id, refNo: ztNo };
    const outs = ledger.consumeFifo({ ...base, zoneId: from.id, lotId, qty });
    for (const o of outs) {
      const gid = o.gradeId ?? gradeId;
      ledger.postStockMovement({ ...base, gradeId: gid, zoneId: to.id, lotId: o.lotId, qty: -o.qty });
      if (o.lotId && db.lots[o.lotId] && ledger.getStock({ lotId: o.lotId, zoneId: from.id }) <= 1e-9) db.lots[o.lotId].zoneId = to.id;
    }
    const zt: ZoneTransfer = {
      id, plant, ztNo, itemId: item.id, gradeId, lotId, fromZoneId: from.id, toZoneId: to.id, qty, remark: input.remark?.trim() || undefined,
      createdAt: nowIso(),
    };
    if (!zt.remark) delete zt.remark;
    if (!zt.gradeId) delete zt.gradeId;
    if (!zt.lotId) delete zt.lotId;
    db.zoneTransfers[id] = zt;
    return zt;
  });
}

export function listTransfers() {
  const db = getDb();
  const plant = activePlant();
  return Object.values(db.zoneTransfers)
    .filter((t) => t.plant === plant)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.ztNo.localeCompare(a.ztNo))
    .map((t) => ({
      ...t, itemName: db.items[t.itemId]?.name ?? t.itemId, gradeName: gradeName(t.gradeId), uom: db.items[t.itemId]?.uom ?? 'kg',
      fromZoneName: db.zones[t.fromZoneId]?.name ?? t.fromZoneId, toZoneName: db.zones[t.toZoneId]?.name ?? t.toZoneId,
      lotNo: t.lotId ? db.lots[t.lotId]?.lotNo : undefined,
    }));
}

// ───────────────────────────── S-43 ─────────────────────────────

const CONSUMPTION_DAYS = 7;

/**
 * Average daily consumption: shift-log input over the last 7 days (excluding today)
 * divided by the days that have logs; otherwise the item master's seeded value.
 */
export function avgDailyConsumption(itemId: string, gradeId?: string): number {
  return consumptionInfo(itemId, gradeId).value;
}

function consumptionInfo(itemId: string, gradeId?: string): { value: number; source: 'SHIFT_LOGS' | 'SEEDED' } {
  const db = getDb();
  const plant = activePlant();
  const t = today();
  const from = addDays(t, -CONSUMPTION_DAYS);
  const days = new Set<string>();
  let total = 0;
  for (const l of Object.values(db.shiftLogs)) {
    if (l.plant !== plant || l.input.itemId !== itemId) continue;
    if (gradeId && l.input.gradeId !== gradeId) continue;
    if (l.date < from || l.date >= t) continue;
    days.add(l.date);
    total += l.input.kg;
  }
  if (days.size > 0) return { value: r3(total / days.size), source: 'SHIFT_LOGS' };
  const policy = db.items[itemId]?.stockPolicy?.find((p) => (p.gradeId ?? undefined) === (gradeId ?? undefined));
  return { value: policy?.avgDailyConsumption ?? 0, source: 'SEEDED' };
}

export interface LowStockRow {
  key: string;
  itemId: string;
  gradeId?: string;
  itemName: string;
  gradeName?: string;
  label: string;
  category: Item['category'];
  uom: string;
  stock: number;
  minStock: number;
  dailyConsumption: number;
  consumptionSource: 'SHIFT_LOGS' | 'SEEDED';
  daysOfCover: number;
  band: CoverBand;
  flags: 'BELOW_MIN'[];
}

export function lowStock(opts: { limit?: number; includeAll?: boolean } = {}): LowStockRow[] {
  const db = getDb();
  const plant = activePlant();
  const out: LowStockRow[] = [];
  for (const item of Object.values(db.items)) {
    if (item.plant !== plant || !item.stockPolicy?.length) continue;
    for (const p of item.stockPolicy) {
      const stock = ledger.getStock({ itemId: item.id, gradeId: p.gradeId });
      const c = consumptionInfo(item.id, p.gradeId);
      const cover = daysOfCover(stock, c.value);
      const band = coverBand(cover);
      const flags: 'BELOW_MIN'[] = stock < p.minStock ? ['BELOW_MIN'] : [];
      if (!opts.includeAll && band === 'OK' && !flags.length) continue;
      const gName = gradeName(p.gradeId);
      out.push({
        key: `${item.id}|${p.gradeId ?? ''}`, itemId: item.id, gradeId: p.gradeId, itemName: item.name, gradeName: gName,
        label: gName ? `${item.name} — ${gName}` : item.name, category: item.category, uom: item.uom, stock, minStock: p.minStock,
        dailyConsumption: c.value, consumptionSource: c.source, daysOfCover: cover, band, flags,
      });
    }
  }
  out.sort((a, b) => a.daysOfCover - b.daysOfCover || (a.minStock ? a.stock / a.minStock : 1) - (b.minStock ? b.stock / b.minStock : 1) || a.label.localeCompare(b.label));
  return opts.limit !== undefined ? out.slice(0, Math.max(0, opts.limit)) : out;
}

// ───────────────────────────── S-44 ─────────────────────────────

const storesZoneId = () => `${activePlant()}-STORES`;

export function issueItems(): { itemId: string; name: string; code: string; uom: string; stock: number }[] {
  const plant = activePlant();
  const zoneId = storesZoneId();
  return Object.values(getDb().items)
    .filter((i) => i.plant === plant && i.category === 'CONSUMABLE')
    .map((i) => ({ itemId: i.id, name: i.name, code: i.code, uom: i.uom, stock: ledger.getStock({ itemId: i.id, zoneId, reservedFor: null, available: true }) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function listMachines(): { id: string; code: string; name: string; stage: string }[] {
  const plant = activePlant();
  const db = getDb();
  const order = (s: string) => db.stages[`${plant}-${s}`]?.order ?? 99;
  return Object.values(db.machines)
    .filter((m) => m.plant === plant)
    .sort((a, b) => order(a.stage) - order(b.stage) || a.code.localeCompare(b.code))
    .map((m) => ({ id: m.id, code: m.code, name: m.name, stage: db.stages[`${plant}-${m.stage}`]?.name ?? m.stage }));
}

export interface MaterialIssueInput {
  itemId: string;
  qty: number;
  machineId: string;
  requestedBy: string;
  remark?: string;
}

export function createMaterialIssue(input: MaterialIssueInput): MaterialIssue {
  requireRole('SK', 'PH');
  const db0 = getDb();
  const item = requireItem(input.itemId);
  if (item.category !== 'CONSUMABLE') throw new ValidationError('Only consumables and spares can be issued from Stores');
  const machine = db0.machines[input.machineId];
  if (!input.machineId || !machine || machine.plant !== activePlant()) throw new ValidationError('Pick the machine the material is issued to');
  const qty = Number(input.qty);
  if (!Number.isFinite(qty) || qty <= 0) throw new ValidationError('Enter a quantity above zero');
  if (!input.requestedBy?.trim()) throw new ValidationError('Enter who requested the material');
  return transact((db) => {
    const plant = activePlant();
    const id = newId('mi');
    const miNo = docNumber.next(plant, 'MI');
    ledger.consumeFifo({ itemId: item.id, zoneId: storesZoneId(), qty, uom: item.uom, refType: 'MI', refId: id, refNo: miNo });
    const mi: MaterialIssue = {
      id, plant, miNo, itemId: item.id, qty, machineId: machine.id, requestedBy: input.requestedBy.trim(), createdAt: nowIso(),
    };
    if (input.remark?.trim()) mi.remark = input.remark.trim();
    db.materialIssues[id] = mi;
    return mi;
  });
}

export function listIssues() {
  const db = getDb();
  const plant = activePlant();
  return Object.values(db.materialIssues)
    .filter((m) => m.plant === plant)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.miNo.localeCompare(a.miNo))
    .map((m) => ({
      ...m, itemName: db.items[m.itemId]?.name ?? m.itemId, uom: db.items[m.itemId]?.uom ?? 'nos',
      machineName: db.machines[m.machineId]?.name ?? m.machineId, machineCode: db.machines[m.machineId]?.code ?? '',
    }));
}

/** A readable label for documents without a number (shift logs) so the ledger never shows a raw id. */
function refLabel(refType: RefType, refId: string): string | undefined {
  const db = getDb();
  if (refType === 'SHIFT_LOG') {
    const log = db.shiftLogs?.[refId];
    if (log) return `${db.machines[log.machineId]?.name ?? log.machineId} · Shift ${log.shift}`;
  }
  return undefined;
}

/** S-70: customer master (on the shared party master) and the plant price list. */
import { ValidationError, NotFoundError } from '@/lib/errors';
import { isValidGSTIN, normaliseGSTIN, stateFromGSTIN } from '@/lib/gstin';
import { getDb, newId, transact } from '@/store/db';
import { activePlant, requireRole } from '@/store/session';
import { today } from '@/lib/time';
import { stockBalances } from '@/lib/stock';
import { createParty, getParty, listParties, updateParty } from '@/modules/masters/parties.service';
import { getItem, zoneId } from '@/modules/masters/masters.service';
import type { Address, Party, PriceListEntry } from '@/types';

export const SALES_ROLES = ['SD', 'PH'] as const;

export interface CustomerInput {
  name: string;
  gstin?: string;
  billingAddress: Address;
  /** Copy billing to shipping (TC-S70-03). Default true. */
  shippingSameAsBilling?: boolean;
  shippingAddress?: Address;
  contactPerson?: string;
  mobile?: string;
  paymentTermsDays?: number;
}

/** Trade customers (scrap buyers are kind SCRAP_BUYER and listed separately, S-76). */
export const listCustomers = (q?: string): Party[] => listParties({ type: 'customer', kind: 'CUSTOMER', q });

export function getCustomer(id: string): Party {
  const p = getParty(id);
  if (p.type !== 'customer' || p.plant !== activePlant()) throw new NotFoundError(`Customer ${id} not found`);
  return p;
}

/** Place of supply for GST: the SHIPPING address state, else the customer's state (TC-S75-03). */
export const placeOfSupply = (c: Party): string => c.shippingAddress?.stateCode || c.billingAddress?.stateCode || c.stateCode;

function toParty(input: CustomerInput) {
  const gstin = input.gstin?.trim() ? normaliseGSTIN(input.gstin) : undefined;
  if (gstin && !isValidGSTIN(gstin)) throw new ValidationError('Enter a valid 15-character GSTIN', { field: 'gstin' });
  if (!input.billingAddress?.line1?.trim() || !input.billingAddress.city?.trim()) throw new ValidationError('Billing address and city are required', { field: 'billingAddress' });
  const stateCode = gstin ? stateFromGSTIN(gstin)!.code : input.billingAddress.stateCode;
  if (!stateCode) throw new ValidationError('Select the state', { field: 'stateCode' });
  const billingAddress: Address = { ...input.billingAddress, stateCode };
  const same = input.shippingSameAsBilling !== false;
  const shippingAddress: Address = same ? { ...billingAddress } : { ...input.shippingAddress! };
  if (!same && (!shippingAddress?.line1?.trim() || !shippingAddress.city?.trim() || !shippingAddress.stateCode)) {
    throw new ValidationError('Complete the shipping address', { field: 'shippingAddress' });
  }
  if (input.paymentTermsDays !== undefined && (input.paymentTermsDays < 0 || !Number.isInteger(input.paymentTermsDays))) {
    throw new ValidationError('Payment terms must be whole days', { field: 'paymentTermsDays' });
  }
  return {
    type: 'customer' as const, kind: 'CUSTOMER' as const, name: input.name, town: billingAddress.city,
    gstRegistered: !!gstin, gstin, stateCode, billingAddress, shippingAddress,
    contactPerson: input.contactPerson?.trim() || undefined, mobile: input.mobile?.trim() || undefined,
    paymentTermsDays: input.paymentTermsDays,
  };
}

export function createCustomer(input: CustomerInput & { id?: string }): Party {
  requireRole(...SALES_ROLES);
  return createParty({ ...toParty(input), id: input.id });
}

export function updateCustomer(id: string, input: CustomerInput): Party {
  requireRole(...SALES_ROLES);
  getCustomer(id);
  return updateParty(id, toParty(input));
}

// ───────────── Price list ─────────────

export interface PriceInput {
  itemId: string;
  gradeId?: string;
  uom: string;
  rate: number;
  effectiveFrom: string;
}

/**
 * Rate effective on `date`: the entry with the latest effectiveFrom ≤ date for the exact
 * grade; an item-level entry (no grade) is the fallback. null → ask for a manual rate.
 */
export function priceForIn(entries: PriceListEntry[], itemId: string, gradeId: string | undefined, date: string): number | null {
  const pick = (g: string | undefined) =>
    entries
      .filter((e) => e.itemId === itemId && (e.gradeId ?? undefined) === g && e.effectiveFrom <= date)
      .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0];
  const hit = (gradeId ? pick(gradeId) : undefined) ?? pick(undefined);
  return hit ? hit.rate : null;
}

const plantPrices = (): PriceListEntry[] => Object.values(getDb().priceList).filter((e) => e.plant === activePlant());

export const priceFor = (itemId: string, gradeId?: string, date: string = today()): number | null =>
  priceForIn(plantPrices(), itemId, gradeId, date);

export interface PriceRow extends PriceListEntry {
  /** The entry in force today for its item × grade. */
  current: boolean;
  /** Not yet effective. */
  upcoming: boolean;
}

export function listPriceList(): PriceRow[] {
  const t = today();
  const all = plantPrices();
  const currentIds = new Set<string>();
  const groups = new Map<string, PriceListEntry[]>();
  for (const e of all) {
    const k = `${e.itemId}|${e.gradeId ?? ''}`;
    groups.set(k, [...(groups.get(k) ?? []), e]);
  }
  for (const g of groups.values()) {
    const cur = g.filter((e) => e.effectiveFrom <= t).sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0];
    if (cur) currentIds.add(cur.id);
  }
  return all
    .map((e) => ({ ...e, current: currentIds.has(e.id), upcoming: e.effectiveFrom > t }))
    .sort((a, b) => a.itemId.localeCompare(b.itemId) || (a.gradeId ?? '').localeCompare(b.gradeId ?? '') || b.effectiveFrom.localeCompare(a.effectiveFrom));
}

export function addPrice(input: PriceInput): PriceListEntry {
  requireRole(...SALES_ROLES);
  const item = getItem(input.itemId);
  if (!(input.rate > 0)) throw new ValidationError('Rate must be more than ₹0', { field: 'rate' });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.effectiveFrom)) throw new ValidationError('Enter the effective-from date', { field: 'effectiveFrom' });
  if (input.gradeId && getDb().grades[input.gradeId]?.itemId !== item.id) throw new ValidationError('Grade does not belong to the item', { field: 'gradeId' });
  return transact((db) => {
    const dup = Object.values(db.priceList).find((e) => e.plant === activePlant() && e.itemId === input.itemId && (e.gradeId ?? '') === (input.gradeId ?? '') && e.effectiveFrom === input.effectiveFrom);
    const entry: PriceListEntry = {
      id: dup?.id ?? newId('pl'), plant: activePlant(), itemId: input.itemId, gradeId: input.gradeId || undefined,
      uom: input.uom || item.uom, rate: Math.round(input.rate * 100) / 100, effectiveFrom: input.effectiveFrom,
    };
    if (!entry.gradeId) delete entry.gradeId;
    db.priceList[entry.id] = entry;
    return entry;
  });
}

// ───────────── FG stock (quote / SO hints) ─────────────

export interface FgStockRow {
  itemId: string;
  gradeId?: string;
  qty: number;
}

/** Free, QC-passed, unblocked FG Godown stock by item × grade. */
export function fgStock(): FgStockRow[] {
  const lots = getDb().lots;
  const zone = zoneId('FG_GODOWN');
  const out = new Map<string, FgStockRow>();
  for (const b of stockBalances({ zoneId: zone, available: true, reservedFor: null })) {
    if (b.lotId && lots[b.lotId]?.qcStatus !== 'PASSED') continue;
    const k = `${b.itemId}|${b.gradeId ?? ''}`;
    const r = out.get(k) ?? { itemId: b.itemId, gradeId: b.gradeId, qty: 0 };
    r.qty += b.qty;
    out.set(k, r);
  }
  return [...out.values()].filter((r) => r.qty > 0);
}

/** Total free FG stock for one item × grade. */
export const fgStockFor = (itemId: string, gradeId?: string): number =>
  fgStock().filter((r) => r.itemId === itemId && (!gradeId || r.gradeId === gradeId)).reduce((s, r) => s + r.qty, 0);


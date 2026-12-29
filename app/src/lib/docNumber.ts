import { transact } from '@/store/db';
import { istWall } from './time';
import type { PlantCode } from '@/types';

/** Indian financial year (April–March) as "26-27". */
export function financialYear(d: Date): string {
  const w = istWall(d);
  const y = w.getUTCFullYear();
  const start = w.getUTCMonth() >= 3 ? y : y - 1;
  return `${String(start % 100).padStart(2, '0')}-${String((start + 1) % 100).padStart(2, '0')}`;
}

/**
 * Document types in use. Add new ones here (append only).
 * SR scrap receipt · GPI/GPO/GPR/GPS gate passes · WS (retired: old scrap weigh slips) · PO · GRN · PB purchase bill ·
 * SIV self-invoice · LOT · ZT zone transfer · MI material issue · PR · PRO production order ·
 * QT quote · SO · DN dispatch note · INV tax invoice · SINV scrap invoice ·
 * Accounts vouchers: DE direct expense · PV payment · RV receipt · JV journal · DBN debit note · CRN credit note · WBS weigh slip (every slip, register or Scrap receipt)
 */
export type DocType =
  | 'SR' | 'GPI' | 'GPO' | 'GPR' | 'GPS' | 'WS' | 'PO' | 'GRN' | 'PB' | 'SIV' | 'LOT' | 'ZT' | 'MI' | 'PR'
  | 'PRO' | 'QT' | 'SO' | 'DN' | 'INV' | 'SINV' | 'DE' | 'PV' | 'RV' | 'JV' | 'DBN' | 'CRN' | 'WBS' | (string & {});

export const docNumber = {
  /** next('PLX', 'GRN', date) → 'PLX/GRN/26-27/0001'. Sequence per plant × type × FY. */
  next(plant: PlantCode, type: DocType, date: Date = new Date()): string {
    const fy = financialYear(date);
    const key = `doc:${plant}/${type}/${fy}`;
    return transact((db) => {
      const n = (db.counters[key] ?? 0) + 1;
      db.counters[key] = n;
      return `${plant}/${type}/${fy}/${String(n).padStart(4, '0')}`;
    });
  },
};

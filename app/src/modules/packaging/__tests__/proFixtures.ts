/** Test helpers for S-63 / S-64: SOs inserted directly (the sales API is built by another lane). */
import { getDb, transact } from '@/store/db';
import { emit } from '@/lib/events';
import { postStockMovement } from '@/lib/stock';
import { asRole } from '@/test/helpers';
import { submitShiftLog, type ShiftLogInput } from '@/modules/production/service';
import type { BagSpec, Party, SalesOrder, SalesOrderLine } from '@/types';

export const STD_SPEC: BagSpec = { widthMm: 600, lengthMm: 740, gsm: 70, colour: 'White', laminated: true, printColours: 2, artworkRef: 'ART-HCW-01' };

export function customer(): Party {
  const p: Party = { id: 'C-01', plant: 'PLM', type: 'customer', kind: 'CUSTOMER', name: 'Himalaya Cement Works', town: 'Dehradun', gstRegistered: false, stateCode: '05', createdAt: new Date().toISOString() };
  transact((db) => { db.parties[p.id] = p; });
  return p;
}

let n = 0;
export function line(itemId: string, qty: number, bagSpec?: BagSpec): SalesOrderLine {
  n += 1;
  return { id: `sol_t${n}`, itemId, qty, uom: 'nos', rate: 9.5, ...(bagSpec && { bagSpec }), dispatchedQty: 0, invoicedQty: 0, status: 'OPEN' };
}

/** Insert a CONFIRMED PLM sales order and emit so.confirmed inside the same transaction (as S-72 does). */
export function confirmSo(lines: SalesOrderLine[], soNo = 'PLM/SO/26-27/0001'): SalesOrder {
  const c = getDb().parties['C-01'] ?? customer();
  return transact((db) => {
    const so: SalesOrder = { id: `so_${soNo.slice(-4)}`, plant: 'PLM', soNo, customerId: c.id, date: '2026-12-23', dueDate: '2027-01-05', status: 'CONFIRMED', lines, createdAt: new Date().toISOString() };
    db.salesOrders[so.id] = so;
    emit('so.confirmed', { soId: so.id });
    return db.salesOrders[so.id];
  });
}

export const standardSo = () => confirmSo([line('CEMENT_BAG_50_PRINTED', 10000, STD_SPEC)]);

export function opening(itemId: string, qty: number, zone = 'WIP', gradeId?: string) {
  const uom = getDb().items[itemId].uom;
  postStockMovement({ plant: 'PLM', itemId, gradeId, zoneId: `PLM-${zone}`, qty, uom, refType: 'OPENING', refId: `open-${itemId}` });
}

let day = 0;
/** Log one shift on a PLM machine (unique date per call). */
export function logShift(machine: string, input: { itemId: string; gradeId?: string; kg: number }, output: { itemId: string; gradeId?: string; kg: number; pieces?: number }, productionOrderId?: string) {
  asRole('SS', 'PLM');
  day += 1;
  const date = `2026-12-${String(1 + (day % 22)).padStart(2, '0')}`;
  const shift = (['A', 'B', 'C'] as const)[Math.floor(day / 22) % 3];
  const i: ShiftLogInput = { date, shift, machineId: `PLM-${machine}`, input, output, waste: [{ type: 'DISPOSAL' as const, kg: Math.max(0, Math.round((input.kg - output.kg) * 1000) / 1000) }].filter((w) => w.kg > 0), downtime: [], productionOrderId };
  return submitShiftLog(i);
}

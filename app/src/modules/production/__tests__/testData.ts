import { postStockMovement } from '@/lib/stock';
import { transact } from '@/store';
import type { ShiftLogInput } from '../service';

/** Standard shift log (.scratch/erp-prototype/test-cases/README.md): Wash Line 2, 12,400 kg Clear bales → 10,250 kg Natural flakes. */
export const STANDARD: ShiftLogInput = {
  date: '2026-12-23',
  shift: 'A',
  machineId: 'PLX-HW-02',
  input: { itemId: 'PET_BALES', gradeId: 'CLEAR', kg: 12400 },
  output: { itemId: 'PET_FLAKES', gradeId: 'FLK_NATURAL', kg: 10250 },
  waste: [
    { type: 'SELLABLE', itemId: 'SCRAP_LABELS_CAPS', kg: 1100 },
    { type: 'DISPOSAL', kg: 750 },
    { type: 'REUSABLE', itemId: 'REUSABLE_PET', kg: 300 },
  ],
  downtime: [],
};

/** `empty` fixture + Clear PET bales opening stock (keeps lot numbering at 0001). */
export function seedBales(kg = 90000) {
  transact(() => {
    postStockMovement({ plant: 'PLX', itemId: 'PET_BALES', gradeId: 'CLEAR', zoneId: 'PLX-BALE_YARD', qty: kg, uom: 'kg', refType: 'OPENING', refId: 'test' });
  });
}

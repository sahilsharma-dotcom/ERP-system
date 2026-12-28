import type { ApprovalItem, GatePass, Grade, Item, Lot, Machine, Party, Plant, ScrapReceipt, ShiftLog, StockMovement, Zone } from '@/types';

/** TC-S01-36: a fixture of every core entity must type-check (`npm run typecheck` guards this). */
const now = '2026-12-23T04:30:00.000Z';
export const FIXTURE = {
  plant: { code: 'PLX', name: 'Pashupati Polytex', legalName: 'x', division: 'Recycling', city: 'Kashipur', stateCode: '05', gstin: '05AAACP0000A1Z5', docPrefix: 'PLX' } satisfies Plant,
  party: { id: 'D-01', plant: 'PLX', type: 'supplier', kind: 'SCRAP_DEALER', name: 'Gupta Traders', town: 'Rudrapur', gstRegistered: false, stateCode: '05', createdAt: now } satisfies Party,
  item: { id: 'PET_BALES', plant: 'PLX', code: 'x', name: 'x', category: 'RM', uom: 'kg', hsn: '3915', gstRate: 5, defaultZone: 'BALE_YARD' } satisfies Item,
  grade: { id: 'CLEAR', itemId: 'PET_BALES', name: 'Clear PET', sort: 1 } satisfies Grade,
  zone: { id: 'PLX-BALE_YARD', plant: 'PLX', code: 'BALE_YARD', name: 'Bale Yard', sort: 1 } satisfies Zone,
  machine: { id: 'PLX-HW-02', plant: 'PLX', code: 'HW-02', name: 'Wash Line 2', stage: 'HOT_WASH', capacityKgHr: 4000, targetYield: 85, status: 'RUNNING' } satisfies Machine,
  lot: { id: 'l', plant: 'PLX', lotNo: 'PLX/LOT/26-27/0001', itemId: 'PET_FLAKES', qty: 1, zoneId: 'PLX-WIP', source: 'SHIFT_LOG', sourceId: 's', producedAt: now, qcStatus: 'PENDING', blocked: false, qcHistory: [] } satisfies Lot,
  movement: { id: 'm', plant: 'PLX', itemId: 'PET_BALES', zoneId: 'PLX-BALE_YARD', qty: 1, uom: 'kg', refType: 'GRN', refId: 'g', at: now } satisfies StockMovement,
  gatePass: { id: 'gp', plant: 'PLX', passNo: 'PLX/GPI/26-27/0001', type: 'INWARD', status: 'INSIDE', createdAt: now } satisfies GatePass,
  receipt: { id: 'sr', plant: 'PLX', receiptNo: 'PLX/SR/26-27/0001', status: 'AT_GATE', statusAt: now, dealerId: 'D-01', vehicleNo: 'UK06AB1234', driverName: 'Ramesh Kumar', driverMobile: '9876543210', materialType: 'PET bales', gatePassId: 'gp', inAt: now, lines: [], history: [] } satisfies ScrapReceipt,
  shiftLog: { id: 'sl', plant: 'PLX', date: '2026-12-23', shift: 'A', machineId: 'PLX-HW-02', stage: 'HOT_WASH', input: { itemId: 'PET_BALES', gradeId: 'CLEAR', zoneId: 'PLX-BALE_YARD', kg: 12400 }, output: { itemId: 'PET_FLAKES', gradeId: 'FLK_NATURAL', kg: 10250 }, waste: [], downtime: [], yieldPct: 82.66, unaccountedKg: 0, supervisor: 'x', createdAt: now } satisfies ShiftLog,
  approval: { id: 'a', plant: 'PLX', type: 'SCRAP_RATE', title: 't', refType: 'SCRAP_RECEIPT', refId: 'sr', raisedBy: 'PO', raisedAt: now, keyValue: 1, status: 'PENDING' } satisfies ApprovalItem,
};

describe('domain contracts (S-01 AC1)', () => {
  it('TC-S01-36 a fixture of every entity compiles', () => {
    expect(Object.keys(FIXTURE)).toHaveLength(12);
  });
});

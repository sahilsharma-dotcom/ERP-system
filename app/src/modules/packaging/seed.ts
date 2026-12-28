/**
 * Packaging-lane extras for the `laminators` fixture (all dates relative to ctx.now, deterministic):
 * - RM suppliers, PLM opening stock (RM Store, WIP, Stores, a little FG)
 * - 30 days of Lamination Line 1 shift logs (the production seed covers the other stages)
 * - purchase requests, pre-facto POs (open / partly received / closed), GRNs (one awaiting RM QC), a truck inside against a PO
 * - (when PLM customers exist, i.e. `demo`) two MTO sales orders with production orders, one in progress
 */
import type { DbDraft } from '@/store/db';
import { newId } from '@/store/db';
import type { SeedContext } from '@/data/seed.registry';
import { docNumber } from '@/lib/docNumber';
import { postStockMovement } from '@/lib/stock';
import { addDays, istAt } from '@/lib/time';
import { seededRandom } from '@/lib/utils';
import type { BagSpec, GatePass, Grn, Lot, Party, PurchaseOrder, PurchaseRequest, SalesOrder, ShiftCode, ShiftLog } from '@/types';
import { createProductionOrdersFor, recomputePro } from './pro.service';
import { fabricPerBagKg } from './logic';

const P = 'PLM' as const;

const SUPPLIERS: (Omit<Party, 'plant' | 'type' | 'createdAt'>)[] = [
  { id: 'PLM-SUP-01', kind: 'RM_SUPPLIER', name: 'Kumaon Polymers', town: 'Rudrapur', mobile: '9837012345', gstRegistered: true, gstin: '05AAKCK4821M1Z3', stateCode: '05', contactPerson: 'Naveen Pant', paymentTermsDays: 30, billingAddress: { line1: 'Plot 22, SIDCUL Sector 9', city: 'Rudrapur', stateCode: '05', pincode: '263153' } },
  { id: 'PLM-SUP-02', kind: 'RM_SUPPLIER', name: 'Ganga Petrochem Traders', town: 'Meerut', mobile: '9412098765', gstRegistered: true, gstin: '09AAGCG3390L1Z1', stateCode: '09', contactPerson: 'Sanjay Goel', paymentTermsDays: 45, billingAddress: { line1: '14, Partapur Industrial Area', city: 'Meerut', stateCode: '09', pincode: '250103' } },
  { id: 'PLM-SUP-03', kind: 'RM_SUPPLIER', name: 'Doon Masterbatch Industries', town: 'Dehradun', mobile: '9897054321', gstRegistered: true, gstin: '05AADFD7712P1Z8', stateCode: '05', contactPerson: 'Ritu Negi', paymentTermsDays: 30, billingAddress: { line1: 'Selaqui Industrial Area, Phase II', city: 'Dehradun', stateCode: '05', pincode: '248011' } },
  { id: 'PLM-SUP-04', kind: 'SERVICE', name: 'Shivalik Packaging Supplies', town: 'Haridwar', mobile: '9758011223', gstRegistered: true, gstin: '05ABHFS5521Q1Z6', stateCode: '05', contactPerson: 'Anil Chauhan', paymentTermsDays: 15, billingAddress: { line1: 'Sector 6A, SIDCUL Haridwar', city: 'Haridwar', stateCode: '05', pincode: '249403' } },
];

type Opening = [itemId: string, zone: string, qty: number, gradeId?: string];
const OPENING: Opening[] = [
  ['PP_RAFFIA', 'RM_STORE', 68000], ['HDPE_GRANULES', 'RM_STORE', 22500], ['CALCIUM_FILLER', 'RM_STORE', 9200],
  ['MASTERBATCH', 'RM_STORE', 850, 'MB_YELLOW'], ['MASTERBATCH', 'RM_STORE', 420, 'MB_RED'], ['MASTERBATCH', 'RM_STORE', 380, 'MB_BLUE'],
  ['INK', 'RM_STORE', 640], ['THREAD', 'RM_STORE', 1150], ['BOPP_FILM', 'RM_STORE', 3400],
  ['MIX_COMPOUND', 'WIP', 4800], ['TAPE', 'WIP', 3600, 'TAPE_NAT'], ['TAPE', 'WIP', 1200, 'TAPE_WHT'],
  ['FABRIC', 'WIP', 450, 'FAB_24_70_NAT'], ['FABRIC', 'WIP', 1800, 'FAB_30_80_WHT'], ['FABRIC', 'WIP', 960, 'FAB_36_90_YEL'],
  ['LAM_FABRIC', 'WIP', 1400], ['PRINTED_FABRIC', 'WIP', 900], ['BAGS_LOOSE', 'WIP', 520],
  ['SPARE_LOOM_SHUTTLE', 'STORES', 24], ['SPARE_DIE_HEATER', 'STORES', 30], ['SPARE_NEEDLE', 'STORES', 60],
  ['SUGAR_BAG_50', 'FG_GODOWN', 12000], ['FIBC_1000', 'FG_GODOWN', 60],
];

const SHIFT_END: Record<ShiftCode, number> = { A: 14, B: 22, C: 30 };

function opening(db: DbDraft, ctx: SeedContext): void {
  const at = istAt(addDays(ctx.today, -31), 6).toISOString();
  for (const [itemId, zone, qty, gradeId] of OPENING) {
    const item = db.items[itemId];
    if (!item) continue;
    postStockMovement({ plant: P, itemId, gradeId, zoneId: `${P}-${zone}`, qty, uom: item.uom, refType: 'OPENING', refId: 'packaging.opening', refNo: 'Opening balance', at });
  }
}

function laminationLogs(db: DbDraft, ctx: SeedContext): void {
  const m = db.machines['PLM-LM-01'];
  if (!m) return;
  const rnd = seededRandom(2026_60);
  const sup: Record<ShiftCode, string> = { A: 'Manoj Bhatt', B: 'Vikram Rawat', C: 'Kailash Pant' };
  for (let back = 30; back >= 1; back--) {
    const date = addDays(ctx.today, -back);
    for (const shift of ['A', 'B', 'C'] as ShiftCode[]) {
      const inputKg = Math.round((3200 + rnd() * 900) / 10) * 10;
      const y = Math.min(99.5, m.targetYield + (rnd() * 2 - 1) * 1.6);
      const outputKg = Math.round((inputKg * y) / 100 / 5) * 5;
      const loss = inputKg - outputKg;
      const unacc = Math.round(loss * 0.05);
      const sell = Math.round((loss - unacc) * 0.8);
      const dt = rnd() < 0.12 ? [{ minutes: 30 + Math.floor(rnd() * 4) * 15, reason: 'Changeover' as const }] : [];
      const log: ShiftLog = {
        id: newId('sl'), plant: P, date, shift, machineId: m.id, stage: m.stage,
        input: { itemId: 'FABRIC', gradeId: 'FAB_30_80_WHT', zoneId: `${P}-WIP`, kg: inputKg },
        output: { itemId: 'LAM_FABRIC', kg: outputKg },
        waste: [{ type: 'SELLABLE', itemId: 'SCRAP_CUTTING', kg: sell }, ...(loss - unacc - sell > 0 ? [{ type: 'DISPOSAL' as const, kg: loss - unacc - sell }] : [])],
        downtime: dt, yieldPct: Math.round((outputKg / inputKg) * 10000) / 100, unaccountedKg: unacc, supervisor: sup[shift], seeded: true,
        createdAt: new Date(istAt(date, SHIFT_END[shift]).getTime() + (8 + Math.floor(rnd() * 20)) * 60000).toISOString(),
      };
      db.shiftLogs[log.id] = log;
    }
  }
}

function purchasing(db: DbDraft, ctx: SeedContext): void {
  const day = (n: number) => addDays(ctx.today, n);
  const at = (n: number, h = 11, mi = 0) => istAt(day(n), h, mi).toISOString();
  const pr = (itemId: string, qty: number, requiredBy: string, by: string, created: number): PurchaseRequest => {
    const p: PurchaseRequest = { id: newId('pr'), plant: P, prNo: docNumber.next(P, 'PR', istAt(day(created), 10)), itemId, qty, requiredBy, requestedBy: by, status: 'OPEN', createdAt: at(created, 10) };
    db.purchaseRequests[p.id] = p;
    return p;
  };
  const po = (p: PurchaseRequest, supplierId: string, rate: number, created: number, delivery: number): PurchaseOrder => {
    const item = db.items[p.itemId];
    const o: PurchaseOrder = {
      id: newId('po'), plant: P, poNo: docNumber.next(P, 'PO', istAt(day(created), 12)), postFacto: false, supplierId, date: day(created), deliveryDate: day(delivery),
      terms: 'Delivery at our Kashipur works, freight included. Payment 30 days from GRN. Material subject to our QC.', status: 'OPEN',
      lines: [{ itemId: p.itemId, qty: p.qty, uom: item.uom, rate, gstRate: item.gstRate, receivedQty: 0 }], prId: p.id, createdAt: at(created, 12),
    };
    db.purchaseOrders[o.id] = o;
    p.status = 'CONVERTED';
    p.poId = o.id;
    return o;
  };
  const grn = (o: PurchaseOrder, qty: number, when: number, passed: boolean, vehicle: string): Grn => {
    const l = o.lines[0];
    const item = db.items[l.itemId];
    const id = newId('grn');
    const grnNo = docNumber.next(P, 'GRN', istAt(day(when), 15));
    const t = at(when, 15, 20);
    const gp: GatePass = {
      id: newId('gp'), plant: P, passNo: docNumber.next(P, 'GPI', istAt(day(when), 13)), type: 'INWARD', status: 'CLOSED', vehicleNo: vehicle,
      driverName: 'Sohan Lal', partyId: o.supplierId, refType: 'PO', refId: o.id, materialType: item.name, approxQty: qty, inAt: at(when, 13, 5), outAt: at(when, 16, 40), createdAt: at(when, 13, 5),
    };
    db.gatePasses[gp.id] = gp;
    const lotId = newId('lot');
    const lot: Lot = {
      id: lotId, plant: P, lotNo: docNumber.next(P, 'LOT', istAt(day(when), 15)), itemId: item.id, qty, zoneId: `${P}-RM_STORE`, source: 'GRN', sourceId: id,
      producedAt: t, qcStatus: passed ? 'PASSED' : 'PENDING', blocked: !passed,
      qcHistory: passed ? [{ decision: 'PASS', remarks: 'MFI and moisture within spec', inspector: 'Pooja Joshi', at: at(when, 17, 10) }] : [],
    };
    db.lots[lotId] = lot;
    postStockMovement({ plant: P, itemId: item.id, zoneId: `${P}-RM_STORE`, lotId, qty, uom: item.uom, refType: 'GRN', refId: id, refNo: grnNo, at: t });
    l.receivedQty += qty;
    o.status = l.receivedQty >= l.qty ? 'CLOSED' : 'PARTLY_RECEIVED';
    const g: Grn = { id, plant: P, grnNo, poId: o.id, supplierId: o.supplierId, zoneId: `${P}-RM_STORE`, date: day(when), lines: [{ itemId: item.id, qty, rate: l.rate, lotId, status: 'OK' }], qcStatus: passed ? 'PASSED' : 'PENDING', gatePassId: gp.id, createdAt: t };
    db.grns[id] = g;
    return g;
  };

  const raffia = po(pr('PP_RAFFIA', 20000, day(-9), 'Harish Chand', -14), 'PLM-SUP-01', 98.5, -13, -10);
  grn(raffia, 20000, -10, true, 'UK06CB2231');
  const filler = po(pr('CALCIUM_FILLER', 15000, day(2), 'Harish Chand', -6), 'PLM-SUP-02', 9.8, -5, 1);
  grn(filler, 6000, -1, false, 'UP15DT7781');
  const hdpe = po(pr('HDPE_GRANULES', 8000, day(3), 'Vikram Rawat', -3), 'PLM-SUP-01', 104, -2, 2);
  po(pr('BOPP_FILM', 2000, day(5), 'Harish Chand', -2), 'PLM-SUP-02', 165, -1, 4);
  po(pr('THREAD', 500, day(6), 'Manoj Bhatt', -1), 'PLM-SUP-04', 210, 0, 5);
  pr('INK', 300, day(7), 'Vikram Rawat', 0);
  pr('MASTERBATCH', 600, day(8), 'Manoj Bhatt', 0);

  // A truck with the HDPE granules is at the gate right now, waiting for the store keeper's GRN.
  const gp: GatePass = {
    id: newId('gp'), plant: P, passNo: docNumber.next(P, 'GPI', istAt(ctx.today, 8)), type: 'INWARD', status: 'INSIDE', vehicleNo: 'UK06CA4417', driverName: 'Jagdish Prasad',
    driverMobile: '9917345678', partyId: hdpe.supplierId, refType: 'PO', refId: hdpe.id, materialType: db.items.HDPE_GRANULES.name, approxQty: 8000,
    inAt: new Date(ctx.now.getTime() - 75 * 60000).toISOString(), createdAt: new Date(ctx.now.getTime() - 75 * 60000).toISOString(),
  };
  db.gatePasses[gp.id] = gp;
}

/** S-60 extras for the `laminators` fixture. */
export function buildLaminatorsExtras(db: DbDraft, ctx: SeedContext): void {
  for (const s of SUPPLIERS) {
    if (db.parties[s.id]) continue;
    db.parties[s.id] = { ...s, plant: P, type: 'supplier', createdAt: istAt(addDays(ctx.today, -400), 10).toISOString() };
  }
  opening(db, ctx);
  laminationLogs(db, ctx);
  purchasing(db, ctx);
}

const CEMENT_SPEC: BagSpec = { widthMm: 600, lengthMm: 740, gsm: 70, colour: 'White', laminated: true, printColours: 2, artworkRef: 'ART-SCC-01' };
const BOPP_SPEC: BagSpec = { widthMm: 500, lengthMm: 800, gsm: 90, colour: 'White', laminated: true, printColours: 4, artworkRef: 'ART-TAF-07' };

/** MTO orders + production orders — only when PLM customers are seeded (the `demo` fixture). */
export function buildLaminatorsOrders(db: DbDraft, ctx: SeedContext): void {
  // Back-fill: any confirmed PLM SO seeded without the event gets its production orders.
  for (const so of Object.values(db.salesOrders)) {
    if (so.plant === P && ['CONFIRMED', 'IN_PRODUCTION', 'READY'].includes(so.status)) createProductionOrdersFor(so.id);
  }
  const cust = (id: string) => (db.parties[id]?.plant === P ? db.parties[id] : undefined);
  const a = cust('CM-01');
  const b = cust('CM-02');
  if (!a || !b) return;
  const rate = (itemId: string, fallback: number) => Object.values(db.priceList).filter((p) => p.plant === P && p.itemId === itemId).sort((x, y) => y.effectiveFrom.localeCompare(x.effectiveFrom))[0]?.rate ?? fallback;
  const mk = (customerId: string, daysAgo: number, due: number, itemId: string, qty: number, spec: BagSpec): SalesOrder => {
    const date = addDays(ctx.today, -daysAgo);
    const r = rate(itemId, 8);
    const so: SalesOrder = {
      id: newId('so'), plant: P, soNo: docNumber.next(P, 'SO', istAt(date, 12)), customerId, date, dueDate: addDays(ctx.today, due), status: 'CONFIRMED',
      lines: [{ id: newId('sol'), itemId, qty, uom: 'nos', rate: r, listRate: r, discountPct: 0, bagSpec: spec, dispatchedQty: 0, invoicedQty: 0, status: 'OPEN' }],
      createdAt: istAt(date, 12).toISOString(),
    };
    db.salesOrders[so.id] = so;
    createProductionOrdersFor(so.id);
    return so;
  };
  const so1 = mk(a.id, 4, 6, 'CEMENT_BAG_50_PRINTED', 10000, CEMENT_SPEC);
  mk(b.id, 1, 12, 'BOPP_BAG_25', 50000, BOPP_SPEC);

  // Progress on the cement order: laminated + printed + stitched on recent shifts (seeded logs, no stock).
  const proId = so1.lines[0].productionOrderId!;
  const perBag = fabricPerBagKg(CEMENT_SPEC);
  const existingLam = Object.values(db.shiftLogs).filter((l) => l.machineId === 'PLM-LM-01' && l.date >= addDays(ctx.today, -3)).sort((x, y) => x.createdAt.localeCompare(y.createdAt));
  // Two recent lamination shifts ran this order (fabric issued 24" · 70 GSM natural).
  existingLam.slice(0, 2).forEach((l, i) => {
    const bags = i === 0 ? 5200 : 4800;
    const outKg = Math.round(bags * perBag * 100) / 100;
    const inKg = Math.round(outKg * 1.025 * 100) / 100;
    l.productionOrderId = proId;
    l.input = { itemId: 'FABRIC', gradeId: 'FAB_24_70_NAT', zoneId: `${P}-WIP`, kg: inKg };
    l.output = { itemId: 'LAM_FABRIC', kg: outKg, pieces: bags };
    l.waste = [{ type: 'SELLABLE', itemId: 'SCRAP_CUTTING', kg: Math.round((inKg - outKg) * 100) / 100 }];
    l.unaccountedKg = 0;
    l.yieldPct = Math.round((outKg / inKg) * 10000) / 100;
  });
  const add = (machineId: string, back: number, shift: ShiftCode, inItem: string, outItem: string, bags: number) => {
    const date = addDays(ctx.today, -back);
    const outKg = Math.round(bags * perBag * 100) / 100;
    const inKg = Math.round(outKg * 1.02 * 100) / 100;
    const m = db.machines[machineId];
    const log: ShiftLog = {
      id: newId('sl'), plant: P, date, shift, machineId, stage: m.stage, input: { itemId: inItem, zoneId: `${P}-WIP`, kg: inKg },
      output: { itemId: outItem, kg: outKg, pieces: bags }, waste: [{ type: 'SELLABLE', itemId: 'SCRAP_CUTTING', kg: Math.round((inKg - outKg) * 100) / 100 }], downtime: [],
      yieldPct: Math.round((outKg / inKg) * 10000) / 100, unaccountedKg: 0, supervisor: shift === 'A' ? 'Manoj Bhatt' : 'Vikram Rawat', productionOrderId: proId, seeded: true,
      createdAt: new Date(istAt(date, SHIFT_END[shift]).getTime() + 12 * 60000).toISOString(),
    };
    db.shiftLogs[log.id] = log;
  };
  add('PLM-PR-02', 2, 'A', 'LAM_FABRIC', 'PRINTED_FABRIC', 3800);
  add('PLM-PR-02', 2, 'B', 'LAM_FABRIC', 'PRINTED_FABRIC', 2700);
  add('PLM-CS-02', 1, 'A', 'PRINTED_FABRIC', 'BAGS_LOOSE', 2600);
  add('PLM-CS-03', 1, 'B', 'PRINTED_FABRIC', 'BAGS_LOOSE', 1400);
  recomputePro(proId);
}

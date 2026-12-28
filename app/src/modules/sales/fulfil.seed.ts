/**
 * Fulfilment seeds (S-73..S-76).
 * - `sales` fixture (order 40): scrap buyers (kind SCRAP_BUYER) and Scrap Yard opening stock (production seeds post none).
 * - `demo` fixture (order 45): a few historical sales orders, dispatches, tax invoices and scrap sales so lists aren't
 *   empty. Kept out of `sales` so the TC numbering (DN/GPO/INV/SINV/SO …/0001) holds in tests.
 */
import { registerSeed, type SeedContext } from '@/data/seed.registry';
import { docNumber } from '@/lib/docNumber';
import { amountInWords, round2 } from '@/lib/gst';
import { postStockMovement } from '@/lib/stock';
import { addDays, istAt } from '@/lib/time';
import { newId, type DbDraft } from '@/store/db';
import type { DispatchPick, GatePass, Invoice, InvoiceLine, Party, PlantCode, SalesOrder } from '@/types';
import { salesTotals } from './quotes.logic';
import { ewayBillNo, mockIrn } from './fulfil.logic';

type BuyerSeed = [id: string, name: string, town: string, state: string, line1: string];

const BUYERS: Record<PlantCode, BuyerSeed[]> = {
  PLX: [
    ['SB-01', 'Rudrapur Plastic Recyclers', 'Rudrapur', '05', 'Plot 7, Transit Camp Road'],
    ['SB-02', 'Moradabad Polymer Traders', 'Moradabad', '09', '12, Kanth Road Industrial Area'],
    ['SB-03', 'Kashi Scrap Merchants', 'Kashipur', '05', 'Near Mandi Samiti, Bajpur Road'],
  ],
  PLM: [
    ['SBM-01', 'Terai PP Granules', 'Bazpur', '05', 'Khasra 112, Kelakhera Road'],
    ['SBM-02', 'Rampur Woven Waste Co.', 'Rampur', '09', 'Shahabad Gate, Industrial Area'],
  ],
};

const YARD: Record<PlantCode, [itemId: string, kg: number][]> = {
  PLX: [['SCRAP_LABELS_CAPS', 3450], ['SCRAP_REJECTS', 2800], ['SCRAP_FIBRE_WASTE', 1250]],
  PLM: [['SCRAP_TAPE_WASTE', 1800], ['SCRAP_CUTTING', 2400], ['SCRAP_REJECTED_BAGS', 900]],
};

const gstin = (state: string, name: string, n: number) => `${state}AABCS${String(7100 + n * 53).slice(-4)}${name.charAt(0).toUpperCase()}1Z${n % 10}`;

function seedBuyersAndYard(db: DbDraft, ctx: SeedContext) {
  for (const plant of ['PLX', 'PLM'] as PlantCode[]) {
    BUYERS[plant].forEach(([id, name, town, state, line1], i) => {
      const addr = { line1, city: town, stateCode: state };
      const p: Party = {
        id, plant, type: 'customer', kind: 'SCRAP_BUYER', name, town, mobile: `97${String(41000000 + i * 7919 + (plant === 'PLM' ? 31 : 0)).slice(0, 8)}`,
        gstRegistered: true, gstin: gstin(state, name, i + (plant === 'PLM' ? 5 : 1)), stateCode: state, billingAddress: addr, shippingAddress: { ...addr },
        contactPerson: ['Salim Ahmed', 'Rakesh Goyal', 'Harish Pant'][i % 3], paymentTermsDays: 0,
        createdAt: new Date(ctx.now.getTime() - (90 - i) * 86400000).toISOString(),
      };
      db.parties[id] = p;
    });
    const at = istAt(addDays(ctx.today, -20), 9).toISOString();
    for (const [itemId, kg] of YARD[plant]) {
      if (!db.items[itemId] || !db.zones[`${plant}-SCRAP_YARD`]) continue;
      postStockMovement({ plant, itemId, zoneId: `${plant}-SCRAP_YARD`, qty: kg, uom: 'kg', refType: 'OPENING', refId: `sales.fulfil.yard.${itemId}`, refNo: 'Opening balance', at });
    }
  }
}

registerSeed({ id: 'sales.fulfil.scrapYard', fixture: 'sales', order: 40, build: seedBuyersAndYard });

// ───────────── demo history ─────────────

function invoiceRow(db: DbDraft, plant: PlantCode, kind: Invoice['kind'], customerId: string, lines: InvoiceLine[], at: string, refs: Partial<Invoice>): Invoice {
  const c = db.parties[customerId];
  const pos = c.shippingAddress?.stateCode || c.stateCode;
  const t = salesTotals(lines.map((l) => ({ qty: l.qty, rate: l.rate, gstRate: l.gstRate })), pos, db.plants[plant]!.stateCode);
  const invoiceNo = docNumber.next(plant, kind === 'SCRAP' ? 'SINV' : 'INV', new Date(at));
  const n = (db.counters['sales:eway'] ?? 0) + 1;
  if (kind === 'TAX') db.counters['sales:eway'] = n;
  const inv: Invoice = {
    id: newId('inv'), plant, invoiceNo, kind, customerId, date: at.slice(0, 10), placeOfSupply: pos, lines, taxable: t.taxable, cgst: t.cgst, sgst: t.sgst,
    igst: t.igst, roundOff: t.roundOff, total: t.total, amountInWords: amountInWords(t.total), ...(kind === 'TAX' ? { ewayBillNo: ewayBillNo(n), irn: mockIrn(invoiceNo) } : {}),
    ...refs, status: 'ACTIVE', createdAt: at,
  };
  db.invoices[inv.id] = inv;
  return inv;
}

const line = (db: DbDraft, itemId: string, gradeId: string | undefined, qty: number, rate: number): InvoiceLine => {
  const it = db.items[itemId];
  return { itemId, ...(gradeId ? { gradeId } : {}), hsn: it.hsn, qty, uom: it.uom, rate, taxable: round2(qty * rate), gstRate: it.gstRate };
};

interface SoSeed { customer: string; gradeId: string; itemId: string; qty: number; rate: number; daysAgo: number; dueIn: number; dispatch?: { qty: number; daysAgo: number; invoice: boolean; out: boolean; vehicle: string; driver: string } }

const PLX_HISTORY: SoSeed[] = [
  { customer: 'C-03', itemId: 'RPSF', gradeId: 'SOLID_WHITE', qty: 3000, rate: 106, daysAgo: 9, dueIn: 4, dispatch: { qty: 3000, daysAgo: 7, invoice: true, out: true, vehicle: 'UP25CT4471', driver: 'Mohd. Irfan' } },
  { customer: 'C-04', itemId: 'RPSF', gradeId: 'HOLLOW', qty: 4000, rate: 112, daysAgo: 5, dueIn: 6, dispatch: { qty: 2500, daysAgo: 2, invoice: true, out: true, vehicle: 'UK07CB2290', driver: 'Suresh Rawat' } },
  { customer: 'C-05', itemId: 'RPSF', gradeId: 'HOLLOW_CONJ', qty: 2000, rate: 124, daysAgo: 3, dueIn: 3, dispatch: { qty: 2000, daysAgo: 0, invoice: false, out: false, vehicle: 'RJ06GA8812', driver: 'Bhanwar Lal' } },
  { customer: 'C-02', itemId: 'RPET_CHIPS', gradeId: 'CHIPS_BOTTLE', qty: 5000, rate: 88, daysAgo: 4, dueIn: 4 },
];

function seedHistory(db: DbDraft, ctx: SeedContext) {
  const plant: PlantCode = 'PLX';
  const fg = `${plant}-FG_GODOWN`;
  for (const s of PLX_HISTORY) {
    if (!db.parties[s.customer] || !db.items[s.itemId]) continue;
    const date = addDays(ctx.today, -s.daysAgo);
    const created = istAt(date, 11, 15).toISOString();
    const lineId = newId('sol');
    const so: SalesOrder = {
      id: newId('so'), plant, soNo: docNumber.next(plant, 'SO', istAt(date, 12)), customerId: s.customer, date, dueDate: addDays(date, s.dueIn), status: 'CONFIRMED',
      lines: [{ id: lineId, itemId: s.itemId, gradeId: s.gradeId, qty: s.qty, uom: db.items[s.itemId].uom, rate: s.rate, listRate: s.rate, discountPct: 0, dispatchedQty: 0, invoicedQty: 0, status: 'OPEN' }],
      createdAt: created,
    };
    db.salesOrders[so.id] = so;
    if (!s.dispatch) continue;
    const dd = addDays(ctx.today, -s.dispatch.daysAgo);
    const at = istAt(dd, s.dispatch.daysAgo === 0 ? 8 : 14, 30).toISOString();
    // FIFO over QC-passed lots of the grade already in the FG Godown
    const lots = Object.values(db.lots)
      .filter((l) => l.plant === plant && l.itemId === s.itemId && l.gradeId === s.gradeId && l.zoneId === fg && l.qcStatus === 'PASSED' && !l.blocked && !l.reservedFor && l.producedAt < at)
      .sort((a, b) => a.producedAt.localeCompare(b.producedAt));
    const id = newId('dn');
    const dnNo = docNumber.next(plant, 'DN', new Date(at));
    const picks: DispatchPick[] = [];
    let need = s.dispatch.qty;
    for (const l of lots) {
      if (need <= 0) break;
      const bal = Object.values(db.stockMovements).filter((m) => m.lotId === l.id && m.zoneId === fg && !m.reservedFor).reduce((a, m) => a + m.qty, 0);
      const take = Math.min(bal, need);
      if (take <= 0) continue;
      postStockMovement({ plant, itemId: s.itemId, gradeId: s.gradeId, zoneId: fg, lotId: l.id, qty: -take, uom: so.lines[0].uom, refType: 'DISPATCH', refId: id, refNo: dnNo, at });
      picks.push({ soLineId: lineId, lotId: l.id, itemId: s.itemId, gradeId: s.gradeId, qty: take });
      need -= take;
    }
    if (!picks.length) continue;
    const qty = picks.reduce((a, p) => a + p.qty, 0);
    so.lines[0].dispatchedQty = qty;
    const net = qty + [40, -60, 25][picks.length % 3];
    const gp: GatePass = {
      id: newId('gp'), plant, passNo: docNumber.next(plant, 'GPO', new Date(at)), type: 'OUTWARD', status: 'INSIDE', vehicleNo: s.dispatch.vehicle,
      driverName: s.dispatch.driver, partyId: s.customer, refType: 'DISPATCH', refId: id, materialType: db.items[s.itemId].name, approxQty: qty, inAt: at, createdAt: at,
    };
    db.gatePasses[gp.id] = gp;
    db.dispatches[id] = {
      id, plant, dnNo, soId: so.id, customerId: s.customer, date: dd, picks, vehicleNo: s.dispatch.vehicle, driverName: s.dispatch.driver,
      transporter: 'Kumaon Roadlines', lrNo: `KR/${String(4100 + picks.length * 17 + s.daysAgo)}`, tare: 7200, gross: 7200 + net, net, gatePassId: gp.id, createdAt: at,
    };
    if (s.dispatch.invoice) {
      const invAt = new Date(new Date(at).getTime() + 40 * 60000).toISOString();
      const inv = invoiceRow(db, plant, 'TAX', s.customer, [line(db, s.itemId, s.gradeId, qty, s.rate)], invAt, { dispatchId: id, soId: so.id, gatePassId: gp.id });
      db.dispatches[id].invoiceId = inv.id;
      gp.invoiceId = inv.id;
      gp.ewayBillNo = inv.ewayBillNo;
      so.lines[0].invoicedQty = qty;
      if (s.dispatch.out) {
        gp.sealNo = `SL${String(88120 + s.daysAgo)}`;
        gp.outAt = new Date(new Date(at).getTime() + 75 * 60000).toISOString();
        gp.status = 'CLOSED';
      }
    }
    so.status = qty >= s.qty ? (so.lines[0].invoicedQty >= s.qty ? 'INVOICED' : 'DISPATCHED') : 'PARTLY_DISPATCHED';
  }

  // Scrap sales: one closed this month, one awaiting the Plant Head.
  const scrap: { buyer: string; itemId: string; kg: number; rate: number; daysAgo: number; closed: boolean; vehicle: string }[] = [
    { buyer: 'SB-01', itemId: 'SCRAP_LABELS_CAPS', kg: 900, rate: 17.5, daysAgo: 6, closed: true, vehicle: 'UK06CA5521' },
    { buyer: 'SB-03', itemId: 'SCRAP_REJECTS', kg: 1200, rate: 14, daysAgo: 0, closed: false, vehicle: 'UK18TA3307' },
  ];
  for (const s of scrap) {
    if (!db.parties[s.buyer]) continue;
    const at = istAt(addDays(ctx.today, -s.daysAgo), s.closed ? 15 : 9, 10).toISOString();
    const id = newId('ss');
    const gpId = newId('gp');
    const inv = invoiceRow(db, plant, 'SCRAP', s.buyer, [line(db, s.itemId, undefined, s.kg, s.rate)], at, { scrapSaleId: id, gatePassId: gpId });
    const apId = newId('ap');
    const gp: GatePass = {
      id: gpId, plant, passNo: docNumber.next(plant, 'GPS', new Date(at)), type: 'SCRAP', status: s.closed ? 'CLOSED' : 'PENDING_APPROVAL', vehicleNo: s.vehicle,
      partyId: s.buyer, refType: 'SCRAP_SALE', refId: id, materialType: db.items[s.itemId].name, approxQty: s.kg, invoiceId: inv.id, approvalId: apId, createdAt: at,
      ...(s.closed ? { approvedBy: 'PH' as const, outAt: new Date(new Date(at).getTime() + 3 * 3600000).toISOString() } : {}),
    };
    db.gatePasses[gpId] = gp;
    db.approvals[apId] = {
      id: apId, plant, type: 'GATE_PASS', title: `Scrap sale ${inv.invoiceNo} · ${db.parties[s.buyer].name}`, refType: 'GATE_PASS', refId: gpId, refNo: gp.passNo,
      raisedBy: 'SK', raisedAt: at, keyValue: inv.total, keyValueKind: 'INR', status: s.closed ? 'APPROVED' : 'PENDING',
      payload: { kind: 'SCRAP_SALE', scrapSaleId: id, invoiceNo: inv.invoiceNo, buyerName: db.parties[s.buyer].name, kg: s.kg },
      ...(s.closed ? { decidedBy: 'PH' as const, decidedAt: new Date(new Date(at).getTime() + 3600000).toISOString() } : {}),
    };
    db.scrapSales[id] = { id, plant, buyerId: s.buyer, lines: [{ itemId: s.itemId, kg: s.kg, rate: s.rate }], invoiceId: inv.id, gatePassId: gpId, approvalId: apId, status: s.closed ? 'CLOSED' : 'PENDING_APPROVAL', vehicleNo: s.vehicle, createdAt: at };
    if (s.closed) postStockMovement({ plant, itemId: s.itemId, zoneId: `${plant}-SCRAP_YARD`, qty: -s.kg, uom: 'kg', refType: 'SCRAP_SALE', refId: id, refNo: inv.invoiceNo, at: gp.outAt });
  }
}

registerSeed({ id: 'sales.fulfil.history', fixture: 'demo', order: 45, build: seedHistory });

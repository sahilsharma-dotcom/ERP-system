/**
 * `procurement` fixture (.scratch/erp-prototype/test-cases/README.md): 15 scrap dealers + 60 days of past scrap receipts
 * with approved rates, plus today's trucks in flight at every stage. Deterministic for a given
 * clock (seededRandom) and relative to ctx.now. Seeds never post stock (history is reference data).
 */
import { docNumber } from '@/lib/docNumber';
import { gstSplit, round2 } from '@/lib/gst';
import { addDays, istAt, istDate } from '@/lib/time';
import { seededRandom } from '@/lib/utils';
import { newId, type DbDraft } from '@/store/db';
import type { SeedContext } from '@/data/seed.registry';
import type {
  ApprovalItem, Deduction, GatePass, Grn, Party, PaymentStatus, PurchaseBill, PurchaseOrder, RoleCode, ScrapGradeLine, ScrapReceipt, ScrapReceiptStatus,
} from '@/types';
import { acceptedKg, defaultDeduction, lineAmount, toPct, weightedAverage } from './logic';
import { RCM_NOTE } from './service';

const PLANT = 'PLX' as const;
const ITEM = 'PET_BALES';

type DealerSeed = Pick<Party, 'id' | 'name' | 'town' | 'mobile' | 'gstRegistered'> & { gstin?: string; contactPerson: string };

/** 9 of 15 unregistered (60%), across the five towns of scope §10. */
export const SCRAP_DEALERS: DealerSeed[] = [
  { id: 'D-01', name: 'Gupta Traders', town: 'Rudrapur', mobile: '9837012345', gstRegistered: false, contactPerson: 'Rakesh Gupta' },
  { id: 'D-02', name: 'Sharma Plastics', town: 'Kashipur', mobile: '9412056789', gstRegistered: true, gstin: '05AABCS1234F1Z5', contactPerson: 'Vinod Sharma' },
  { id: 'D-03', name: 'Ansari Kabadi Store', town: 'Moradabad', mobile: '9758023456', gstRegistered: false, contactPerson: 'Salim Ansari' },
  { id: 'D-04', name: 'Verma Scrap Udyog', town: 'Bareilly', mobile: '9897034567', gstRegistered: true, gstin: '09AAFFV5678K1Z2', contactPerson: 'Anil Verma' },
  { id: 'D-05', name: 'Bisht Recyclers', town: 'Haldwani', mobile: '9568045678', gstRegistered: true, gstin: '05AAGFB9012L1Z8', contactPerson: 'Mahesh Bisht' },
  { id: 'D-06', name: 'Khan Waste Traders', town: 'Moradabad', mobile: '9719056789', gstRegistered: false, contactPerson: 'Imran Khan' },
  { id: 'D-07', name: 'Negi Plastic Collectors', town: 'Haldwani', mobile: '9634067890', gstRegistered: false, contactPerson: 'Deepak Negi' },
  { id: 'D-08', name: 'Agarwal Polymers', town: 'Kashipur', mobile: '9411078901', gstRegistered: true, gstin: '05AAHCA3456M1Z1', contactPerson: 'Sunil Agarwal' },
  { id: 'D-09', name: 'Saini Kabad Bhandar', town: 'Rudrapur', mobile: '9760089012', gstRegistered: false, contactPerson: 'Ramesh Saini' },
  { id: 'D-10', name: 'Rastogi Traders', town: 'Bareilly', mobile: '9837090123', gstRegistered: false, contactPerson: 'Pankaj Rastogi' },
  { id: 'D-11', name: 'Chauhan Scrap Co.', town: 'Kashipur', mobile: '9690101234', gstRegistered: false, contactPerson: 'Ajay Chauhan' },
  { id: 'D-12', name: 'Qureshi Bottle Suppliers', town: 'Moradabad', mobile: '9997112345', gstRegistered: true, gstin: '09AAJFQ7890N1Z4', contactPerson: 'Farhan Qureshi' },
  { id: 'D-13', name: 'Pandey Kabadiwala', town: 'Bareilly', mobile: '9358123456', gstRegistered: false, contactPerson: 'Shiv Pandey' },
  { id: 'D-14', name: 'Rawat Enterprises', town: 'Rudrapur', mobile: '9412134567', gstRegistered: true, gstin: '05AAKFR2345P1Z6', contactPerson: 'Kamal Rawat' },
  { id: 'D-15', name: 'Joshi Plastic Mart', town: 'Haldwani', mobile: '9536145678', gstRegistered: false, contactPerson: 'Hemant Joshi' },
];

const UP_TOWNS = ['Moradabad', 'Bareilly'];

export function buildDealers(db: DbDraft, ctx: SeedContext): void {
  const created = new Date(ctx.now.getTime() - 400 * 86400000).toISOString();
  for (const d of SCRAP_DEALERS) {
    const stateCode = d.gstin ? d.gstin.slice(0, 2) : UP_TOWNS.includes(d.town) ? '09' : '05';
    const p: Party = {
      id: d.id, plant: PLANT, type: 'supplier', kind: 'SCRAP_DEALER', name: d.name, town: d.town, mobile: d.mobile, gstRegistered: d.gstRegistered,
      stateCode, contactPerson: d.contactPerson, paymentTermsDays: 1, createdAt: created,
      billingAddress: { line1: `Main Road, ${d.town}`, city: d.town, stateCode },
    };
    if (d.gstin) p.gstin = d.gstin;
    db.parties[p.id] = p;
  }
}

// ───────── history helpers ─────────
const DRIVERS = ['Ramesh Kumar', 'Suresh Pal', 'Mukesh Yadav', 'Rajendra Singh', 'Naresh Chand', 'Gopal Ram', 'Sanjay Kumar', 'Arjun Negi', 'Bablu Khan', 'Dinesh Rana'];
const PREFIXES = ['UK06', 'UK04', 'UK18', 'UP21', 'UP25', 'UP23', 'UK06', 'UK07'];
const LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ';

interface Rng { (): number }
const pick = <T,>(r: Rng, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
const vehicle = (r: Rng) => `${pick(r, PREFIXES)}${pick(r, LETTERS.split(''))}${pick(r, LETTERS.split(''))}${String(1000 + Math.floor(r() * 9000))}`;
const mobile = (r: Rng) => `9${String(Math.floor(100000000 + r() * 899999999))}`;
const q25 = (n: number) => Math.round(n * 4) / 4;

interface Lines { sorted: Record<string, number>; ded: Record<string, Deduction>; rates: Record<string, number> }

function makeLines(l: Lines, approved: boolean): ScrapGradeLine[] {
  return ['CLEAR', 'GREEN', 'BROWN', 'MIXED', 'REJECTS'].map((g) => {
    const sortedKg = l.sorted[g] ?? 0;
    const deduction = l.ded[g] ?? defaultDeduction(g);
    const acc = acceptedKg(sortedKg, toPct(deduction), deduction.fixedKg);
    const line: ScrapGradeLine = { gradeId: g, sortedKg, deduction, acceptedKg: acc };
    if (acc > 0 && l.rates[g]) {
      line.rate = l.rates[g];
      if (approved) line.finalRate = l.rates[g];
    }
    return line;
  });
}

function randomLines(r: Rng, net: number, clearRate: number): Lines {
  const cp = 0.56 + r() * 0.16;
  const gp = 0.1 + r() * 0.08;
  const bp = r() < 0.5 ? r() * 0.05 : 0;
  const rp = 0.015 + r() * 0.02;
  const clear = Math.round(net * cp);
  const green = Math.round(net * gp);
  const brown = Math.round(net * bp);
  const rejects = Math.round(net * rp);
  const mixed = Math.max(0, net - clear - green - brown - rejects);
  const m = () => q25(1 + r() * 3) ;
  const ded: Record<string, Deduction> = {
    CLEAR: { moisturePct: m(), labelsPct: r() < 0.6 ? 1 + Math.round(r() * 2) : 0, dirtPct: 0, fixedKg: 0 },
    GREEN: { moisturePct: m(), labelsPct: r() < 0.4 ? 1 : 0, dirtPct: 0, fixedKg: 0 },
    BROWN: { moisturePct: m(), labelsPct: 0, dirtPct: 0, fixedKg: 0 },
    MIXED: { moisturePct: m(), labelsPct: 0, dirtPct: r() < 0.5 ? 2 : 0, fixedKg: 0 },
    REJECTS: defaultDeduction('REJECTS'),
  };
  return {
    sorted: { CLEAR: clear, GREEN: green, BROWN: brown, MIXED: mixed, REJECTS: rejects },
    ded,
    rates: { CLEAR: clearRate, GREEN: q25(clearRate - 8.5 + (r() - 0.5)), BROWN: q25(clearRate - 12 + (r() - 0.5)), MIXED: q25(clearRate - 15.5 + (r() - 0.5)) },
  };
}

const hist = (steps: [ScrapReceiptStatus, string, RoleCode][]) => steps.map(([status, at, by]) => ({ status, at, by }));
const plusMin = (iso: string, m: number) => new Date(new Date(iso).getTime() + m * 60000).toISOString();
const valueOf = (lines: ScrapGradeLine[]) => round2(lines.reduce((a, l) => a + (l.acceptedKg && (l.finalRate ?? l.rate) ? lineAmount(l.acceptedKg, (l.finalRate ?? l.rate)!) : 0), 0));

interface FullOpts {
  db: DbDraft;
  dealer: Party;
  r: ScrapReceipt;
  approvedIso: string;
  bill?: { dateIso: string; status: PaymentStatus; paidPart?: number; invoiceNo?: string };
}

/** Gate pass + approval + post-facto PO + GRN (+ bill / payments) for a seeded approved receipt. */
function attachDocs({ db, dealer, r, approvedIso, bill }: FullOpts): void {
  const date = istDate(approvedIso);
  const paid = r.lines.filter((l) => (l.acceptedKg ?? 0) > 0 && l.finalRate);
  const ap: ApprovalItem = {
    id: newId('ap'), plant: PLANT, type: 'SCRAP_RATE', title: `Scrap rate · ${dealer.name} · ${r.vehicleNo}`, refType: 'SCRAP_RECEIPT', refId: r.id, refNo: r.receiptNo,
    raisedBy: 'PO', raisedAt: plusMin(approvedIso, -50), keyValue: r.totalValue ?? 0, keyValueKind: 'INR', status: 'APPROVED', decidedBy: 'PH', decidedAt: approvedIso,
    originalValues: { rates: Object.fromEntries(paid.map((l) => [l.gradeId, l.rate])) },
  };
  db.approvals[ap.id] = ap;
  r.approvalId = ap.id;
  const po: PurchaseOrder = {
    id: newId('po'), plant: PLANT, poNo: docNumber.next(PLANT, 'PO', new Date(approvedIso)), postFacto: true, supplierId: dealer.id, date, status: 'CLOSED',
    terms: 'Post-facto PO for scrap received at the gate', scrapReceiptId: r.id, createdAt: approvedIso,
    lines: paid.map((l) => ({ itemId: ITEM, gradeId: l.gradeId, qty: l.acceptedKg!, uom: 'kg', rate: l.finalRate!, gstRate: 5, receivedQty: l.acceptedKg! })),
  };
  db.purchaseOrders[po.id] = po;
  const grn: Grn = {
    id: newId('grn'), plant: PLANT, grnNo: docNumber.next(PLANT, 'GRN', new Date(approvedIso)), poId: po.id, supplierId: dealer.id, zoneId: 'PLX-BALE_YARD', date,
    lines: paid.map((l) => ({ itemId: ITEM, gradeId: l.gradeId, qty: l.acceptedKg!, rate: l.finalRate!, status: 'OK' })), scrapReceiptId: r.id, gatePassId: r.gatePassId, createdAt: approvedIso,
  };
  db.grns[grn.id] = grn;
  r.poId = po.id;
  r.grnId = grn.id;
  if (!bill) return;
  const bDate = istDate(bill.dateIso);
  const taxable = round2(grn.lines.reduce((a, l) => a + l.qty * l.rate, 0));
  const split = gstSplit(taxable, 5, dealer.stateCode, '05');
  const rcm = !dealer.gstRegistered;
  const total = rcm ? taxable : round2(taxable + split.total);
  const b: PurchaseBill = {
    id: newId('bill'), plant: PLANT, billNo: docNumber.next(PLANT, rcm ? 'SIV' : 'PB', new Date(bill.dateIso)), kind: rcm ? 'SELF_INVOICE' : 'SUPPLIER_INVOICE',
    supplierId: dealer.id, grnId: grn.id, scrapReceiptId: r.id, date: bDate, taxable, cgst: split.cgst, sgst: split.sgst, igst: split.igst, total, grnAmount: taxable,
    rcm, dueDate: addDays(bDate, 1), paymentStatus: bill.status, payments: [], createdAt: bill.dateIso,
  };
  if (rcm) b.note = RCM_NOTE;
  else {
    b.supplierInvoiceNo = bill.invoiceNo ?? `INV-${r.receiptNo.slice(-4)}`;
    b.supplierInvoiceDate = istDate(r.inAt);
  }
  if (bill.status === 'PAID') {
    b.payments.push({ amount: total, mode: total > 200000 ? 'NEFT' : 'UPI', reference: `UTR${r.receiptNo.slice(-4)}${bDate.slice(8)}`, date: b.dueDate, at: plusMin(bill.dateIso, 60 * 20) });
  } else if (bill.status === 'PART_PAID') {
    const amt = round2(Math.min(total - 1, bill.paidPart ?? Math.round(total / 2 / 1000) * 1000));
    b.payments.push({ amount: amt, mode: 'CASH', date: bDate, at: plusMin(bill.dateIso, 90) });
  }
  db.bills[b.id] = b;
  r.billId = b.id;
}

function gatePass(db: DbDraft, r: Omit<ScrapReceipt, 'gatePassId'> & { gatePassId?: string }, outIso?: string): string {
  const gp: GatePass = {
    id: newId('gp'), plant: PLANT, passNo: docNumber.next(PLANT, 'GPI', new Date(r.inAt)), type: 'INWARD', status: outIso ? 'CLOSED' : 'INSIDE', vehicleNo: r.vehicleNo,
    driverName: r.driverName, driverMobile: r.driverMobile, partyId: r.dealerId, refType: 'SCRAP_RECEIPT', refId: r.id, materialType: r.materialType, inAt: r.inAt, createdAt: r.inAt,
  };
  if (outIso) gp.outAt = outIso;
  db.gatePasses[gp.id] = gp;
  return gp.id;
}

/** 60 days of approved history + today's trucks in flight. */
export function buildReceipts(db: DbDraft, ctx: SeedContext): void {
  const rnd = seededRandom(20261223);
  const dealers = SCRAP_DEALERS.map((d) => db.parties[d.id] as Party);
  const pool = dealers.filter((d) => d.id !== 'D-15');
  const weighted = [...pool, dealers[0], dealers[0], dealers[1], dealers[1]];
  const offset: Record<string, number> = Object.fromEntries(dealers.map((d, i) => [d.id, q25(((i * 37) % 11) / 10 - 0.5)]));
  const tdy = ctx.today;

  const plan: { day: number; dealer: Party }[] = [];
  for (let d = 60; d >= 1; d--) {
    const n = 2 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) plan.push({ day: d, dealer: pick(rnd, weighted) });
    if (d === 41 || d === 20) plan.push({ day: d, dealer: dealers[14] });
  }

  let slot = 0;
  let prevDay = -1;
  for (const { day, dealer } of plan) {
    slot = day === prevDay ? slot + 1 : 0;
    prevDay = day;
    const date = addDays(tdy, -day);
    const inIso = istAt(date, 7 + slot * 2, Math.floor(rnd() * 50)).toISOString();
    const net = 6000 + Math.floor(rnd() * 9000);
    const tare = 5500 + Math.floor(rnd() * 3000);
    const clearRate = q25(31.25 + 0.9 * Math.sin(day / 8) + (rnd() - 0.5) * 0.6 + offset[dealer.id]);
    const lines = makeLines(randomLines(rnd, net, clearRate), true);
    const id = newId('sr');
    const approvedIso = plusMin(inIso, 300);
    const full = day <= 5;
    const billIso = plusMin(approvedIso, 60);
    const status: ScrapReceiptStatus = full && day <= 2 ? 'BILLED' : 'PAID';
    const steps: [ScrapReceiptStatus, string, RoleCode][] = full
      ? [['AT_GATE', inIso, 'GS'], ['WEIGHED_GROSS', plusMin(inIso, 15), 'WB'], ['UNLOADED', plusMin(inIso, 75), 'SK'], ['WEIGHED_TARE', plusMin(inIso, 95), 'WB'],
         ['SORTED', plusMin(inIso, 180), 'PO'], ['DEDUCTED', plusMin(inIso, 200), 'PO'], ['RATE_PENDING_APPROVAL', plusMin(inIso, 250), 'PO'], ['APPROVED', approvedIso, 'PH'], ['BILLED', billIso, 'PO']]
      : [['AT_GATE', inIso, 'GS'], ['APPROVED', approvedIso, 'PH']];
    if (status === 'PAID') steps.push(['PAID', full ? plusMin(billIso, 60 * 20) : plusMin(approvedIso, 60 * 22), 'PO']);
    const r: ScrapReceipt = {
      id, plant: PLANT, receiptNo: docNumber.next(PLANT, 'SR', new Date(inIso)), status, statusAt: steps[steps.length - 1][1], dealerId: dealer.id,
      vehicleNo: vehicle(rnd), driverName: pick(rnd, DRIVERS), driverMobile: mobile(rnd), materialType: 'PET bales', gatePassId: '', inAt: inIso,
      gross: tare + net, grossAt: plusMin(inIso, 15), tare, tareAt: plusMin(inIso, 95), net, lines, totalValue: valueOf(lines), history: hist(steps),
    };
    if (full) {
      r.weighSlipNo = docNumber.next(PLANT, 'WS', new Date(inIso));
      r.unloadedAt = plusMin(inIso, 75);
      r.gatePassId = gatePass(db, r, plusMin(inIso, 110));
      const billStatus: PaymentStatus = day >= 3 ? 'PAID' : day === 2 && slot === 0 ? 'PART_PAID' : 'PENDING';
      attachDocs({ db, dealer, r, approvedIso, bill: { dateIso: billIso, status: billStatus } });
    }
    db.scrapReceipts[id] = r;
  }

  buildToday(db, ctx, rnd);
}

/** Today's trucks: 3 inside (AT_GATE, WEIGHED_GROSS, UNLOADED) and the rest at later stages. */
function buildToday(db: DbDraft, ctx: SeedContext, rnd: Rng): void {
  const tdy = ctx.today;
  const yday = addDays(tdy, -1);
  const nowMs = ctx.now.getTime();
  const ago = (m: number) => new Date(nowMs - m * 60000).toISOString();
  const at = (date: string, h: number, m = 0) => istAt(date, h, m).toISOString();
  const P = (id: string) => db.parties[id] as Party;
  const clear3 = (): Deduction => ({ moisturePct: 3, labelsPct: 0, dirtPct: 0, fixedKg: 0 });

  type Spec = {
    dealer: string; vehicle: string; driver: string; inIso: string; status: ScrapReceiptStatus; gross?: number; tare?: number;
    sorted?: Record<string, number>; ded?: Record<string, Deduction>; rates?: Record<string, number>; steps: [ScrapReceiptStatus, number][]; outMin?: number; approxQty?: number;
  };
  // steps: [status, minutes after inIso]
  const specs: Spec[] = [
    { dealer: 'D-09', vehicle: 'UK18CB2290', driver: 'Gopal Ram', inIso: at(yday, 15, 30), status: 'SORTED', gross: 17260, tare: 6480,
      sorted: { CLEAR: 7020, GREEN: 1980, BROWN: 310, MIXED: 1240, REJECTS: 230 },
      steps: [['AT_GATE', 0], ['WEIGHED_GROSS', 12], ['UNLOADED', 70], ['WEIGHED_TARE', 85], ['SORTED', 110]], outMin: 100 },
    { dealer: 'D-06', vehicle: 'UP21AT6614', driver: 'Bablu Khan', inIso: at(yday, 13, 10), status: 'REJECTED', gross: 15920, tare: 6100,
      sorted: { CLEAR: 6200, GREEN: 1650, BROWN: 0, MIXED: 1760, REJECTS: 210 }, ded: { CLEAR: clear3(), GREEN: clear3(), BROWN: clear3(), MIXED: { moisturePct: 3, labelsPct: 0, dirtPct: 2, fixedKg: 0 }, REJECTS: defaultDeduction('REJECTS') },
      rates: { CLEAR: 34.5, GREEN: 24.5, MIXED: 17 },
      steps: [['AT_GATE', 0], ['WEIGHED_GROSS', 10], ['UNLOADED', 60], ['WEIGHED_TARE', 80], ['SORTED', 150], ['DEDUCTED', 165], ['RATE_PENDING_APPROVAL', 190], ['REJECTED', 260]], outMin: 95 },
    { dealer: 'D-08', vehicle: 'UK06CJ8821', driver: 'Rajendra Singh', inIso: at(tdy, 6, 40), status: 'BILLED', gross: 16560, tare: 6250,
      sorted: { CLEAR: 6186, GREEN: 2160, BROWN: 420, MIXED: 1310, REJECTS: 234 }, ded: { CLEAR: clear3(), GREEN: clear3(), BROWN: clear3(), MIXED: clear3(), REJECTS: defaultDeduction('REJECTS') },
      rates: { CLEAR: 32.5, GREEN: 24, BROWN: 20.5, MIXED: 16.5 },
      steps: [['AT_GATE', 0], ['WEIGHED_GROSS', 10], ['UNLOADED', 45], ['WEIGHED_TARE', 60], ['SORTED', 85], ['DEDUCTED', 95], ['RATE_PENDING_APPROVAL', 105], ['APPROVED', 120], ['BILLED', 150]], outMin: 70 },
    { dealer: 'D-04', vehicle: 'UP25BK4407', driver: 'Mukesh Yadav', inIso: at(tdy, 6, 55), status: 'APPROVED', gross: 15730, tare: 5980,
      sorted: { CLEAR: 6186, GREEN: 1820, BROWN: 0, MIXED: 1530, REJECTS: 214 }, ded: { CLEAR: clear3(), GREEN: clear3(), BROWN: clear3(), MIXED: { moisturePct: 2, labelsPct: 0, dirtPct: 1, fixedKg: 0 }, REJECTS: defaultDeduction('REJECTS') },
      rates: { CLEAR: 31.5, GREEN: 23.5, MIXED: 16 },
      steps: [['AT_GATE', 0], ['WEIGHED_GROSS', 8], ['UNLOADED', 50], ['WEIGHED_TARE', 65], ['SORTED', 95], ['DEDUCTED', 105], ['RATE_PENDING_APPROVAL', 115], ['APPROVED', 135]], outMin: 75 },
    { dealer: 'D-02', vehicle: 'UK06DA5096', driver: 'Naresh Chand', inIso: at(tdy, 7, 20), status: 'RATE_PENDING_APPROVAL', gross: 19840, tare: 7120,
      sorted: { CLEAR: 8240, GREEN: 2310, BROWN: 380, MIXED: 1530, REJECTS: 260 }, ded: { CLEAR: { moisturePct: 2.5, labelsPct: 1, dirtPct: 0, fixedKg: 0 }, GREEN: clear3(), BROWN: clear3(), MIXED: clear3(), REJECTS: defaultDeduction('REJECTS') },
      rates: { CLEAR: 33, GREEN: 24.5, BROWN: 20, MIXED: 16.5 },
      steps: [['AT_GATE', 0], ['WEIGHED_GROSS', 9], ['UNLOADED', 55], ['WEIGHED_TARE', 70], ['SORTED', 100], ['DEDUCTED', 115], ['RATE_PENDING_APPROVAL', 130]], outMin: 80 },
    { dealer: 'D-11', vehicle: 'UK04HT1187', driver: 'Sanjay Kumar', inIso: at(tdy, 7, 45), status: 'DEDUCTED', gross: 14310, tare: 5870,
      sorted: { CLEAR: 5450, GREEN: 1510, BROWN: 240, MIXED: 1050, REJECTS: 190 }, ded: { CLEAR: clear3(), GREEN: clear3(), BROWN: clear3(), MIXED: clear3(), REJECTS: defaultDeduction('REJECTS') },
      steps: [['AT_GATE', 0], ['WEIGHED_GROSS', 12], ['UNLOADED', 50], ['WEIGHED_TARE', 62], ['SORTED', 95], ['DEDUCTED', 112]], outMin: 70 },
    // Inside the plant now
    { dealer: 'D-05', vehicle: 'UK04GH3310', driver: 'Arjun Negi', inIso: ago(130), status: 'UNLOADED', gross: 21340, steps: [['AT_GATE', 0], ['WEIGHED_GROSS', 14], ['UNLOADED', 85]], approxQty: 15000 },
    { dealer: 'D-03', vehicle: 'UP21BT7788', driver: 'Suresh Pal', inIso: ago(70), status: 'WEIGHED_GROSS', gross: 16820, steps: [['AT_GATE', 0], ['WEIGHED_GROSS', 15]], approxQty: 11000 },
    { dealer: 'D-07', vehicle: 'UK06CA4521', driver: 'Dinesh Rana', inIso: ago(25), status: 'AT_GATE', steps: [['AT_GATE', 0]], approxQty: 9000 },
  ];

  for (const s of specs) {
    const dealer = P(s.dealer);
    const steps = s.steps.map(([st, m]) => [st, plusMin(s.inIso, m), roleFor(st)] as [ScrapReceiptStatus, string, RoleCode]);
    const stepAt = (st: ScrapReceiptStatus) => steps.find((x) => x[0] === st)?.[1];
    const approved = ['APPROVED', 'BILLED', 'PAID'].includes(s.status);
    const lines = s.sorted ? (s.ded ? makeLines({ sorted: s.sorted, ded: s.ded, rates: s.rates ?? {} }, approved) : ['CLEAR', 'GREEN', 'BROWN', 'MIXED', 'REJECTS'].map((g) => ({ gradeId: g, sortedKg: s.sorted![g] ?? 0 }))) : [];
    const r: ScrapReceipt = {
      id: newId('sr'), plant: PLANT, receiptNo: docNumber.next(PLANT, 'SR', new Date(s.inIso)), status: s.status, statusAt: steps[steps.length - 1][1], dealerId: dealer.id,
      vehicleNo: s.vehicle, driverName: s.driver, driverMobile: mobile(rnd), materialType: 'PET bales', gatePassId: '', inAt: s.inIso, lines, history: hist(steps),
    };
    if (s.approxQty) r.approxQty = s.approxQty;
    if (s.gross) {
      r.gross = s.gross;
      r.grossAt = stepAt('WEIGHED_GROSS');
      r.weighSlipNo = docNumber.next(PLANT, 'WS', new Date(s.inIso));
    }
    if (stepAt('UNLOADED')) r.unloadedAt = stepAt('UNLOADED');
    if (s.tare) {
      r.tare = s.tare;
      r.tareAt = stepAt('WEIGHED_TARE');
      r.net = s.gross! - s.tare;
    }
    if (s.rates) r.totalValue = valueOf(lines);
    r.gatePassId = gatePass(db, r, s.outMin ? plusMin(s.inIso, s.outMin) : undefined);
    db.scrapReceipts[r.id] = r;

    if (approved) {
      attachDocs({ db, dealer, r, approvedIso: stepAt('APPROVED')!, bill: s.status === 'BILLED' ? { dateIso: stepAt('BILLED')!, status: 'PENDING', invoiceNo: 'AP/1187/26-27' } : undefined });
    } else if (s.status === 'RATE_PENDING_APPROVAL' || s.status === 'REJECTED') {
      pendingApproval(db, r, dealer, stepAt('RATE_PENDING_APPROVAL')!, s.status === 'REJECTED' ? stepAt('REJECTED') : undefined);
    }
  }
}

function roleFor(s: ScrapReceiptStatus): RoleCode {
  return ({ AT_GATE: 'GS', WEIGHED_GROSS: 'WB', UNLOADED: 'SK', WEIGHED_TARE: 'WB', APPROVED: 'PH', REJECTED: 'PH' } as Record<string, RoleCode>)[s] ?? 'PO';
}

/** A SCRAP_RATE approval with the same payload shape as `submitRates`. */
function pendingApproval(db: DbDraft, r: ScrapReceipt, dealer: Party, raisedIso: string, rejectedIso?: string): void {
  const lines = r.lines.filter((l) => (l.acceptedKg ?? 0) > 0 && l.rate).map((l) => {
    const last5 = seedLastRates(db, r.dealerId, l.gradeId, r.id);
    const last5Avg = last5.length ? round2(last5.reduce((a, b) => a + b, 0) / last5.length) : null;
    const todayAvg = seedTodayAvg(db, l.gradeId, istDate(raisedIso));
    return {
      gradeId: l.gradeId, gradeName: db.grades[l.gradeId]?.name ?? l.gradeId, acceptedKg: l.acceptedKg!, rate: l.rate!, amount: lineAmount(l.acceptedKg!, l.rate!),
      last5Avg, todayAvg, deviationPct: last5Avg ? ((l.rate! - last5Avg) / last5Avg) * 100 : null, flagged: !!todayAvg && l.rate! > round2(todayAvg * 1.05), remark: l.remark,
    };
  });
  const ap: ApprovalItem = {
    id: newId('ap'), plant: PLANT, type: 'SCRAP_RATE', title: `Scrap rate · ${dealer.name} · ${r.vehicleNo}`, refType: 'SCRAP_RECEIPT', refId: r.id, refNo: r.receiptNo,
    raisedBy: 'PO', raisedAt: raisedIso, keyValue: r.totalValue ?? 0, keyValueKind: 'INR', status: rejectedIso ? 'REJECTED' : 'PENDING',
    payload: { receiptId: r.id, receiptNo: r.receiptNo, dealerName: `${dealer.name}, ${dealer.town}`, dealerRegistered: dealer.gstRegistered, vehicleNo: r.vehicleNo, netKg: r.net ?? 0, thresholdPct: 5, gstRate: 5, lines, total: r.totalValue ?? 0 },
    originalValues: { rates: Object.fromEntries(lines.map((l) => [l.gradeId, l.rate])) },
  };
  if (rejectedIso) Object.assign(ap, { decidedBy: 'PH', decidedAt: rejectedIso, reason: 'Clear rate too high against today’s market — re-rate near ₹32' });
  db.approvals[ap.id] = ap;
  r.approvalId = ap.id;
}

const seedApproved = (db: DbDraft) => Object.values(db.scrapReceipts).filter((r) => ['APPROVED', 'BILLED', 'PAID'].includes(r.status));
const seedApprovedAt = (r: ScrapReceipt) => [...r.history].reverse().find((h) => h.status === 'APPROVED')?.at ?? r.inAt;

function seedLastRates(db: DbDraft, dealerId: string, gradeId: string, exclude: string): number[] {
  return seedApproved(db)
    .filter((r) => r.dealerId === dealerId && r.id !== exclude)
    .sort((a, b) => seedApprovedAt(b).localeCompare(seedApprovedAt(a)))
    .map((r) => r.lines.find((l) => l.gradeId === gradeId)?.finalRate)
    .filter((x): x is number => !!x)
    .slice(0, 5);
}

function seedTodayAvg(db: DbDraft, gradeId: string, on: string): number | null {
  const pts = seedApproved(db).map((r) => ({ d: istDate(seedApprovedAt(r)), l: r.lines.find((l) => l.gradeId === gradeId) })).filter((x) => x.l?.finalRate && x.l.acceptedKg && x.d <= on);
  if (!pts.length) return null;
  const day = pts.some((p) => p.d === on) ? on : pts.map((p) => p.d).sort().pop()!;
  return weightedAverage(pts.filter((p) => p.d === day).map((p) => ({ rate: p.l!.finalRate!, kg: p.l!.acceptedKg! })));
}

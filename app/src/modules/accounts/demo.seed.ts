/**
 * Accounts Demo data (Maharishi parity ticket 10, story 62). Two demo-fixture seeds, run after every other module's seeds:
 *
 * - `accounts.backfill` (98): seeds write Purchase bills, bill payments and invoices straight into the store, so the
 *   auto-posting listeners never ran for them. Post each through the same idempotent helpers the listeners use, so every
 *   bill and invoice has exactly one posting set and every bill payment one Payment voucher.
 * - `accounts.demo` (99): about 30 days of vouchers per plant (Direct expenses, some over the approval threshold and
 *   waiting for the Plant Head, payments, receipts, journals, a debit note, a cancelled and an open voucher), entered
 *   through the real Accounts services as the Accountant, in date order so voucher numbers rise with the date.
 *
 * Generic vendor names and placeholder GSTINs only. Every date is relative to `ctx.today`. Nothing here touches
 * procurement or sales documents (receipts, bills, GRNs, invoices), so their figures are unchanged.
 */
import type { SeedContext } from '@/data/seed.registry';
import { addDays } from '@/lib/time';
import { getDb, type DbDraft } from '@/store/db';
import { getSession, setSession } from '@/store/session';
import { createParty } from '@/modules/masters/parties.service';
import { approve } from '@/modules/approvals/service';
import type { Party, PaymentMode, PlantCode, RoleCode } from '@/types';
import { createAccount, createJournal, partyAccountId, stdAccountId, type EntryInput } from './service';
import { postBillPayment, postPurchaseBill } from './purchase.postings';
import { postSalesInvoice, reverseSalesInvoice } from './sales.postings';
import { postExpense, saveExpense, type ExpenseInput } from './expense.service';
import { expenseApprovalOf } from './expense.approval.service';
import { createPayment, openItems } from './payment.service';
import { createReceipt, openInvoices } from './receipt.service';
import { cancelVoucher, raiseNote } from './voucher.actions.service';
import { seedCostCentreId } from './register.costCentres.seed';
import type { AccountHead, ExpenseInputType, ExpenseLineInput, Voucher } from './types';

/** Run a service call as a given plant/role, restoring the caller's session (seeds run logged out). */
function as<T>(plant: PlantCode, role: RoleCode, fn: () => T): T {
  const prev = getSession();
  setSession({ plant, role });
  try {
    return fn();
  } finally {
    setSession(prev);
  }
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** A dated step of the demo story. Steps run oldest first; same-day steps keep their listed order. */
interface Step { date: string; run: () => void }

function runInOrder(steps: Step[]): void {
  steps.map((s, i) => ({ s, i })).sort((a, b) => a.s.date.localeCompare(b.s.date) || a.i - b.i).forEach(({ s }) => s.run());
}

// ───────────────────────────── Backfill (order 98) ─────────────────────────────

/** Bill payments of a plant as dated steps (each raises its Payment voucher). */
function billPaymentSteps(plant: PlantCode): Step[] {
  const steps: Step[] = [];
  for (const b of Object.values(getDb().bills).filter((x) => x.plant === plant)) {
    b.payments.forEach((p, index) => steps.push({ date: p.date, run: () => { postBillPayment(b.id, index, { createdBy: 'PO' }); } }));
  }
  return steps;
}

/** Post every seeded bill and invoice. Bill payments are posted with the plant's demo story, in date order. */
export function buildAccountsBackfill(db: DbDraft): void {
  for (const b of Object.values(db.bills)) postPurchaseBill(b.id);
  for (const inv of Object.values(db.invoices)) {
    postSalesInvoice(inv.id);
    if (inv.status === 'CANCELLED') reverseSalesInvoice(inv.id);
  }
}

// ───────────────────────────── Demo story (order 99) ─────────────────────────────

interface VendorDef { id: string; name: string; town: string; line1: string; gstin?: string }
interface AccountDef { key: string; name: string; head?: AccountHead; hsnSac?: string; gstRate?: number }

function addVendors(plant: PlantCode, vendors: VendorDef[]): void {
  as(plant, 'AC', () => {
    for (const v of vendors) {
      if (getDb().parties[v.id]) continue;
      const stateCode = v.gstin?.slice(0, 2) ?? '05';
      const input: Omit<Party, 'id' | 'plant' | 'createdAt' | 'stateCode'> & { id: string; stateCode: string } = {
        id: v.id, type: 'supplier', kind: 'SERVICE', name: v.name, town: v.town, gstRegistered: !!v.gstin, gstin: v.gstin, stateCode,
        billingAddress: { line1: v.line1, city: v.town, stateCode }, paymentTermsDays: 15,
      };
      if (!v.gstin) delete input.gstin;
      createParty(input);
    }
  });
}

function addAccounts(plant: PlantCode, defs: AccountDef[]): Record<string, string> {
  return as(plant, 'AC', () => Object.fromEntries(defs.map((d) => {
    const a = createAccount({ name: d.name, head: d.head ?? 'EXPENSES', hsnSac: d.hsnSac, gstRate: d.gstRate });
    return [d.key, a.id];
  })));
}

const line = (item: string, billQty: number, rate: number, gstRate: number, over: Partial<ExpenseLineInput> = {}): ExpenseLineInput =>
  ({ item, billQty, rate, gstRate, rcm: false, input: true, unit: 'NOS', nos: 1, ...over });

interface ExpenseDef {
  date: string;
  vendor: string;
  account: string;
  billNo: string;
  lines: ExpenseLineInput[];
  inputType?: ExpenseInputType;
  centre?: string;
  expsOfEmp?: string;
  /** Over the threshold: the Plant Head approves it the same day (otherwise it stays pending). */
  approve?: boolean;
  /** Saved but not posted. */
  open?: boolean;
  cancel?: string;
  narration?: string;
}

/** Book a Direct expense as the Accountant: save, post (approval above the threshold), optionally approve or cancel. */
function expense(plant: PlantCode, d: ExpenseDef, out: Record<string, Voucher>, key: string): void {
  const input: ExpenseInput = {
    date: d.date, billNo: d.billNo, billDate: d.date, partyId: d.vendor, debitAccountId: d.account, inputType: d.inputType ?? 'GST_INPUT',
    lines: d.lines, narration: d.narration, expsOfEmp: d.expsOfEmp,
    costAllocation: d.centre ? { mode: 'PCT', lines: [{ costCentreId: seedCostCentreId(plant, d.centre), value: 100 }] } : undefined,
  };
  let v = as(plant, 'AC', () => saveExpense(input));
  if (!d.open) v = as(plant, 'AC', () => postExpense(v.id));
  if (d.approve && v.status === 'PENDING_APPROVAL') {
    const ap = as(plant, 'PH', () => expenseApprovalOf(v.id));
    if (ap) as(plant, 'PH', () => approve(ap.id));
  }
  if (d.cancel) as(plant, 'AC', () => cancelVoucher(v.id, d.cancel!));
  out[key] = getDb().vouchers[v.id];
}

/** Pay a vendor what is outstanding on the given expense vouchers (plus an optional amount on account). */
function payVendor(plant: PlantCode, date: string, partyId: string, mode: PaymentMode, reference: string | undefined, voucherIds: (string | undefined)[], opts: { part?: number; less?: number; onAccount?: number } = {}): void {
  as(plant, 'AC', () => {
    const items = openItems(partyId).filter((x) => x.type === 'DE' && voucherIds.includes(x.id));
    // `less`: a debit note already raised against the bill is held back from the payment.
    const adjustments = items
      .map((x) => ({ type: x.type, id: x.id, amount: round2(opts.part ? Math.min(opts.part, x.outstanding) : x.outstanding - (opts.less ?? 0)) }))
      .filter((a) => a.amount > 0);
    const amount = round2(adjustments.reduce((s, a) => s + a.amount, 0) + (opts.onAccount ?? 0));
    if (amount <= 0) return;
    createPayment({ partyId, date, mode, reference, amount, adjustments });
  });
}

function receive(plant: PlantCode, date: string, partyId: string, mode: PaymentMode, reference: string | undefined, amount: number, adjustments: { invoiceId: string; amount: number }[] = []): void {
  as(plant, 'AC', () => createReceipt({ partyId, date, mode, reference, amount, adjustments }));
}

/** Receipts against a plant's invoices dated up to `upTo`: scrap sales in full, the oldest Tax invoice in part. */
function invoiceReceiptSteps(plant: PlantCode, today: string): Step[] {
  const steps: Step[] = [];
  const invs = Object.values(getDb().invoices).filter((i) => i.plant === plant && i.status === 'ACTIVE' && i.date < today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.invoiceNo.localeCompare(b.invoiceNo));
  let taxDone = false;
  invs.forEach((inv, i) => {
    const date = addDays(inv.date, 1) < today ? addDays(inv.date, 1) : today;
    if (inv.kind === 'SCRAP') {
      steps.push({ date, run: () => receive(plant, date, inv.customerId, 'UPI', `UPI${(410275 + i * 7919).toString()}`, inv.total, [{ invoiceId: inv.id, amount: inv.total }]) });
    } else if (!taxDone) {
      taxDone = true;
      const part = Math.round(inv.total / 2);
      steps.push({ date, run: () => {
        const open = as(plant, 'AC', () => openInvoices(inv.customerId)).find((b) => b.invoiceId === inv.id);
        if (open) receive(plant, date, inv.customerId, 'NEFT', `UTR${(88310452 + i * 131).toString()}`, part, [{ invoiceId: inv.id, amount: Math.min(part, open.outstanding) }]);
      } });
    }
  });
  return steps;
}

/** The most recent day-of-month `day` strictly before today (within the last 30 days). */
function lastOn(today: string, day: number): string {
  for (let n = 1; n <= 31; n++) {
    const d = addDays(today, -n);
    if (Number(d.slice(8, 10)) === day) return d;
  }
  return addDays(today, -1);
}

const customersOf = (plant: PlantCode): Party[] =>
  Object.values(getDb().parties).filter((p) => p.plant === plant && p.kind === 'CUSTOMER').sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
const suppliersOf = (plant: PlantCode): Party[] =>
  Object.values(getDb().parties).filter((p) => p.plant === plant && p.kind === 'RM_SUPPLIER').sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));

/** Opening balances journal: cash, bank, customers (and suppliers) brought forward against the Head Office account. */
function openingJournal(plant: PlantCode, date: string, ho: string, bank: number, cash: number, debtors: [Party, number][], creditors: [Party, number][] = []): Step {
  return {
    date,
    run: () => {
      const lines: EntryInput[] = [
        { accountId: stdAccountId(plant, 'BANK'), debit: bank },
        { accountId: stdAccountId(plant, 'CASH'), debit: cash },
        ...debtors.map(([p, amt]): EntryInput => ({ accountId: partyAccountId(p.id), debit: amt })),
        ...creditors.map(([p, amt]): EntryInput => ({ accountId: partyAccountId(p.id), credit: amt })),
      ];
      const dr = lines.reduce((s, l) => s + (l.debit ?? 0), 0);
      const cr = lines.reduce((s, l) => s + (l.credit ?? 0), 0);
      lines.push({ accountId: ho, credit: round2(dr - cr) });
      as(plant, 'AC', () => createJournal({ date, narration: 'Opening balances brought forward', lines }));
    },
  };
}

const journal = (plant: PlantCode, date: string, narration: string, lines: EntryInput[]): Step =>
  ({ date, run: () => { as(plant, 'AC', () => createJournal({ date, narration, lines })); } });

// ───── PLX ─────

const PLX_VENDORS: VendorDef[] = [
  { id: 'PLX-SVC-11', name: 'Rudrapur Residency', town: 'Rudrapur', line1: 'Nainital Road', gstin: '05AAAFR0011A1Z1' },
  { id: 'PLX-SVC-12', name: 'Kumaon Travels', town: 'Rudrapur', line1: 'Gandhi Park Market', gstin: '05AAAFK0012B1Z2' },
  { id: 'PLX-SVC-13', name: 'Shiva Engineering Works', town: 'Kichha', line1: 'Industrial Estate, Kichha', gstin: '05AAAFS0013C1Z3' },
  { id: 'PLX-SVC-14', name: 'Highway Fuel Station', town: 'Rudrapur', line1: 'NH-74, Transit Camp', gstin: '05AAAFH0014D1Z4' },
  { id: 'PLX-SVC-15', name: 'Terai Roadlines', town: 'Rudrapur', line1: 'Transport Nagar' },
  { id: 'PLX-SVC-16', name: 'Pantnagar Stationers', town: 'Pantnagar', line1: 'Phool Bagh', gstin: '05AAAFP0016E1Z5' },
  { id: 'PLX-SVC-17', name: 'Bareilly Scientific Suppliers', town: 'Bareilly', line1: 'Civil Lines', gstin: '09AAAFB0017F1Z6' },
  { id: 'PLX-SVC-18', name: 'Annapurna Caterers', town: 'Rudrapur', line1: 'Awas Vikas', gstin: '05AAAFA0018G1Z7' },
];

const PLX_ACCOUNTS: AccountDef[] = [
  { key: 'hotel', name: 'Hotel & Lodging', hsnSac: '996311', gstRate: 12 },
  { key: 'travel', name: 'Travelling Expenses', hsnSac: '996411', gstRate: 5 },
  { key: 'repair', name: 'Repairs & Maintenance', hsnSac: '998719', gstRate: 18 },
  { key: 'diesel', name: 'Diesel for DG Set', hsnSac: '27101944', gstRate: 0 },
  { key: 'freight', name: 'Freight Inward', hsnSac: '996511', gstRate: 5 },
  { key: 'stationery', name: 'Printing & Stationery', hsnSac: '4820', gstRate: 18 },
  { key: 'welfare', name: 'Staff Welfare', hsnSac: '996331', gstRate: 5 },
  { key: 'lab', name: 'Laboratory Consumables', hsnSac: '3822', gstRate: 18 },
  { key: 'bankChg', name: 'Bank Charges', hsnSac: '997113', gstRate: 18 },
  { key: 'ho', name: 'Head Office Account', head: 'LIABILITIES' },
];

function plxStory(ctx: SeedContext): Step[] {
  const plant: PlantCode = 'PLX';
  const t = ctx.today;
  const d = (n: number) => addDays(t, -n);
  addVendors(plant, PLX_VENDORS);
  const A = addAccounts(plant, PLX_ACCOUNTS);
  const V: Record<string, Voucher> = {};
  const has = (id: string) => !!getDb().parties[id];
  const rent = has('PLX-SVC-01') && getDb().accounts['PLX-ACC-RENT'];
  const customers = customersOf(plant);
  const ym = (date: string) => date.slice(2, 4) + date.slice(5, 7);
  const ex = (key: string, def: ExpenseDef): Step => ({ date: def.date, run: () => expense(plant, def, V, key) });

  const steps: Step[] = [
    openingJournal(plant, d(30), A.ho, 2500000, 150000, customers.slice(0, 5).map((p, i): [Party, number] => [p, [485000, 320000, 265000, 190000, 145000][i]])),
    ex('stationery1', { date: d(28), vendor: 'PLX-SVC-16', account: A.stationery, billNo: 'PS/1187', centre: 'Admin',
      lines: [line('A4 paper reams', 20, 265, 18, { unit: 'REAM' }), line('Weighment slip rolls', 30, 140, 18, { unit: 'ROLL' })] }),
    ex('hotel1', { date: d(26), vendor: 'PLX-SVC-11', account: A.hotel, billNo: 'RR/2612', expsOfEmp: 'Sales team', centre: 'Admin',
      lines: [line('Room charges (buyer visit)', 3, 3200, 12, { unit: 'NIGHT' })] }),
    ex('diesel1', { date: d(25), vendor: 'PLX-SVC-14', account: A.diesel, billNo: 'HFS/4471', inputType: 'NO_INPUT',
      lines: [line('HSD for DG set', 240, 89.6, 0, { unit: 'LTR', input: false })] }),
    { date: d(24), run: () => {
      if (V.hotel1?.status === 'POSTED') as(plant, 'AC', () => raiseNote(V.hotel1.id, { type: 'DBN', date: d(24), amount: 3584, narration: 'Debit note: one night billed twice' }));
    } },
    { date: d(24), run: () => payVendor(plant, d(24), 'PLX-SVC-16', 'NEFT', 'UTR50311871', [V.stationery1?.id]) },
    ex('repair1', { date: d(23), vendor: 'PLX-SVC-13', account: A.repair, billNo: 'SEW/0918', centre: 'Washing Line', approve: true, expsOfEmp: 'Maintenance',
      lines: [line('Wash Line 2 gearbox overhaul', 1, 38500, 18), line('Bearings and seals', 1, 6200, 18)] }),
    ex('freight1', { date: d(21), vendor: 'PLX-SVC-15', account: A.freight, billNo: 'TRL/556', centre: 'Washing Line',
      lines: [line('Freight: bale lots from Moradabad', 1, 18000, 5, { rcm: true })] }),
    { date: d(20), run: () => payVendor(plant, d(20), 'PLX-SVC-11', 'NEFT', 'UTR50318204', [V.hotel1?.id], { less: 3584 }) },
    ex('lab1', { date: d(19), vendor: 'PLX-SVC-17', account: A.lab, billNo: 'BSS/7730', centre: 'Fibre Line',
      lines: [line('IV test reagents', 4, 1950, 18, { unit: 'KIT' })] }),
    { date: d(18), run: () => payVendor(plant, d(18), 'PLX-SVC-14', 'UPI', 'UPI771902', [V.diesel1?.id]) },
    ex('canteen1', { date: d(17), vendor: 'PLX-SVC-18', account: A.welfare, billNo: 'AC/1206', inputType: 'INELIGIBLE',
      lines: [line('Canteen tea and snacks', 1, 14600, 5)] }),
    journal(plant, d(16), 'Bank charges on NEFT/RTGS', [{ accountId: A.bankChg, debit: 590 }, { accountId: stdAccountId(plant, 'BANK'), credit: 590 }]),
    ex('travel1', { date: d(15), vendor: 'PLX-SVC-12', account: A.travel, billNo: 'KT/3391', expsOfEmp: 'Plant Head',
      lines: [line('Taxi Rudrapur to Delhi, buyer meeting', 1, 8400, 5)] }),
    ex('repair2', { date: d(14), vendor: 'PLX-SVC-13', account: A.repair, billNo: 'SEW/0951', centre: 'Fibre Line',
      lines: [line('Fibre line motor rewinding', 1, 12800, 18)] }),
    { date: d(13), run: () => payVendor(plant, d(13), 'PLX-SVC-13', 'NEFT', 'UTR50330561', [V.repair1?.id], { part: 30000 }) },
    ex('diesel2', { date: d(12), vendor: 'PLX-SVC-14', account: A.diesel, billNo: 'HFS/4602', inputType: 'NO_INPUT',
      lines: [line('HSD for DG set', 240, 90.1, 0, { unit: 'LTR', input: false })] }),
    { date: d(11), run: () => payVendor(plant, d(11), 'PLX-SVC-15', 'NEFT', 'UTR50334410', [V.freight1?.id]) },
    ex('travel2', { date: d(9), vendor: 'PLX-SVC-12', account: A.travel, billNo: 'KT/3412', cancel: 'Booked against the wrong vendor',
      lines: [line('Taxi Rudrapur to Pantnagar airport', 1, 2600, 5)] }),
    journal(plant, d(9), 'Cash withdrawn for petty cash', [{ accountId: stdAccountId(plant, 'CASH'), debit: 50000 }, { accountId: stdAccountId(plant, 'BANK'), credit: 50000 }]),
    ex('hotel2', { date: d(8), vendor: 'PLX-SVC-11', account: A.hotel, billNo: 'RR/2688', expsOfEmp: 'Auditors', centre: 'Admin',
      lines: [line('Room charges (auditor visit)', 2, 3200, 12, { unit: 'NIGHT' })] }),
    { date: d(5), run: () => payVendor(plant, d(5), 'PLX-SVC-17', 'NEFT', 'UTR50342287', [V.lab1?.id]) },
    ex('stationery2', { date: d(4), vendor: 'PLX-SVC-16', account: A.stationery, billNo: 'PS/1240', centre: 'Admin',
      lines: [line('Printer toner', 2, 1600, 18)] }),
    ex('lab2', { date: d(3), vendor: 'PLX-SVC-17', account: A.lab, billNo: 'BSS/7795', centre: 'Fibre Line',
      lines: [line('Moisture analyser calibration', 1, 5400, 18)] }),
    { date: d(3), run: () => payVendor(plant, d(3), 'PLX-SVC-12', 'CASH', undefined, [V.travel1?.id], { onAccount: 5000 }) },
    ex('canteen2', { date: d(2), vendor: 'PLX-SVC-18', account: A.welfare, billNo: 'AC/1219', inputType: 'INELIGIBLE',
      lines: [line('Canteen tea and snacks', 1, 7900, 5)] }),
  ];
  // Customer receipts against the opening balances (on account).
  const onAccount: [number, number, PaymentMode, string][] = [[27, 350000, 'NEFT', 'UTR61200341'], [22, 200000, 'NEFT', 'UTR61200977'], [14, 180000, 'CHEQUE', 'CHQ 004512'], [6, 250000, 'NEFT', 'UTR61203318']];
  onAccount.forEach(([n, amt, mode, ref], i) => {
    const c = customers[[0, 1, 2, 0][i]];
    if (c) steps.push({ date: d(n), run: () => receive(plant, d(n), c.id, mode, ref, amt) });
  });
  steps.push(...invoiceReceiptSteps(plant, t));
  // Monthly bills the recurring definitions will draft from next period on: this period's were booked by hand.
  if (rent) {
    const rd = lastOn(t, 1);
    const sd = lastOn(t, 7);
    const pd = lastOn(t, 10);
    steps.push(
      ex('rent', { date: rd, vendor: 'PLX-SVC-01', account: 'PLX-ACC-RENT', billNo: `KRP/R-${ym(rd)}`, approve: true, centre: 'Admin', lines: [line('Office and godown rent', 1, 45000, 18)] }),
      ex('security', { date: sd, vendor: 'PLX-SVC-02', account: 'PLX-ACC-SECURITY', billNo: `TGS/${ym(sd)}`, lines: [line('Security guards (4 posts)', 1, 64000, 18)] }),
      ex('power', { date: pd, vendor: 'PLX-SVC-03', account: 'PLX-ACC-POWER', billNo: `RPD/${ym(pd)}`, inputType: 'NO_INPUT', lines: [line('Electricity charges', 1, 182000, 0, { input: false })] }),
      { date: addDays(rd, 2) < t ? addDays(rd, 2) : rd, run: () => payVendor(plant, addDays(rd, 2) < t ? addDays(rd, 2) : rd, 'PLX-SVC-01', 'NEFT', 'UTR50300112', [V.rent?.id]) },
    );
  }
  return steps;
}

// ───── PLM ─────

const PLM_VENDORS: VendorDef[] = [
  { id: 'PLM-SVC-11', name: 'Kichha Engineering Works', town: 'Kichha', line1: 'Sitarganj Road', gstin: '05AAAFK0021H1Z8' },
  { id: 'PLM-SVC-12', name: 'Shivalik Roadways', town: 'Rudrapur', line1: 'Transport Nagar', gstin: '05AAAFS0022J1Z9' },
  { id: 'PLM-SVC-13', name: 'Sidcul Fuel Point', town: 'Rudrapur', line1: 'Sidcul Phase 1', gstin: '05AAAFS0023K1Z1' },
];

const PLM_ACCOUNTS: AccountDef[] = [
  { key: 'repair', name: 'Repairs & Maintenance', hsnSac: '998719', gstRate: 18 },
  { key: 'freight', name: 'Freight Outward', hsnSac: '996511', gstRate: 5 },
  { key: 'diesel', name: 'Diesel for DG Set', hsnSac: '27101944', gstRate: 0 },
  { key: 'bankChg', name: 'Bank Charges', hsnSac: '997113', gstRate: 18 },
  { key: 'ho', name: 'Head Office Account', head: 'LIABILITIES' },
];

function plmStory(ctx: SeedContext): Step[] {
  const plant: PlantCode = 'PLM';
  const t = ctx.today;
  const d = (n: number) => addDays(t, -n);
  addVendors(plant, PLM_VENDORS);
  const A = addAccounts(plant, PLM_ACCOUNTS);
  const V: Record<string, Voucher> = {};
  const customers = customersOf(plant);
  const suppliers = suppliersOf(plant);
  const ex = (key: string, def: ExpenseDef): Step => ({ date: def.date, run: () => expense(plant, def, V, key) });
  const steps: Step[] = [
    openingJournal(plant, d(30), A.ho, 1800000, 80000,
      customers.slice(0, 4).map((p, i): [Party, number] => [p, [410000, 275000, 160000, 120000][i]]),
      suppliers.slice(0, 2).map((p, i): [Party, number] => [p, [340000, 210000][i]])),
    ex('repair1', { date: d(27), vendor: 'PLM-SVC-11', account: A.repair, billNo: 'KEW/221', centre: 'Looms', lines: [line('Loom shuttle repairs', 1, 9800, 18)] }),
    ex('freight1', { date: d(20), vendor: 'PLM-SVC-12', account: A.freight, billNo: 'SRW/1043', centre: 'Admin', lines: [line('Freight: woven sacks to Bareilly', 1, 21000, 5, { rcm: true })] }),
    { date: d(18), run: () => payVendor(plant, d(18), 'PLM-SVC-11', 'NEFT', 'UTR72100453', [V.repair1?.id]) },
    journal(plant, d(16), 'Bank charges on NEFT/RTGS', [{ accountId: A.bankChg, debit: 472 }, { accountId: stdAccountId(plant, 'BANK'), credit: 472 }]),
    ex('diesel1', { date: d(15), vendor: 'PLM-SVC-13', account: A.diesel, billNo: 'SFP/6620', inputType: 'NO_INPUT', lines: [line('HSD for DG set', 205, 90.2, 0, { unit: 'LTR', input: false })] }),
    ex('repair2', { date: d(8), vendor: 'PLM-SVC-11', account: A.repair, billNo: 'KEW/248', centre: 'Tape Line', expsOfEmp: 'Maintenance',
      lines: [line('Tape line extruder screw rework', 1, 36000, 18)] }),
    { date: d(6), run: () => payVendor(plant, d(6), 'PLM-SVC-12', 'NEFT', 'UTR72104418', [V.freight1?.id]) },
    ex('freight2', { date: d(4), vendor: 'PLM-SVC-12', account: A.freight, billNo: 'SRW/1077', centre: 'Admin', lines: [line('Freight: cement bags to Dehradun', 1, 16500, 5, { rcm: true })] }),
  ];
  const sup = suppliers[0];
  if (sup) steps.push({ date: d(12), run: () => as(plant, 'AC', () => createPayment({ partyId: sup.id, date: d(12), mode: 'NEFT', reference: 'UTR72102290', amount: 200000, adjustments: [], narration: 'Against opening balance' })) });
  const rv: [number, number, number, string][] = [[25, 0, 300000, 'UTR81100217'], [10, 1, 150000, 'UTR81102745']];
  for (const [n, ci, amt, ref] of rv) {
    const c = customers[ci];
    if (c) steps.push({ date: d(n), run: () => receive(plant, d(n), c.id, 'NEFT', ref, amt) });
  }
  steps.push(...invoiceReceiptSteps(plant, t));
  return steps;
}

/** Demo story for both plants, with each plant's bill payments interleaved by date. */
export function buildAccountsDemo(_db: DbDraft, ctx: SeedContext): void {
  runInOrder([...billPaymentSteps('PLX'), ...plxStory(ctx)]);
  runInOrder([...billPaymentSteps('PLM'), ...plmStory(ctx)]);
}

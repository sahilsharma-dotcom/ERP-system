/**
 * Sales fixture (.scratch/erp-prototype/test-cases/README.md `sales`): 10 generic customers per plant, the price list
 * (order 10) and QC-passed FG lots in the FG Godown (order 30). Names are generic, GSTINs are placeholders.
 */
import { registerSeed, type SeedContext } from '@/data/seed.registry';
import { docNumber } from '@/lib/docNumber';
import { postStockMovement } from '@/lib/stock';
import { addDays, istAt } from '@/lib/time';
import { newId, type DbDraft } from '@/store/db';
import type { Address, Lot, Party, PlantCode, QcStatus } from '@/types';

interface CustomerSeed {
  id: string;
  name: string;
  city: string;
  state: string;
  line1: string;
  pincode: string;
  contact: string;
  terms: number;
  /** false → unregistered (no GSTIN). */
  gst?: boolean;
  ship?: Omit<Address, 'pincode'> & { pincode?: string };
}

const PLX_CUSTOMERS: CustomerSeed[] = [
  { id: 'C-01', name: 'Himalaya Cement Works', city: 'Dehradun', state: '05', line1: 'Plot 22, Selaqui Industrial Area', pincode: '248011', contact: 'Anil Negi', terms: 30 },
  { id: 'C-02', name: 'Kisan Fertilisers Ltd', city: 'Bareilly', state: '09', line1: 'B-14, Parsakhera Industrial Estate', pincode: '243502', contact: 'Ramesh Gangwar', terms: 45 },
  { id: 'C-03', name: 'Ganga Spinning Mills', city: 'Kanpur', state: '09', line1: '117/K, Panki Industrial Area', pincode: '208022', contact: 'Sanjay Awasthi', terms: 30 },
  { id: 'C-04', name: 'Doon Valley Furnishings', city: 'Haridwar', state: '05', line1: 'Sector 6A, SIDCUL', pincode: '249403', contact: 'Meena Rawat', terms: 15 },
  { id: 'C-05', name: 'Marudhar Fibre Industries', city: 'Bhilwara', state: '08', line1: 'F-31, RIICO Industrial Area', pincode: '311001', contact: 'Kailash Jain', terms: 30 },
  { id: 'C-06', name: 'Sabarmati Non-Wovens', city: 'Ahmedabad', state: '24', line1: '42, Naroda GIDC Phase II', pincode: '382330', contact: 'Hetal Patel', terms: 45 },
  { id: 'C-07', name: 'Sahyadri Home Textiles', city: 'Bhiwandi', state: '27', line1: 'Gala 9, Kalher Textile Park', pincode: '421302', contact: 'Prakash Kulkarni', terms: 30 },
  { id: 'C-08', name: 'Aravali Quilts & Pillows', city: 'Jaipur', state: '08', line1: 'E-77, Sitapura Industrial Area', pincode: '302022', contact: 'Sunita Sharma', terms: 15,
    ship: { line1: 'Warehouse 3, Kundli Industrial Area', city: 'Sonipat', stateCode: '06', pincode: '131028' } },
  { id: 'C-09', name: 'Narmada Geotex Pvt Ltd', city: 'Vadodara', state: '24', line1: 'Plot 310, Makarpura GIDC', pincode: '390010', contact: 'Jignesh Shah', terms: 60 },
  { id: 'C-10', name: 'Kumaon Fibrefill Works', city: 'Rudrapur', state: '05', line1: 'Khasra 48, Kichha Road', pincode: '263153', contact: 'Deepak Bisht', terms: 7, gst: false },
];

const PLM_CUSTOMERS: CustomerSeed[] = [
  { id: 'CM-01', name: 'Shivalik Cement Company', city: 'Roorkee', state: '05', line1: 'Plot 5, Bhagwanpur Industrial Area', pincode: '247661', contact: 'Vivek Saini', terms: 30 },
  { id: 'CM-02', name: 'Terai Agro Fertilisers', city: 'Pilibhit', state: '09', line1: 'Village Gajraula, Bareilly Road', pincode: '262001', contact: 'Harpreet Singh', terms: 45 },
  { id: 'CM-03', name: 'Rohilkhand Sugar Mills', city: 'Shahjahanpur', state: '09', line1: 'Mill Road, Rosa', pincode: '242406', contact: 'Arvind Mishra', terms: 30 },
  { id: 'CM-04', name: 'Bundelkhand Flour Mills', city: 'Jhansi', state: '09', line1: '18, Bijauli Industrial Area', pincode: '284135', contact: 'Rakesh Yadav', terms: 15 },
  { id: 'CM-05', name: 'Thar Cement Udyog', city: 'Jodhpur', state: '08', line1: 'G1-212, Boranada Industrial Area', pincode: '342012', contact: 'Mahendra Bhati', terms: 30 },
  { id: 'CM-06', name: 'Kutch Salt Refinery', city: 'Gandhidham', state: '24', line1: 'Plot 88, Sector 9', pincode: '370201', contact: 'Nilesh Thakkar', terms: 30 },
  { id: 'CM-07', name: 'Vidarbha Cotton Ginners', city: 'Akola', state: '27', line1: 'MIDC Phase III, Plot B-6', pincode: '444104', contact: 'Sachin Deshmukh', terms: 45 },
  { id: 'CM-08', name: 'Doaba Rice Mills', city: 'Jalandhar', state: '03', line1: 'Focal Point Extension', pincode: '144004', contact: 'Gurpreet Kaur', terms: 30 },
  { id: 'CM-09', name: 'Corbett Cattle Feeds', city: 'Kashipur', state: '05', line1: 'Ramnagar Road, Industrial Area', pincode: '244713', contact: 'Pankaj Joshi', terms: 15 },
  { id: 'CM-10', name: 'Malwa Agro Chemicals', city: 'Indore', state: '23', line1: '204, Sanwer Road Industrial Area', pincode: '452015', contact: 'Ritesh Agrawal', terms: 30, gst: false },
];

/** Placeholder GSTIN in the valid format: SS + AAAC + initial + 4 digits + K + 1Z + check. */
const placeholderGstin = (state: string, name: string, n: number): string =>
  `${state}AAAC${name.replace(/[^A-Z]/gi, '').charAt(0).toUpperCase() || 'X'}${String(1000 + n * 37).slice(-4)}K1Z${n % 10}`;

function seedCustomers(db: DbDraft, plant: PlantCode, list: CustomerSeed[], ctx: SeedContext) {
  list.forEach((c, i) => {
    const billing: Address = { line1: c.line1, city: c.city, stateCode: c.state, pincode: c.pincode };
    const registered = c.gst !== false;
    const p: Party = {
      id: c.id, plant, type: 'customer', kind: 'CUSTOMER', name: c.name, town: c.city,
      mobile: `98${String(37000000 + i * 104729 + (plant === 'PLM' ? 5003 : 0)).padStart(8, '0').slice(0, 8)}`,
      gstRegistered: registered, stateCode: c.state, billingAddress: billing,
      shippingAddress: c.ship ? { ...c.ship } : { ...billing }, contactPerson: c.contact, paymentTermsDays: c.terms,
      createdAt: new Date(ctx.now.getTime() - (120 - i) * 86400000).toISOString(),
    };
    if (registered) p.gstin = placeholderGstin(c.state, c.name, i + (plant === 'PLM' ? 11 : 1));
    db.parties[p.id] = p;
  });
}

type PriceSeed = [itemId: string, gradeId: string | undefined, uom: string, rates: [daysAgo: number, rate: number][]];

const PLX_PRICES: PriceSeed[] = [
  ['RPSF', 'SOLID_BLACK', 'kg', [[22, 95], [3, 98]]],
  ['RPSF', 'SOLID_WHITE', 'kg', [[22, 104], [3, 106]]],
  ['RPSF', 'HOLLOW', 'kg', [[40, 112]]],
  ['RPSF', 'HOLLOW_CONJ', 'kg', [[40, 124]]],
  ['RPSF', 'FIRE_RETARDANT', 'kg', [[40, 138]]],
  ['RPSF', 'ANTIBACTERIAL', 'kg', [[40, 142]]],
  ['RPET_CHIPS', 'CHIPS_BOTTLE', 'kg', [[30, 88]]],
  ['RPET_CHIPS', 'CHIPS_FIBRE', 'kg', [[30, 76]]],
  ['PET_FLAKES', 'FLK_NATURAL', 'kg', [[30, 62], [-7, 64]]],
  ['PET_FLAKES', 'FLK_GREEN', 'kg', [[30, 48]]],
];

const PLM_PRICES: PriceSeed[] = [
  ['CEMENT_BAG_50_PRINTED', undefined, 'nos', [[30, 6.4]]],
  ['FERTILIZER_BAG_50', undefined, 'nos', [[30, 9.25]]],
  ['SUGAR_BAG_50', undefined, 'nos', [[30, 7.1]]],
  ['BOPP_BAG_25', undefined, 'nos', [[30, 8.6]]],
  ['FIBC_1000', undefined, 'nos', [[30, 435]]],
  ['PLAIN_FABRIC', undefined, 'kg', [[30, 168]]],
];

function seedPrices(db: DbDraft, plant: PlantCode, list: PriceSeed[], ctx: SeedContext) {
  for (const [itemId, gradeId, uom, rates] of list) {
    if (!db.items[itemId]) continue;
    for (const [daysAgo, rate] of rates) {
      const id = newId('pl');
      db.priceList[id] = { id, plant, itemId, ...(gradeId ? { gradeId } : {}), uom, rate, effectiveFrom: addDays(ctx.today, -daysAgo) };
    }
  }
}

registerSeed({
  id: 'sales.customers',
  fixture: 'sales',
  order: 10,
  build(db, ctx) {
    seedCustomers(db, 'PLX', PLX_CUSTOMERS, ctx);
    seedCustomers(db, 'PLM', PLM_CUSTOMERS, ctx);
    seedPrices(db, 'PLX', PLX_PRICES, ctx);
    seedPrices(db, 'PLM', PLM_PRICES, ctx);
  },
});

type LotSeed = [itemId: string, gradeId: string | undefined, qty: number, daysAgo: number, qc?: QcStatus];

const PLX_LOTS: LotSeed[] = [
  ['RPSF', 'SOLID_BLACK', 5000, 22], ['RPSF', 'SOLID_BLACK', 8000, 18], ['RPSF', 'SOLID_BLACK', 4000, 13], ['RPSF', 'SOLID_BLACK', 3000, 1, 'PENDING'],
  ['RPSF', 'SOLID_WHITE', 6000, 15], ['RPSF', 'SOLID_WHITE', 3000, 6],
  ['RPSF', 'HOLLOW', 7500, 10], ['RPSF', 'HOLLOW', 1500, 4, 'HOLD'],
  ['RPSF', 'HOLLOW_CONJ', 4200, 9],
  ['RPSF', 'FIRE_RETARDANT', 2400, 12],
  ['RPSF', 'ANTIBACTERIAL', 1800, 8],
  ['RPET_CHIPS', 'CHIPS_BOTTLE', 12000, 7],
];

const PLM_LOTS: LotSeed[] = [
  ['SUGAR_BAG_50', undefined, 50000, 9], ['SUGAR_BAG_50', undefined, 25000, 3],
  ['FIBC_1000', undefined, 400, 11],
  ['PLAIN_FABRIC', undefined, 3600, 5],
];

function seedLots(db: DbDraft, plant: PlantCode, list: LotSeed[], ctx: SeedContext) {
  const fg = `${plant}-FG_GODOWN`;
  for (const [itemId, gradeId, qty, daysAgo, qc = 'PASSED'] of list) {
    const item = db.items[itemId];
    if (!item || !db.zones[fg]) continue;
    const day = addDays(ctx.today, -daysAgo);
    const at = istAt(day, 13, 30).toISOString();
    const lot: Lot = {
      id: newId('lot'), plant, lotNo: docNumber.next(plant, 'LOT', istAt(day, 12)), itemId, gradeId, qty, zoneId: fg,
      source: 'SHIFT_LOG', sourceId: 'sales.fgStock', shiftDate: day, shift: 'A', producedAt: at,
      qcStatus: qc, blocked: qc === 'HOLD',
      qcHistory: qc === 'PENDING' ? [] : [{ decision: qc === 'HOLD' ? 'HOLD' : 'PASS', remarks: qc === 'HOLD' ? 'Denier variation, re-test' : 'Within spec', inspector: 'Pooja Joshi', at }],
    };
    if (!gradeId) delete lot.gradeId;
    db.lots[lot.id] = lot;
    postStockMovement({ plant, itemId, gradeId, zoneId: fg, lotId: lot.id, qty, uom: item.uom, refType: 'OPENING', refId: lot.id, refNo: lot.lotNo, at });
  }
}

registerSeed({
  id: 'sales.fgStock',
  fixture: 'sales',
  order: 30,
  build(db, ctx) {
    seedLots(db, 'PLX', PLX_LOTS, ctx);
    seedLots(db, 'PLM', PLM_LOTS, ctx);
  },
});

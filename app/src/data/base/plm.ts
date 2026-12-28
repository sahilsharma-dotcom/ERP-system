import type { Grade, Item, Machine, StageConfig, Zone } from '@/types';

/** Plant B: Pashupati Laminators (PP/HDPE woven packaging). Scope §6.3, §6.5, §10; S-60 extends. */
export const PLM_ZONES: Zone[] = [
  { id: 'PLM-RM_STORE', plant: 'PLM', code: 'RM_STORE', name: 'RM Store', sort: 1 },
  { id: 'PLM-WIP', plant: 'PLM', code: 'WIP', name: 'WIP Area', sort: 2 },
  { id: 'PLM-FG_GODOWN', plant: 'PLM', code: 'FG_GODOWN', name: 'FG Godown', sort: 3 },
  { id: 'PLM-SCRAP_YARD', plant: 'PLM', code: 'SCRAP_YARD', name: 'Scrap Yard', sort: 4 },
  { id: 'PLM-STORES', plant: 'PLM', code: 'STORES', name: 'Stores', sort: 5 },
];

const i = (x: Omit<Item, 'plant'>): Item => ({ plant: 'PLM', ...x });

export const PLM_ITEMS: Item[] = [
  // Raw material (RM Store)
  i({ id: 'PP_RAFFIA', code: 'PPRF02LA', name: 'PP raffia granules PPRF02LA', category: 'RM', uom: 'kg', hsn: '3902', gstRate: 18, defaultZone: 'RM_STORE', altUom: { uom: 'bags', factor: 25 }, stockPolicy: [{ minStock: 60000, avgDailyConsumption: 24000 }] }),
  i({ id: 'HDPE_GRANULES', code: 'HDPE-RF', name: 'HDPE granules (raffia)', category: 'RM', uom: 'kg', hsn: '3901', gstRate: 18, defaultZone: 'RM_STORE', altUom: { uom: 'bags', factor: 25 }, stockPolicy: [{ minStock: 20000, avgDailyConsumption: 6000 }] }),
  i({ id: 'CALCIUM_FILLER', code: 'CACO3-W', name: 'Calcium filler (white)', category: 'RM', uom: 'kg', hsn: '3824', gstRate: 18, defaultZone: 'RM_STORE', altUom: { uom: 'bags', factor: 25 }, stockPolicy: [{ minStock: 8000, avgDailyConsumption: 3000 }] }),
  i({ id: 'MASTERBATCH', code: 'MB', name: 'Masterbatch', category: 'RM', uom: 'kg', hsn: '3206', gstRate: 18, defaultZone: 'RM_STORE' }),
  i({ id: 'INK', code: 'INK-FLEXO', name: 'Flexo printing ink', category: 'RM', uom: 'kg', hsn: '3215', gstRate: 18, defaultZone: 'RM_STORE' }),
  i({ id: 'THREAD', code: 'THR-PP', name: 'Stitching thread (PP)', category: 'RM', uom: 'kg', hsn: '5402', gstRate: 12, defaultZone: 'RM_STORE' }),
  i({ id: 'BOPP_FILM', code: 'BOPP-18', name: 'BOPP film 18 micron', category: 'RM', uom: 'kg', hsn: '3920', gstRate: 18, defaultZone: 'RM_STORE' }),
  // WIP
  i({ id: 'MIX_COMPOUND', code: 'WIP-MIX', name: 'Mixed compound', category: 'WIP', uom: 'kg', hsn: '3902', gstRate: 18, defaultZone: 'WIP' }),
  i({ id: 'TAPE', code: 'WIP-TAPE', name: 'PP tape (yarn)', category: 'WIP', uom: 'kg', hsn: '5407', gstRate: 5, defaultZone: 'WIP' }),
  i({ id: 'FABRIC', code: 'WIP-FAB', name: 'Woven fabric roll', category: 'WIP', uom: 'kg', hsn: '5407', gstRate: 5, defaultZone: 'WIP', sellable: true, altUom: { uom: 'rolls', factor: 120 }, scrapItemId: 'SCRAP_CUTTING' }),
  i({ id: 'LAM_FABRIC', code: 'WIP-LAMFAB', name: 'Laminated fabric', category: 'WIP', uom: 'kg', hsn: '5407', gstRate: 5, defaultZone: 'WIP', scrapItemId: 'SCRAP_CUTTING' }),
  i({ id: 'PRINTED_FABRIC', code: 'WIP-PRTFAB', name: 'Printed fabric', category: 'WIP', uom: 'kg', hsn: '5407', gstRate: 5, defaultZone: 'WIP', scrapItemId: 'SCRAP_CUTTING' }),
  i({ id: 'BAGS_LOOSE', code: 'WIP-BAGS', name: 'Stitched bags (loose)', category: 'WIP', uom: 'kg', hsn: '6305', gstRate: 5, defaultZone: 'WIP', scrapItemId: 'SCRAP_REJECTED_BAGS' }),
  // Finished goods (bags in nos; 1 bale = bagsPerBale)
  i({ id: 'CEMENT_BAG_50_PRINTED', code: 'FG-CEM50P', name: 'Cement bag 50 kg, printed', category: 'FG', uom: 'nos', hsn: '6305', gstRate: 5, defaultZone: 'FG_GODOWN', sellable: true, mto: true, kgPerUnit: 0.0622, bagsPerBale: 500, altUom: { uom: 'bales', factor: 500 }, scrapItemId: 'SCRAP_REJECTED_BAGS' }),
  i({ id: 'FERTILIZER_BAG_50', code: 'FG-FERT50', name: 'Fertilizer bag 50 kg (HDPE, laminated)', category: 'FG', uom: 'nos', hsn: '6305', gstRate: 5, defaultZone: 'FG_GODOWN', sellable: true, mto: true, kgPerUnit: 0.095, bagsPerBale: 500, altUom: { uom: 'bales', factor: 500 }, scrapItemId: 'SCRAP_REJECTED_BAGS' }),
  i({ id: 'SUGAR_BAG_50', code: 'FG-SUG50', name: 'Sugar bag 50 kg (plain)', category: 'FG', uom: 'nos', hsn: '6305', gstRate: 5, defaultZone: 'FG_GODOWN', sellable: true, kgPerUnit: 0.075, bagsPerBale: 500, altUom: { uom: 'bales', factor: 500 }, scrapItemId: 'SCRAP_REJECTED_BAGS' }),
  i({ id: 'BOPP_BAG_25', code: 'FG-BOPP25', name: 'BOPP bag 25 kg, printed', category: 'FG', uom: 'nos', hsn: '6305', gstRate: 5, defaultZone: 'FG_GODOWN', sellable: true, mto: true, kgPerUnit: 0.065, bagsPerBale: 1000, altUom: { uom: 'bales', factor: 1000 }, scrapItemId: 'SCRAP_REJECTED_BAGS' }),
  i({ id: 'FIBC_1000', code: 'FG-FIBC1T', name: 'FIBC jumbo bag 1 MT', category: 'FG', uom: 'nos', hsn: '6305', gstRate: 5, defaultZone: 'FG_GODOWN', sellable: true, kgPerUnit: 2.4, bagsPerBale: 20, altUom: { uom: 'bales', factor: 20 } }),
  i({ id: 'PLAIN_FABRIC', code: 'FG-FAB', name: 'Plain woven fabric (for sale)', category: 'FG', uom: 'kg', hsn: '5407', gstRate: 5, defaultZone: 'FG_GODOWN', sellable: true, altUom: { uom: 'rolls', factor: 120 } }),
  // Scrap / reusable
  i({ id: 'SCRAP_TAPE_WASTE', code: 'SC-TAPE', name: 'Tape waste', category: 'SCRAP', uom: 'kg', hsn: '3915', gstRate: 18, defaultZone: 'SCRAP_YARD', sellable: true }),
  i({ id: 'SCRAP_CUTTING', code: 'SC-CUT', name: 'Cutting waste', category: 'SCRAP', uom: 'kg', hsn: '3915', gstRate: 18, defaultZone: 'SCRAP_YARD', sellable: true }),
  i({ id: 'SCRAP_REJECTED_BAGS', code: 'SC-REJBAG', name: 'Rejected bags', category: 'SCRAP', uom: 'kg', hsn: '3915', gstRate: 18, defaultZone: 'SCRAP_YARD', sellable: true }),
  i({ id: 'REUSABLE_PP', code: 'WIP-REGRIND', name: 'PP regrind (reusable)', category: 'WIP', uom: 'kg', hsn: '3915', gstRate: 18, defaultZone: 'WIP' }),
  // Consumables & spares
  i({ id: 'SPARE_LOOM_SHUTTLE', code: 'SP-SHUTTLE', name: 'Loom shuttle', category: 'CONSUMABLE', uom: 'nos', hsn: '8448', gstRate: 18, defaultZone: 'STORES' }),
  i({ id: 'SPARE_DIE_HEATER', code: 'SP-HEATER', name: 'Die band heater', category: 'CONSUMABLE', uom: 'nos', hsn: '8516', gstRate: 18, defaultZone: 'STORES' }),
  i({ id: 'SPARE_NEEDLE', code: 'SP-NEEDLE', name: 'Stitching needles (pack)', category: 'CONSUMABLE', uom: 'nos', hsn: '8452', gstRate: 18, defaultZone: 'STORES' }),
];

const g = (id: string, itemId: string, name: string, sort: number): Grade => ({ id, itemId, name, sort });

export const PLM_GRADES: Grade[] = [
  g('MB_YELLOW', 'MASTERBATCH', 'Yellow', 1),
  g('MB_RED', 'MASTERBATCH', 'Red', 2),
  g('MB_BLUE', 'MASTERBATCH', 'Blue', 3),
  g('TAPE_NAT', 'TAPE', 'Natural', 1),
  g('TAPE_WHT', 'TAPE', 'White', 2),
  // Fabric rolls: width" × GSM × colour
  g('FAB_24_70_NAT', 'FABRIC', '24" · 70 GSM · Natural', 1),
  g('FAB_30_80_WHT', 'FABRIC', '30" · 80 GSM · White', 2),
  g('FAB_36_90_YEL', 'FABRIC', '36" · 90 GSM · Yellow', 3),
  g('FAB_48_120_WHT', 'FABRIC', '48" · 120 GSM · White', 4),
  g('FAB_90_200_NAT', 'FABRIC', '90" · 200 GSM · Natural', 5),
];

/** Lamination is optional: loom fabric may go straight to Printing (TC-S60-02). */
export const PLM_STAGES: StageConfig[] = [
  { id: 'MIXING', plant: 'PLM', name: 'Mixing', order: 1, isFirst: true,
    inputs: [{ itemId: 'PP_RAFFIA', zone: 'RM_STORE' }, { itemId: 'HDPE_GRANULES', zone: 'RM_STORE' }, { itemId: 'CALCIUM_FILLER', zone: 'RM_STORE' }, { itemId: 'MASTERBATCH', zone: 'RM_STORE' }, { itemId: 'REUSABLE_PP', zone: 'WIP' }],
    outputs: [{ itemId: 'MIX_COMPOUND', zone: 'WIP' }], waste: { sellable: [], reusable: ['REUSABLE_PP'] } },
  { id: 'TAPE_EXTRUSION', plant: 'PLM', name: 'Tape Extrusion', order: 2,
    inputs: [{ itemId: 'MIX_COMPOUND', zone: 'WIP' }], outputs: [{ itemId: 'TAPE', zone: 'WIP' }], waste: { sellable: ['SCRAP_TAPE_WASTE'], reusable: ['REUSABLE_PP'] } },
  { id: 'CIRCULAR_LOOMS', plant: 'PLM', name: 'Circular Looms', order: 3,
    inputs: [{ itemId: 'TAPE', zone: 'WIP' }], outputs: [{ itemId: 'FABRIC', zone: 'WIP' }], waste: { sellable: ['SCRAP_TAPE_WASTE'], reusable: ['REUSABLE_PP'] } },
  { id: 'LAMINATION', plant: 'PLM', name: 'Lamination / Coating', order: 4, optional: true,
    inputs: [{ itemId: 'FABRIC', zone: 'WIP' }, { itemId: 'BOPP_FILM', zone: 'RM_STORE' }], outputs: [{ itemId: 'LAM_FABRIC', zone: 'WIP' }], waste: { sellable: ['SCRAP_CUTTING'], reusable: [] } },
  { id: 'PRINTING', plant: 'PLM', name: 'Printing', order: 5,
    inputs: [{ itemId: 'LAM_FABRIC', zone: 'WIP' }, { itemId: 'FABRIC', zone: 'WIP' }], outputs: [{ itemId: 'PRINTED_FABRIC', zone: 'WIP' }], waste: { sellable: ['SCRAP_CUTTING'], reusable: [] } },
  { id: 'CUTTING_STITCHING', plant: 'PLM', name: 'Cutting & Stitching', order: 6,
    inputs: [{ itemId: 'PRINTED_FABRIC', zone: 'WIP' }, { itemId: 'FABRIC', zone: 'WIP' }], outputs: [{ itemId: 'BAGS_LOOSE', zone: 'WIP' }], waste: { sellable: ['SCRAP_CUTTING', 'SCRAP_REJECTED_BAGS'], reusable: [] } },
  { id: 'BALING', plant: 'PLM', name: 'Baling', order: 7, isFinal: true,
    inputs: [{ itemId: 'BAGS_LOOSE', zone: 'WIP' }],
    outputs: [{ itemId: 'CEMENT_BAG_50_PRINTED', zone: 'FG_GODOWN' }, { itemId: 'FERTILIZER_BAG_50', zone: 'FG_GODOWN' }, { itemId: 'SUGAR_BAG_50', zone: 'FG_GODOWN' }, { itemId: 'BOPP_BAG_25', zone: 'FG_GODOWN' }, { itemId: 'FIBC_1000', zone: 'FG_GODOWN' }],
    waste: { sellable: ['SCRAP_REJECTED_BAGS'], reusable: [] } },
];

const m = (code: string, name: string, stage: string, capacityKgHr: number, targetYield: number): Machine => ({
  id: `PLM-${code}`, plant: 'PLM', code, name, stage, capacityKgHr, targetYield, status: 'RUNNING',
});

export const PLM_MACHINES: Machine[] = [
  m('MX-01', 'Mixer 1', 'MIXING', 3000, 99.5),
  ...[1, 2, 3, 4].map((n) => m(`TL-0${n}`, `Tape Line ${n}`, 'TAPE_EXTRUSION', 450, 97)),
  ...Array.from({ length: 40 }, (_, k) => m(`CL-${String(k + 1).padStart(2, '0')}`, `Circular Loom ${k + 1}`, 'CIRCULAR_LOOMS', 45, 98.5)),
  m('LM-01', 'Lamination Line 1', 'LAMINATION', 600, 97.5),
  m('PR-01', 'Printing Machine 1', 'PRINTING', 500, 98),
  m('PR-02', 'Printing Machine 2', 'PRINTING', 500, 98),
  ...[1, 2, 3, 4, 5, 6].map((n) => m(`CS-0${n}`, `Cutting & Stitching ${n}`, 'CUTTING_STITCHING', 250, 97)),
  m('BL-01', 'Baling Press 1', 'BALING', 800, 99.8),
];

import type { Grade, Item, Machine, StageConfig, Zone } from '@/types';

/** Plant A: Pashupati Polytex (PET recycling). Scope §6.2, §6.5, §10. */
export const PLX_ZONES: Zone[] = [
  { id: 'PLX-BALE_YARD', plant: 'PLX', code: 'BALE_YARD', name: 'Bale Yard', sort: 1 },
  { id: 'PLX-WIP', plant: 'PLX', code: 'WIP', name: 'WIP Area', sort: 2 },
  { id: 'PLX-FG_GODOWN', plant: 'PLX', code: 'FG_GODOWN', name: 'FG Godown', sort: 3 },
  { id: 'PLX-SCRAP_YARD', plant: 'PLX', code: 'SCRAP_YARD', name: 'Scrap Yard', sort: 4 },
  { id: 'PLX-STORES', plant: 'PLX', code: 'STORES', name: 'Stores', sort: 5 },
];

const i = (x: Omit<Item, 'plant'>): Item => ({ plant: 'PLX', ...x });

export const PLX_ITEMS: Item[] = [
  // Raw material: grades CLEAR / GREEN / BROWN / MIXED / REJECTS
  i({ id: 'PET_BALES', code: 'RM-PET-BALE', name: 'PET bottle bales', category: 'RM', uom: 'kg', hsn: '3915', gstRate: 5, defaultZone: 'BALE_YARD', altUom: { uom: 'bales', factor: 250 },
      stockPolicy: [
        { gradeId: 'CLEAR', minStock: 150000, avgDailyConsumption: 50000 },
        { gradeId: 'GREEN', minStock: 30000, avgDailyConsumption: 9000 },
        { gradeId: 'BROWN', minStock: 15000, avgDailyConsumption: 4000 },
        { gradeId: 'MIXED', minStock: 20000, avgDailyConsumption: 6000 },
      ] }),
  // WIP chain
  i({ id: 'PET_OPENED', code: 'WIP-OPENED', name: 'Opened bottles', category: 'WIP', uom: 'kg', hsn: '3915', gstRate: 5, defaultZone: 'WIP' }),
  i({ id: 'PET_SORTED', code: 'WIP-SORTED', name: 'Sorted & de-labelled bottles', category: 'WIP', uom: 'kg', hsn: '3915', gstRate: 5, defaultZone: 'WIP' }),
  i({ id: 'PET_GROUND', code: 'WIP-GROUND', name: 'Ground flakes (unwashed)', category: 'WIP', uom: 'kg', hsn: '3915', gstRate: 5, defaultZone: 'WIP' }),
  i({ id: 'PET_FLAKES', code: 'WIP-FLAKES', name: 'rPET flakes', category: 'WIP', uom: 'kg', hsn: '3915', gstRate: 5, defaultZone: 'WIP', sellable: true, scrapItemId: 'SCRAP_REJECTS' }),
  // Finished goods
  i({ id: 'RPSF', code: 'FG-RPSF', name: 'rPSF fibre', category: 'FG', uom: 'kg', hsn: '5503', gstRate: 18, defaultZone: 'FG_GODOWN', sellable: true, altUom: { uom: 'bales', factor: 300 }, scrapItemId: 'SCRAP_FIBRE_WASTE' }),
  i({ id: 'RPET_CHIPS', code: 'FG-CHIPS', name: 'rPET chips', category: 'FG', uom: 'kg', hsn: '3907', gstRate: 18, defaultZone: 'FG_GODOWN', sellable: true, altUom: { uom: 'jumbo bags', factor: 1000 }, scrapItemId: 'SCRAP_REJECTS' }),
  // Scrap (sellable) and reusable
  i({ id: 'SCRAP_LABELS_CAPS', code: 'SC-LBLCAP', name: 'Labels & caps (PP/HDPE)', category: 'SCRAP', uom: 'kg', hsn: '3915', gstRate: 18, defaultZone: 'SCRAP_YARD', sellable: true }),
  i({ id: 'SCRAP_REJECTS', code: 'SC-REJ', name: 'PET rejects', category: 'SCRAP', uom: 'kg', hsn: '3915', gstRate: 18, defaultZone: 'SCRAP_YARD', sellable: true }),
  i({ id: 'SCRAP_FIBRE_WASTE', code: 'SC-FIBWST', name: 'Fibre waste', category: 'SCRAP', uom: 'kg', hsn: '5505', gstRate: 18, defaultZone: 'SCRAP_YARD', sellable: true }),
  i({ id: 'REUSABLE_PET', code: 'WIP-REUSE', name: 'Reusable PET fines', category: 'WIP', uom: 'kg', hsn: '3915', gstRate: 5, defaultZone: 'WIP' }),
  // Consumables & spares (Stores)
  i({ id: 'CONS_CAUSTIC', code: 'CS-NAOH', name: 'Caustic soda flakes', category: 'CONSUMABLE', uom: 'kg', hsn: '2815', gstRate: 18, defaultZone: 'STORES', stockPolicy: [{ minStock: 2000, avgDailyConsumption: 400 }] }),
  i({ id: 'CONS_DETERGENT', code: 'CS-DET', name: 'Wash detergent', category: 'CONSUMABLE', uom: 'kg', hsn: '3402', gstRate: 18, defaultZone: 'STORES', stockPolicy: [{ minStock: 500, avgDailyConsumption: 60 }] }),
  i({ id: 'CONS_SPIN_FINISH', code: 'CS-SPF', name: 'Spin finish oil', category: 'CONSUMABLE', uom: 'litre', hsn: '3403', gstRate: 18, defaultZone: 'STORES' }),
  i({ id: 'SPARE_GRINDER_BLADE', code: 'SP-GRBLD', name: 'Grinder blade set', category: 'CONSUMABLE', uom: 'nos', hsn: '8208', gstRate: 18, defaultZone: 'STORES' }),
  i({ id: 'SPARE_BEARING', code: 'SP-BRG6205', name: 'Bearing 6205-ZZ', category: 'CONSUMABLE', uom: 'nos', hsn: '8482', gstRate: 18, defaultZone: 'STORES' }),
  i({ id: 'SPARE_SCREEN_MESH', code: 'SP-MESH', name: 'Wash-line screen mesh', category: 'CONSUMABLE', uom: 'nos', hsn: '7314', gstRate: 18, defaultZone: 'STORES' }),
];

const g = (id: string, itemId: string, name: string, sort: number): Grade => ({ id, itemId, name, sort });

export const PLX_GRADES: Grade[] = [
  g('CLEAR', 'PET_BALES', 'Clear PET', 1),
  g('GREEN', 'PET_BALES', 'Green PET', 2),
  g('BROWN', 'PET_BALES', 'Brown PET', 3),
  g('MIXED', 'PET_BALES', 'Mixed', 4),
  g('REJECTS', 'PET_BALES', 'Rejects', 5),
  g('FLK_NATURAL', 'PET_FLAKES', 'Natural flakes', 1),
  g('FLK_GREEN', 'PET_FLAKES', 'Green flakes', 2),
  g('FLK_BROWN', 'PET_FLAKES', 'Brown flakes', 3),
  g('SOLID_BLACK', 'RPSF', 'Solid Black', 1),
  g('SOLID_WHITE', 'RPSF', 'Solid White / Off-White', 2),
  g('HOLLOW', 'RPSF', 'Hollow', 3),
  g('HOLLOW_CONJ', 'RPSF', 'Hollow Conjugated', 4),
  g('FIRE_RETARDANT', 'RPSF', 'Fire Retardant', 5),
  g('ANTIBACTERIAL', 'RPSF', 'Antibacterial', 6),
  g('CHIPS_BOTTLE', 'RPET_CHIPS', 'Bottle grade', 1),
  g('CHIPS_FIBRE', 'RPET_CHIPS', 'Fibre grade', 2),
];

/** Stage order = process order (TC-S20-01). */
export const PLX_STAGES: StageConfig[] = [
  { id: 'BALE_OPENING', plant: 'PLX', name: 'Bale Opening', order: 1, isFirst: true,
    inputs: [{ itemId: 'PET_BALES', zone: 'BALE_YARD' }], outputs: [{ itemId: 'PET_OPENED', zone: 'WIP' }], waste: { sellable: ['SCRAP_REJECTS'], reusable: [] } },
  { id: 'SORTING', plant: 'PLX', name: 'Sorting / De-labelling', order: 2,
    inputs: [{ itemId: 'PET_OPENED', zone: 'WIP' }], outputs: [{ itemId: 'PET_SORTED', zone: 'WIP' }], waste: { sellable: ['SCRAP_LABELS_CAPS', 'SCRAP_REJECTS'], reusable: [] } },
  { id: 'GRINDING', plant: 'PLX', name: 'Grinding', order: 3,
    inputs: [{ itemId: 'PET_SORTED', zone: 'WIP' }], outputs: [{ itemId: 'PET_GROUND', zone: 'WIP' }], waste: { sellable: ['SCRAP_REJECTS'], reusable: ['REUSABLE_PET'] } },
  // Hot Wash can take bales straight from the Bale Yard (the standard demo log, TC-S21-12) or ground flakes.
  { id: 'HOT_WASH', plant: 'PLX', name: 'Hot Wash', order: 4,
    inputs: [{ itemId: 'PET_BALES', zone: 'BALE_YARD' }, { itemId: 'PET_GROUND', zone: 'WIP' }], outputs: [{ itemId: 'PET_FLAKES', zone: 'WIP' }],
    waste: { sellable: ['SCRAP_LABELS_CAPS', 'SCRAP_REJECTS'], reusable: ['REUSABLE_PET'] } },
  { id: 'DRYING', plant: 'PLX', name: 'Drying', order: 5,
    inputs: [{ itemId: 'PET_FLAKES', zone: 'WIP' }], outputs: [{ itemId: 'PET_FLAKES', zone: 'WIP' }], waste: { sellable: [], reusable: ['REUSABLE_PET'] } },
  { id: 'FIBRE_SPINNING', plant: 'PLX', name: 'Fibre Spinning', order: 6, isFinal: true,
    inputs: [{ itemId: 'PET_FLAKES', zone: 'WIP' }], outputs: [{ itemId: 'RPSF', zone: 'WIP' }], waste: { sellable: ['SCRAP_FIBRE_WASTE'], reusable: ['REUSABLE_PET'] } },
  { id: 'EXTRUSION', plant: 'PLX', name: 'Extrusion', order: 7, isFinal: true,
    inputs: [{ itemId: 'PET_FLAKES', zone: 'WIP' }], outputs: [{ itemId: 'RPET_CHIPS', zone: 'WIP' }], waste: { sellable: ['SCRAP_REJECTS'], reusable: ['REUSABLE_PET'] } },
];

const m = (code: string, name: string, stage: string, capacityKgHr: number, targetYield: number): Machine => ({
  id: `PLX-${code}`, plant: 'PLX', code, name, stage, capacityKgHr, targetYield, status: 'RUNNING',
});

export const PLX_MACHINES: Machine[] = [
  m('BO-01', 'Bale Opener 1', 'BALE_OPENING', 8000, 98),
  m('SB-01', 'Sorting Belt 1', 'SORTING', 4000, 96),
  m('SB-02', 'Sorting Belt 2', 'SORTING', 4000, 96),
  m('GR-01', 'Grinder 1', 'GRINDING', 2800, 99),
  m('GR-02', 'Grinder 2', 'GRINDING', 2800, 99),
  m('GR-03', 'Grinder 3', 'GRINDING', 2800, 99),
  m('HW-01', 'Wash Line 1', 'HOT_WASH', 4000, 85),
  m('HW-02', 'Wash Line 2', 'HOT_WASH', 4000, 85),
  m('DR-01', 'Dryer 1', 'DRYING', 3500, 98.5),
  m('DR-02', 'Dryer 2', 'DRYING', 3500, 98.5),
  m('FS-01', 'Fibre Spinning Line 1', 'FIBRE_SPINNING', 2200, 96),
  m('FS-02', 'Fibre Spinning Line 2', 'FIBRE_SPINNING', 2200, 96),
  m('FS-03', 'Fibre Spinning Line 3', 'FIBRE_SPINNING', 2200, 96),
  m('EX-01', 'Extruder 1', 'EXTRUSION', 1500, 97),
];

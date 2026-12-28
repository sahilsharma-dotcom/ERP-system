import { getDb } from '@/store/db';
import { asRole, loadFixture } from '@/test/helpers';
import { docNumber } from '@/lib/docNumber';
import { truckIn } from '@/modules/procurement/service';
import { createParty } from '@/modules/masters/parties.service';
import { plantOverview, stageConfig } from '../plant.service';

describe('S-60 Laminators plant config + seed', () => {
  it('TC-S60-01 stageConfig(PLM) is the 7 packaging stages in order, each with inputs and outputs', () => {
    const st = stageConfig('PLM');
    expect(st.map((s) => s.name)).toEqual(['Mixing', 'Tape Extrusion', 'Circular Looms', 'Lamination / Coating', 'Printing', 'Cutting & Stitching', 'Baling']);
    for (const s of st) {
      expect(s.inputs.length).toBeGreaterThan(0);
      expect(s.outputs.length).toBeGreaterThan(0);
      expect(s.inputCategories.length).toBeGreaterThan(0);
      expect(s.outputCategories.length).toBeGreaterThan(0);
    }
  });

  it('TC-S60-02 each stage output feeds the next stage; Lamination is optional (loom fabric goes to Printing)', () => {
    const st = stageConfig('PLM');
    for (let i = 0; i < st.length - 1; i++) {
      const outs = st[i].outputs.map((o) => o.itemId);
      expect(st[i + 1].inputs.some((x) => outs.includes(x.itemId))).toBe(true);
    }
    const lam = st.find((s) => s.id === 'LAMINATION')!;
    const printing = st.find((s) => s.id === 'PRINTING')!;
    expect(lam.optional).toBe(true);
    expect(printing.inputs.map((x) => x.itemId)).toContain('FABRIC');
  });

  it('TC-S60-03 seed items cover RM, WIP, bags, FIBC and scrap', () => {
    const items = Object.values(getDb().items).filter((i) => i.plant === 'PLM');
    const codes = items.map((i) => i.code);
    expect(codes).toContain('PPRF02LA');
    for (const id of ['HDPE_GRANULES', 'CALCIUM_FILLER', 'MASTERBATCH', 'INK', 'THREAD', 'BOPP_FILM', 'TAPE', 'FABRIC', 'CEMENT_BAG_50_PRINTED', 'FERTILIZER_BAG_50', 'SUGAR_BAG_50', 'BOPP_BAG_25', 'FIBC_1000']) {
      expect(items.some((i) => i.id === id)).toBe(true);
    }
    const mb = Object.values(getDb().grades).filter((g) => g.itemId === 'MASTERBATCH').map((g) => g.name);
    expect(mb).toEqual(expect.arrayContaining(['Yellow', 'Red', 'Blue']));
    expect(items.filter((i) => i.category === 'SCRAP').length).toBeGreaterThanOrEqual(3);
  });

  it('TC-S60-04 seed machines: Tape Line 1–4, Looms 1–40, Lamination 1, Printing 1–2, C&S 1–6 = 53 (named families)', () => {
    const ms = Object.values(getDb().machines).filter((m) => m.plant === 'PLM');
    const count = (re: RegExp) => ms.filter((m) => re.test(m.name)).length;
    const fam = { tape: count(/^Tape Line [1-4]$/), loom: count(/^Circular Loom \d+$/), lam: count(/^Lamination Line 1$/), prt: count(/^Printing Machine [12]$/), cs: count(/^Cutting & Stitching [1-6]$/) };
    expect(fam).toEqual({ tape: 4, loom: 40, lam: 1, prt: 2, cs: 6 });
    expect(fam.tape + fam.loom + fam.lam + fam.prt + fam.cs).toBe(53);
  });

  it('TC-S60-05 seed zones', () => {
    const zones = Object.values(getDb().zones).filter((z) => z.plant === 'PLM').map((z) => z.code);
    expect(zones).toEqual(expect.arrayContaining(['RM_STORE', 'WIP', 'FG_GODOWN', 'SCRAP_YARD', 'STORES']));
  });

  it('TC-S60-11 docNumber.next(PLM, LOT) → PLM/LOT/26-27/0001', () => {
    expect(docNumber.next('PLM', 'LOT', new Date())).toBe('PLM/LOT/26-27/0001');
  });

  it('TC-S60-12 a PLX scrap receipt is not visible in PLM', () => {
    asRole('GS', 'PLX');
    const d = createParty({ type: 'supplier', kind: 'SCRAP_DEALER', name: 'Gupta Traders', town: 'Rudrapur', gstRegistered: false });
    truckIn({ vehicle: 'UK06AB1234', dealerId: d.id, driverName: 'Ramesh Kumar' });
    asRole('PH', 'PLM');
    expect(plantOverview().inwardToday).toBe(0);
    expect(Object.values(getDb().scrapReceipts).filter((r) => r.plant === 'PLM')).toHaveLength(0);
  });

  it('TC-S60-13 laminators fixture: 30 days of PLM shift logs for every stage', () => {
    loadFixture('laminators', { plant: 'PLM' });
    const logs = Object.values(getDb().shiftLogs).filter((l) => l.plant === 'PLM');
    for (const s of stageConfig('PLM')) {
      const days = new Set(logs.filter((l) => l.stage === s.id).map((l) => l.date));
      expect(days.size, s.id).toBeGreaterThanOrEqual(30);
    }
  });

  it('plantOverview summarises machines per stage and today\'s output', () => {
    loadFixture('laminators', { plant: 'PLM' });
    const o = plantOverview();
    expect(o.stages).toHaveLength(7);
    expect(o.machineCount).toBe(55);
    expect(o.stages.find((s) => s.id === 'CIRCULAR_LOOMS')!.machines).toBe(40);
  });
});

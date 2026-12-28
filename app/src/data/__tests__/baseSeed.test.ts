import { api } from '@/api';
import { getDb } from '@/store/db';
import { asRole } from '@/test/helpers';
import { PLX_STAGES } from '../base';

describe('base seed (S-01 AC6)', () => {
  it('TC-S01-33 Plant A zones are exactly the five', async () => {
    const zones = await api.masters.zones();
    expect(zones.map((z) => z.name)).toEqual(['Bale Yard', 'WIP Area', 'FG Godown', 'Scrap Yard', 'Stores']);
  });

  it('TC-S01-34 Plant A items include bales, flakes, rPSF grades and scrap; every item is complete', async () => {
    const items = await api.masters.items();
    const ids = items.map((i) => i.id);
    expect(ids).toEqual(expect.arrayContaining(['PET_BALES', 'PET_FLAKES', 'RPSF', 'RPET_CHIPS', 'SCRAP_LABELS_CAPS', 'SCRAP_REJECTS']));
    const baleGrades = (await api.masters.grades('PET_BALES')).map((g) => g.id);
    expect(baleGrades).toEqual(expect.arrayContaining(['CLEAR', 'GREEN', 'BROWN', 'MIXED']));
    const flakeGrades = (await api.masters.grades('PET_FLAKES')).map((g) => g.name);
    expect(flakeGrades).toEqual(['Natural flakes', 'Green flakes', 'Brown flakes']);
    expect((await api.masters.grades('RPSF')).length).toBeGreaterThanOrEqual(6);
    for (const i of items) {
      expect(i.category).toMatch(/^(RM|WIP|FG|SCRAP|CONSUMABLE)$/);
      expect(i.uom).toBeTruthy();
      expect(i.hsn).toMatch(/^\d{4}$/);
      expect(typeof i.gstRate).toBe('number');
    }
  });

  it('TC-S01-35 Plant A machines: valid stage, target 0–100, unique code', () => {
    const machines = Object.values(getDb().machines).filter((m) => m.plant === 'PLX');
    const stageIds = PLX_STAGES.map((s) => s.id);
    expect(machines.length).toBeGreaterThan(10);
    expect(new Set(machines.map((m) => m.code)).size).toBe(machines.length);
    for (const m of machines) {
      expect(stageIds).toContain(m.stage);
      expect(m.targetYield).toBeGreaterThan(0);
      expect(m.targetYield).toBeLessThanOrEqual(100);
    }
  });

  it('plants are isolated: PLM sees its own catalogue only', async () => {
    asRole('PH', 'PLM');
    const zones = await api.masters.zones();
    expect(zones.map((z) => z.code)).toEqual(['RM_STORE', 'WIP', 'FG_GODOWN', 'SCRAP_YARD', 'STORES']);
    const items = await api.masters.items();
    expect(items.every((i) => i.plant === 'PLM')).toBe(true);
    expect(items.map((i) => i.code)).toContain('PPRF02LA');
  });

  it('stage outputs exist as items and stages are in process order', async () => {
    for (const plant of ['PLX', 'PLM'] as const) {
      asRole('PH', plant);
      const stages = await api.masters.stages();
      expect(stages.map((s) => s.order)).toEqual([...stages.map((s) => s.order)].sort((a, b) => a - b));
      expect(stages.filter((s) => s.isFirst)).toHaveLength(1);
      for (const s of stages) for (const io of [...s.inputs, ...s.outputs]) expect(getDb().items[io.itemId]?.plant).toBe(plant);
    }
  });
});

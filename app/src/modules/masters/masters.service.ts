/** Read access to the shared catalogue (items, grades, zones, stages, settings, plants). */
import { NotFoundError } from '@/lib/errors';
import { getDb, transact } from '@/store/db';
import { activePlant } from '@/store/session';
import type { Grade, Item, ItemCategory, Plant, PlantCode, PlantSettings, StageConfig, Zone, ZoneCode } from '@/types';

export const zoneId = (code: ZoneCode, plant: PlantCode = activePlant()): string => `${plant}-${code}`;

export function listItems(f: { category?: ItemCategory | ItemCategory[]; sellable?: boolean } = {}): Item[] {
  const plant = activePlant();
  const cats = f.category ? ([] as ItemCategory[]).concat(f.category) : undefined;
  return Object.values(getDb().items)
    .filter((i) => i.plant === plant && (!cats || cats.includes(i.category)) && (f.sellable === undefined || !!i.sellable === f.sellable))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function getItem(id: string): Item {
  const i = getDb().items[id];
  if (!i) throw new NotFoundError(`Item ${id} not found`);
  return i;
}

export const listGrades = (itemId?: string): Grade[] =>
  Object.values(getDb().grades)
    .filter((g) => !itemId || g.itemId === itemId)
    .sort((a, b) => a.sort - b.sort);

export const getGrade = (id: string | undefined): Grade | undefined => (id ? getDb().grades[id] : undefined);

export const listZones = (): Zone[] =>
  Object.values(getDb().zones).filter((z) => z.plant === activePlant()).sort((a, b) => a.sort - b.sort);

export const getZone = (id: string): Zone | undefined => getDb().zones[id];

/** Stages of a plant in process order. */
export const listStages = (plant: PlantCode = activePlant()): StageConfig[] =>
  Object.values(getDb().stages).filter((s) => s.plant === plant).sort((a, b) => a.order - b.order);

export function getStage(stageId: string, plant: PlantCode = activePlant()): StageConfig {
  const s = getDb().stages[`${plant}-${stageId}`];
  if (!s) throw new NotFoundError(`Stage ${stageId} not found in ${plant}`);
  return s;
}

export const getPlant = (code: PlantCode = activePlant()): Plant => getDb().plants[code]!;

export const getSettings = (plant: PlantCode = activePlant()): PlantSettings => getDb().settings[plant]!;

export function updateSettings(patch: Partial<PlantSettings>, plant: PlantCode = activePlant()): PlantSettings {
  return transact((db) => {
    db.settings[plant] = { ...db.settings[plant]!, ...patch, plant };
    return db.settings[plant]!;
  });
}

/** Display label "Item — Grade". */
export function itemLabel(itemId: string, gradeId?: string): string {
  const db = getDb();
  const item = db.items[itemId]?.name ?? itemId;
  const grade = gradeId ? db.grades[gradeId]?.name : undefined;
  return grade ? `${item} — ${grade}` : item;
}

/** Shared validation / normalisation of sales lines (quotes and sales orders). */
import { ValidationError } from '@/lib/errors';
import { getDb, newId } from '@/store/db';
import { activePlant } from '@/store/session';
import { round2 } from '@/lib/gst';
import { itemLabel } from '@/modules/masters/masters.service';
import { priceFor } from './customers.service';
import type { BagSpec, SalesLine } from '@/types';

export interface SalesLineInput {
  id?: string;
  itemId: string;
  gradeId?: string;
  qty: number;
  uom?: string;
  rate: number;
  listRate?: number | null;
  discountPct?: number;
  bagSpec?: Partial<BagSpec>;
}

/** Bag spec required for made-to-order items (TC-S71-07). Returns the field name of the first problem. */
export function bagSpecProblem(s: Partial<BagSpec> | undefined): string | null {
  if (!s) return 'bagSpec';
  if (!(Number(s.widthMm) > 0)) return 'widthMm';
  if (!(Number(s.lengthMm) > 0)) return 'lengthMm';
  if (!(Number(s.gsm) > 0)) return 'gsm';
  if (!s.colour?.trim()) return 'colour';
  if (typeof s.laminated !== 'boolean') return 'laminated';
  if (!(Number.isInteger(Number(s.printColours)) && Number(s.printColours) >= 0)) return 'printColours';
  if (!s.artworkRef?.trim()) return 'artworkRef';
  return null;
}

export function normaliseLines(lines: SalesLineInput[], date: string, idPrefix: string): SalesLine[] {
  if (!lines?.length) throw new ValidationError('Add at least one line', { field: 'lines' });
  const db = getDb();
  const plant = activePlant();
  return lines.map((l, i) => {
    const n = i + 1;
    const item = db.items[l.itemId];
    if (!item || item.plant !== plant || !item.sellable) throw new ValidationError(`Line ${n}: pick a saleable item`, { field: `lines.${i}.itemId` });
    if (l.gradeId && db.grades[l.gradeId]?.itemId !== item.id) throw new ValidationError(`Line ${n}: grade does not match the item`, { field: `lines.${i}.gradeId` });
    if (!(l.qty > 0)) throw new ValidationError(`Line ${n}: quantity must be more than 0`, { field: `lines.${i}.qty` });
    if (!(l.rate > 0)) throw new ValidationError(`Line ${n}: enter a rate`, { field: `lines.${i}.rate` });
    const discountPct = l.discountPct ? round2(l.discountPct) : 0;
    if (discountPct < 0 || discountPct >= 100) throw new ValidationError(`Line ${n}: discount must be 0–99%`, { field: `lines.${i}.discountPct` });
    let bagSpec: BagSpec | undefined;
    if (item.mto) {
      const p = bagSpecProblem(l.bagSpec);
      if (p) throw new ValidationError(`Line ${n}: complete the bag spec (${p}) for ${item.name}`, { field: `lines.${i}.bagSpec.${p}` });
      const s = l.bagSpec!;
      bagSpec = { widthMm: Number(s.widthMm), lengthMm: Number(s.lengthMm), gsm: Number(s.gsm), colour: s.colour!.trim(), laminated: !!s.laminated, printColours: Number(s.printColours), artworkRef: s.artworkRef!.trim() };
    }
    const list = l.listRate === undefined ? priceFor(item.id, l.gradeId, date) : l.listRate;
    const line: SalesLine = {
      id: l.id ?? newId(idPrefix), itemId: item.id, gradeId: l.gradeId || undefined, qty: l.qty, uom: l.uom || item.uom,
      rate: round2(l.rate), listRate: list ?? undefined, discountPct, bagSpec,
    };
    for (const k of Object.keys(line) as (keyof SalesLine)[]) if (line[k] === undefined) delete line[k];
    return line;
  });
}

export const lineLabel = (l: Pick<SalesLine, 'itemId' | 'gradeId'>): string => itemLabel(l.itemId, l.gradeId);

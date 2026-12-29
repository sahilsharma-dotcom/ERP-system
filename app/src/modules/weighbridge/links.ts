/**
 * Weigh slip links (Maharishi parity, ticket 12): what a slip can point at, read from the owning modules' collections.
 * Store reads only; the link writes live in service.ts and the Scrap receipt's slip in scrapFlow.ts.
 */
import { istDate } from '@/lib/time';
import type { Db, DbDraft } from '@/store/db';
import type { PlantCode } from '@/types';
import type { WeighDocRef, WeighDocType, WeighSlip } from './types';

export const DOC_TYPES: { value: WeighDocType; label: string }[] = [
  { value: 'SCRAP_RECEIPT', label: 'Scrap receipt' },
  { value: 'DISPATCH', label: 'Dispatch' },
  { value: 'GRN', label: 'GRN' },
  { value: 'SCRAP_SALE', label: 'Scrap sale' },
];
export const docTypeLabel = (t: WeighDocType): string => DOC_TYPES.find((x) => x.value === t)?.label ?? t;

/** A document or gate pass a slip can be linked to. */
export interface LinkTarget {
  type: WeighDocType | 'GATE_PASS';
  id: string;
  /** Document number: receipt no, DN no, GRN no, scrap invoice no, gate pass no. */
  no: string;
  label: string;
  vehicleNo?: string;
  partyId?: string;
  gatePassId?: string;
  /** Detail page of the document. */
  path?: string;
  /** IST date, YYYY-MM-DD. */
  date: string;
}

type AnyDb = Db | DbDraft;

/** The linked document, if it exists at `plant`. */
export function docInfo(db: AnyDb, ref: WeighDocRef, plant: PlantCode): LinkTarget | undefined {
  const label = docTypeLabel(ref.type);
  switch (ref.type) {
    case 'SCRAP_RECEIPT': {
      const r = db.scrapReceipts[ref.id];
      if (!r || r.plant !== plant) return undefined;
      return { type: ref.type, id: r.id, no: r.receiptNo, label, vehicleNo: r.vehicleNo, partyId: r.dealerId, gatePassId: r.gatePassId, path: `/procurement/receipts/${r.id}`, date: istDate(r.inAt) };
    }
    case 'DISPATCH': {
      const d = db.dispatches[ref.id];
      if (!d || d.plant !== plant) return undefined;
      return { type: ref.type, id: d.id, no: d.dnNo, label, vehicleNo: d.vehicleNo, partyId: d.customerId, gatePassId: d.gatePassId, path: `/sales/dispatches/${d.id}`, date: d.date };
    }
    case 'GRN': {
      const g = db.grns[ref.id];
      if (!g || g.plant !== plant) return undefined;
      const gp = g.gatePassId ? db.gatePasses[g.gatePassId] : undefined;
      return { type: ref.type, id: g.id, no: g.grnNo, label, vehicleNo: gp?.vehicleNo, partyId: g.supplierId, gatePassId: g.gatePassId, path: `/procurement/grn/${g.id}`, date: g.date };
    }
    case 'SCRAP_SALE': {
      const s = db.scrapSales[ref.id];
      if (!s || s.plant !== plant) return undefined;
      return { type: ref.type, id: s.id, no: db.invoices[s.invoiceId]?.invoiceNo ?? s.id, label, vehicleNo: s.vehicleNo, partyId: s.buyerId, gatePassId: s.gatePassId, path: `/sales/scrap-sales/${s.id}`, date: istDate(s.createdAt) };
    }
    default:
      return undefined;
  }
}

/** Every document of the plant that a slip could be linked to, newest first. */
export function allDocs(db: AnyDb, plant: PlantCode): LinkTarget[] {
  const refs: WeighDocRef[] = [
    ...Object.values(db.scrapReceipts).filter((r) => r.plant === plant).map((r) => ({ type: 'SCRAP_RECEIPT' as const, id: r.id })),
    ...Object.values(db.dispatches).filter((d) => d.plant === plant).map((d) => ({ type: 'DISPATCH' as const, id: d.id })),
    ...Object.values(db.grns).filter((g) => g.plant === plant).map((g) => ({ type: 'GRN' as const, id: g.id })),
    ...Object.values(db.scrapSales).filter((s) => s.plant === plant).map((s) => ({ type: 'SCRAP_SALE' as const, id: s.id })),
  ];
  return refs.map((r) => docInfo(db, r, plant)!).filter(Boolean).sort((a, b) => b.date.localeCompare(a.date) || b.no.localeCompare(a.no));
}

export function gatePassTargets(db: AnyDb, plant: PlantCode): LinkTarget[] {
  return Object.values(db.gatePasses)
    .filter((g) => g.plant === plant)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((g) => ({ type: 'GATE_PASS' as const, id: g.id, no: g.passNo, label: 'Gate pass', vehicleNo: g.vehicleNo, partyId: g.partyId, date: istDate(g.createdAt) }));
}

/** The slip linked to a document (one slip per document). */
export function slipOfDoc(db: AnyDb, ref: WeighDocRef): WeighSlip | undefined {
  return Object.values(db.weighSlips ?? {}).find((s) => s.doc?.type === ref.type && s.doc.id === ref.id) as WeighSlip | undefined;
}

/** Display fields for a slip's links. */
export function linkFields(s: WeighSlip, db: AnyDb): { gatePassNo?: string; docNo?: string; docLabel?: string; docPath?: string } {
  const out: { gatePassNo?: string; docNo?: string; docLabel?: string; docPath?: string } = {};
  if (s.gatePassId) {
    const gp = db.gatePasses[s.gatePassId];
    if (gp) out.gatePassNo = gp.passNo;
  }
  if (s.doc) {
    const d = docInfo(db, s.doc, s.plant);
    out.docLabel = docTypeLabel(s.doc.type);
    if (d) {
      out.docNo = d.no;
      if (d.path) out.docPath = d.path;
    }
  }
  return out;
}

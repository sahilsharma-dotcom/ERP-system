/**
 * S-B3 global search over documents, parties and screens. Read-only, scoped to the active plant, and every hit
 * links to a route the current role may open (detail page when registered, else the list page; otherwise dropped).
 */
import { getDb } from '@/store/db';
import { getSession } from '@/store/session';
import { canAccess, matchRoute } from '@/app/routes.registry';
import { NAV_GROUPS, visibleNav } from '@/app/nav.registry';
import type { Party, PlantCode, Session } from '@/types';
import { matchScore, tokenize, type SearchField } from './logic';

export type SearchGroupId =
  | 'receipts' | 'gatePasses' | 'lots' | 'salesOrders' | 'invoices' | 'parties' | 'purchaseOrders' | 'grns' | 'bills' | 'quotes' | 'screens'
  | 'weighSlips'
  | 'vouchers';

export const SEARCH_GROUPS: { id: SearchGroupId; label: string }[] = [
  { id: 'receipts', label: 'Receipts' },
  { id: 'gatePasses', label: 'Gate Passes' },
  { id: 'lots', label: 'Lots' },
  { id: 'salesOrders', label: 'SOs' },
  { id: 'invoices', label: 'Invoices' },
  { id: 'parties', label: 'Parties' },
  { id: 'purchaseOrders', label: 'POs' },
  { id: 'grns', label: 'GRNs' },
  { id: 'bills', label: 'Bills' },
  { id: 'quotes', label: 'Quotes' },
  { id: 'weighSlips', label: 'Weigh slips' },
  { id: 'vouchers', label: 'Vouchers' },
  { id: 'screens', label: 'Screens' },
];

export interface SearchHit {
  id: string;
  group: SearchGroupId;
  title: string;
  subtitle?: string;
  /** Status / type code for a chip. */
  badge?: string;
  path: string;
  score: number;
  at?: string;
}

export interface SearchGroup { id: SearchGroupId; label: string; hits: SearchHit[] }
export interface SearchResult { query: string; groups: SearchGroup[]; total: number }

export const PER_GROUP = 6;

/** First candidate path (":id" filled) that is registered and open to the session. */
export function resolvePath(candidates: (string | undefined | false)[], id: string, session: Session | null): string | undefined {
  for (const c of candidates) {
    if (!c) continue;
    const path = c.replace(':id', encodeURIComponent(id));
    const r = matchRoute(path);
    if (r && canAccess(r, session)) return path;
  }
  return undefined;
}

const VOUCHER_LABELS: Record<string, string> = { JV: 'Journal', DE: 'Direct expense', PV: 'Payment', RV: 'Receipt', DBN: 'Debit note', CRN: 'Credit note' };

interface Candidate { id: string; title: string; subtitle?: string; badge?: string; fields: SearchField[]; paths: (string | undefined | false)[]; at?: string }

const partyPaths = (p: Party): string[] =>
  p.kind === 'SCRAP_DEALER' ? ['/procurement/dealers/:id', '/procurement/dealers']
    : p.type === 'customer' ? ['/sales/customers/:id', '/sales/customers']
      : ['/purchasing/suppliers/:id', '/purchasing/suppliers', '/packaging/suppliers/:id', '/packaging/suppliers', '/masters/parties/:id', '/masters/parties'];

function candidates(plant: PlantCode): Record<Exclude<SearchGroupId, 'screens'>, Candidate[]> {
  const db = getDb();
  const on = <T extends { plant: PlantCode }>(rec: Record<string, T> | undefined) => Object.values(rec ?? {}).filter((x) => x.plant === plant);
  const pName = (id?: string) => (id ? db.parties?.[id]?.name : undefined);
  const pLabel = (id?: string) => {
    const p = id ? db.parties?.[id] : undefined;
    return p ? `${p.name}${p.town ? `, ${p.town}` : ''}` : undefined;
  };
  const join = (...xs: (string | undefined | false)[]) => xs.filter(Boolean).join(' · ');

  return {
    receipts: on(db.scrapReceipts).map((r) => ({
      id: r.id, title: r.receiptNo, subtitle: join(pLabel(r.dealerId), r.vehicleNo), badge: r.status, at: r.inAt,
      fields: [{ text: r.receiptNo, weight: 'doc' }, { text: r.vehicleNo, weight: 'vehicle' }, { text: pName(r.dealerId), weight: 'party' }, { text: r.driverName, weight: 'other' }],
      paths: ['/procurement/receipts/:id', '/procurement/receipts'],
    })),
    gatePasses: on(db.gatePasses).map((g) => ({
      id: g.id, title: g.passNo, subtitle: join(g.type.charAt(0) + g.type.slice(1).toLowerCase(), g.vehicleNo, pLabel(g.partyId)), badge: g.status, at: g.createdAt,
      fields: [{ text: g.passNo, weight: 'doc' }, { text: g.vehicleNo, weight: 'vehicle' }, { text: pName(g.partyId), weight: 'party' }, { text: g.driverName, weight: 'other' }, { text: g.ewayBillNo, weight: 'other' }],
      paths: [g.type === 'RETURNABLE' && '/gate/returnable/:id', g.refType === 'DISPATCH' && g.refId && `/sales/dispatches/${g.refId}`, g.refType === 'SCRAP_SALE' && g.refId && `/sales/scrap-sales/${g.refId}`, g.refType === 'SCRAP_RECEIPT' && g.refId && `/procurement/receipts/${g.refId}`, '/gate/out/:id', '/gate/register', '/gate'],
    })),
    lots: on(db.lots).map((l) => {
      const item = db.items?.[l.itemId]?.name;
      const grade = l.gradeId ? db.grades?.[l.gradeId]?.name : undefined;
      return {
        id: l.id, title: l.lotNo, subtitle: join(grade ?? item, `${Math.round(l.qty).toLocaleString('en-IN')} ${db.items?.[l.itemId]?.uom ?? 'kg'}`), badge: l.qcStatus, at: l.producedAt,
        fields: [{ text: l.lotNo, weight: 'doc' }, { text: item, weight: 'other' }, { text: grade, weight: 'other' }],
        paths: ['/production/lots/:id', '/quality/lots/:id', '/production/lots'],
      };
    }),
    salesOrders: on(db.salesOrders).map((o) => ({
      id: o.id, title: o.soNo, subtitle: pLabel(o.customerId), badge: o.status, at: o.createdAt,
      fields: [{ text: o.soNo, weight: 'doc' }, { text: pName(o.customerId), weight: 'party' }],
      paths: ['/sales/orders/:id', '/sales/orders'],
    })),
    invoices: on(db.invoices).map((i) => {
      const vehicle = i.dispatchId ? db.dispatches?.[i.dispatchId]?.vehicleNo : i.gatePassId ? db.gatePasses?.[i.gatePassId]?.vehicleNo : undefined;
      return {
        id: i.id, title: i.invoiceNo, subtitle: join(i.kind === 'SCRAP' ? 'Scrap invoice' : 'Tax invoice', pLabel(i.customerId), vehicle), badge: i.status, at: i.createdAt,
        fields: [{ text: i.invoiceNo, weight: 'doc' }, { text: vehicle, weight: 'vehicle' }, { text: pName(i.customerId), weight: 'party' }, { text: i.ewayBillNo, weight: 'other' }],
        paths: ['/sales/invoices/:id', '/sales/invoices', i.soId && `/sales/orders/${i.soId}`, '/reports/sales'],
      };
    }),
    parties: on(db.parties).map((p) => ({
      id: p.id, title: p.name, subtitle: join(p.town, p.kind === 'SCRAP_DEALER' ? 'Scrap dealer' : p.type === 'customer' ? 'Customer' : 'Supplier', p.gstin ?? (p.gstRegistered ? undefined : 'Unregistered')),
      at: p.createdAt,
      fields: [{ text: p.name, weight: 'party' }, { text: p.town, weight: 'other' }, { text: p.mobile, weight: 'other' }, { text: p.gstin, weight: 'doc' }, { text: p.contactPerson, weight: 'other' }],
      paths: partyPaths(p),
    })),
    purchaseOrders: on(db.purchaseOrders).map((o) => ({
      id: o.id, title: o.poNo, subtitle: join(pLabel(o.supplierId), o.postFacto && 'Post-facto'), badge: o.status, at: o.createdAt,
      fields: [{ text: o.poNo, weight: 'doc' }, { text: pName(o.supplierId), weight: 'party' }],
      paths: ['/procurement/po/:id', '/purchasing/po/:id', '/purchasing/orders/:id'],
    })),
    grns: on(db.grns).map((g) => ({
      id: g.id, title: g.grnNo, subtitle: pLabel(g.supplierId), badge: g.qcStatus, at: g.createdAt,
      fields: [{ text: g.grnNo, weight: 'doc' }, { text: pName(g.supplierId), weight: 'party' }],
      paths: ['/procurement/grn/:id'],
    })),
    bills: on(db.bills).map((b) => ({
      id: b.id, title: b.billNo, subtitle: join(pLabel(b.supplierId), b.supplierInvoiceNo && `Inv ${b.supplierInvoiceNo}`), badge: b.paymentStatus, at: b.createdAt,
      fields: [{ text: b.billNo, weight: 'doc' }, { text: b.supplierInvoiceNo, weight: 'doc' }, { text: pName(b.supplierId), weight: 'party' }],
      paths: ['/procurement/bills/:id', '/reports/purchases'],
    })),
    quotes: on(db.quotes).map((q) => ({
      id: q.id, title: q.quoteNo, subtitle: pLabel(q.customerId), badge: q.status, at: q.createdAt,
      fields: [{ text: q.quoteNo, weight: 'doc' }, { text: pName(q.customerId), weight: 'party' }],
      paths: ['/sales/quotes/:id', '/sales/quotes'],
    })),
    // Ticket 15: weigh slips by slip no or vehicle no (and party).
    weighSlips: on(db.weighSlips).map((w) => ({
      id: w.id, title: w.slipNo, subtitle: join(w.vehicleNo, pLabel(w.partyId) ?? w.partyName, w.net !== undefined && `${w.net.toLocaleString('en-IN')} kg net`), badge: w.status, at: w.firstAt,
      fields: [{ text: w.slipNo, weight: 'doc' }, { text: w.vehicleNo, weight: 'vehicle' }, { text: pName(w.partyId) ?? w.partyName, weight: 'party' }],
      paths: ['/weighbridge/slips/:id/print', '/weighbridge'],
    })),
    // Ticket 10: vouchers by number, party (any party line, or the expense's Bill From) and vendor Bill No.
    vouchers: on(db.vouchers).map((v) => {
      const parties = [...new Set([v.expense?.billFrom.partyId, ...v.lines.filter((l) => l.accountId.startsWith('party:')).map((l) => l.accountId.slice(6))])]
        .filter((id): id is string => !!id);
      const amount = v.lines.reduce((s, l) => s + l.debit, 0);
      return {
        id: v.id, title: v.no ?? `Open ${VOUCHER_LABELS[v.type] ?? v.type} voucher`, badge: v.status, at: v.createdAt,
        subtitle: join(VOUCHER_LABELS[v.type] ?? v.type, pName(parties[0]), v.expense && `Bill ${v.expense.billNo}`, `₹${Math.round(amount).toLocaleString('en-IN')}`),
        fields: [{ text: v.no, weight: 'doc' }, { text: v.expense?.billNo, weight: 'doc' }, ...parties.map((id): SearchField => ({ text: pName(id), weight: 'party' })), { text: v.narration, weight: 'other' }],
        paths: ['/accounts/vouchers/:id', '/accounts/vouchers'],
      };
    }),
  };
}

function screenHits(tokens: string[], session: Session | null): SearchHit[] {
  const groupLabel = (g: string) => NAV_GROUPS.find((x) => x.id === g)?.label ?? g;
  return visibleNav(session)
    .map((n) => {
      const score = tokens.length ? matchScore(tokens, [{ text: n.label, weight: 'doc' }, { text: groupLabel(n.group), weight: 'other' }, { text: n.path, weight: 'other' }]) : 1;
      return { id: n.id, group: 'screens' as const, title: n.label, subtitle: groupLabel(n.group), path: n.path, score };
    })
    .filter((h) => h.score > 0)
    .sort((a, b) => b.score - a.score);
}

/** TC-SB3-02/04: grouped results for the active plant and role. An empty query lists screens only. */
export function search(query: string, limit = PER_GROUP): SearchResult {
  const session = getSession();
  const tokens = tokenize(query);
  const groups: SearchGroup[] = [];
  if (session && tokens.length) {
    const all = candidates(session.plant);
    for (const g of SEARCH_GROUPS) {
      if (g.id === 'screens') continue;
      const hits: SearchHit[] = [];
      for (const c of all[g.id]) {
        const score = matchScore(tokens, c.fields);
        if (!score) continue;
        const path = resolvePath(c.paths, c.id, session);
        if (!path) continue;
        hits.push({ id: c.id, group: g.id, title: c.title, subtitle: c.subtitle || undefined, badge: c.badge, path, score, at: c.at });
      }
      hits.sort((a, b) => b.score - a.score || (b.at ?? '').localeCompare(a.at ?? '') || a.title.localeCompare(b.title));
      if (hits.length) groups.push({ id: g.id, label: g.label, hits: hits.slice(0, limit) });
    }
  }
  const screens = screenHits(tokens, session).slice(0, tokens.length ? limit : 12);
  if (screens.length) groups.push({ id: 'screens', label: 'Screens', hits: screens });
  return { query, groups, total: groups.reduce((a, g) => a + g.hits.length, 0) };
}

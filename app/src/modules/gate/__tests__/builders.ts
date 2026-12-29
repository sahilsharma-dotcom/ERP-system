/** Test builders for the gate lane: insert gate passes and linked docs straight into the store. */
import { getDb, newId, transact } from '@/store/db';
import { activePlant } from '@/store/session';
import { addDays, istAt, nowIso, today } from '@/lib/time';
import { seedReceiptSlip } from '@/modules/weighbridge/scrapFlow';
import type { ApprovalItem, Dispatch, GatePass, Invoice, PurchaseOrder, SalesOrder, ScrapReceipt, ScrapReceiptStatus } from '@/types';

let seq = 0;
const no = (t: string) => `${activePlant()}/${t}/26-27/${String(++seq).padStart(4, '0')}`;

export function addPass(p: Partial<GatePass> & Pick<GatePass, 'type' | 'status'>): GatePass {
  return transact((db) => {
    const at = p.inAt ?? p.createdAt ?? nowIso();
    const gp: GatePass = {
      id: newId('gp'), plant: activePlant(), passNo: no(p.type === 'INWARD' ? 'GPI' : p.type === 'OUTWARD' ? 'GPO' : p.type === 'SCRAP' ? 'GPS' : 'GPR'),
      createdAt: at, ...p,
    };
    db.gatePasses[gp.id] = gp;
    return gp;
  });
}

export function addScrapReceipt(status: ScrapReceiptStatus, vehicleNo = 'UK06AB1234', opts: { tare?: number; inAt?: string } = {}): { pass: GatePass; receipt: ScrapReceipt } {
  const srId = newId('sr');
  const inAt = opts.inAt ?? nowIso();
  const pass = addPass({ type: 'INWARD', status: 'INSIDE', vehicleNo, refType: 'SCRAP_RECEIPT', refId: srId, inAt, partyId: 'D-01' });
  const receipt = transact((db) => {
    const r: ScrapReceipt = {
      id: srId, plant: activePlant(), receiptNo: no('SR'), status, statusAt: inAt, dealerId: 'D-01', vehicleNo, driverName: 'Ramesh Kumar',
      driverMobile: '9876543210', materialType: 'PET bales', gatePassId: pass.id, inAt, lines: [], history: [],
    };
    db.scrapReceipts[r.id] = r;
    seedReceiptSlip(db, r, { gross: 18450, grossAt: inAt, tare: opts.tare, tareAt: inAt });
    return r;
  });
  return { pass, receipt };
}

export function addPo(deliveryDate: string, status: PurchaseOrder['status'] = 'OPEN'): PurchaseOrder {
  return transact((db) => {
    const po: PurchaseOrder = {
      id: newId('po'), plant: activePlant(), poNo: no('PO'), postFacto: false, supplierId: 'D-02', date: addDays(today(), -5), deliveryDate,
      status, lines: [{ itemId: 'PET_BALES', qty: 1000, uom: 'kg', rate: 30, gstRate: 5, receivedQty: 0 }], createdAt: nowIso(),
    };
    db.purchaseOrders[po.id] = po;
    return po;
  });
}

export function addSo(dueDate: string, status: SalesOrder['status'] = 'CONFIRMED'): SalesOrder {
  return transact((db) => {
    const so: SalesOrder = {
      id: newId('so'), plant: activePlant(), soNo: no('SO'), customerId: 'C-01', date: addDays(today(), -3), dueDate, status,
      lines: [{ id: newId('sol'), itemId: 'RPSF', qty: 5000, uom: 'kg', rate: 80, dispatchedQty: 0, invoicedQty: 0 }], createdAt: nowIso(),
    };
    db.salesOrders[so.id] = so;
    return so;
  });
}

/** An OUTWARD pass for a dispatch, optionally invoiced (with or without an e-way bill). */
export function addOutward(opts: { invoice?: boolean; eway?: boolean; vehicleNo?: string } = {}): { pass: GatePass; dispatch: Dispatch; invoice?: Invoice } {
  const dId = newId('dn');
  const pass = addPass({ type: 'OUTWARD', status: 'INSIDE', vehicleNo: opts.vehicleNo ?? 'UP25T1234', refType: 'DISPATCH', refId: dId, partyId: 'C-01', inAt: nowIso() });
  return transact((db) => {
    const d: Dispatch = {
      id: dId, plant: activePlant(), dnNo: no('DN'), soId: 'so-x', customerId: 'C-01', date: today(), picks: [], vehicleNo: pass.vehicleNo!, driverName: 'Suresh',
      gatePassId: pass.id, createdAt: nowIso(),
    };
    db.dispatches[d.id] = d;
    let invoice: Invoice | undefined;
    if (opts.invoice) {
      invoice = {
        id: newId('inv'), plant: activePlant(), invoiceNo: no('INV'), kind: 'TAX', customerId: 'C-01', date: today(), placeOfSupply: '05', lines: [],
        taxable: 0, cgst: 0, sgst: 0, igst: 0, roundOff: 0, total: 0, amountInWords: '', dispatchId: d.id, gatePassId: pass.id, status: 'ACTIVE', createdAt: nowIso(),
        ...(opts.eway ? { ewayBillNo: '351234567890' } : {}),
      };
      db.invoices[invoice.id] = invoice;
      d.invoiceId = invoice.id;
      const gp = db.gatePasses[pass.id];
      gp.invoiceId = invoice.id;
      if (opts.eway) gp.ewayBillNo = '351234567890';
    }
    return { pass: getDb().gatePasses[pass.id] ?? pass, dispatch: d, invoice };
  });
}

/** A SCRAP / RETURNABLE pass carrying an approval item in the given state. */
export function addApprovedPass(type: 'SCRAP' | 'RETURNABLE', approval: ApprovalItem['status'], extra: Partial<GatePass> = {}): GatePass {
  const apId = newId('ap');
  const status: GatePass['status'] = approval === 'PENDING' ? 'PENDING_APPROVAL' : approval === 'APPROVED' ? 'APPROVED' : 'REJECTED';
  const pass = addPass({ type, status, approvalId: apId, vehicleNo: 'UK07CC5678', ...extra });
  transact((db) => {
    db.approvals[apId] = {
      id: apId, plant: activePlant(), type: 'GATE_PASS', title: 'Gate pass', refType: 'GATE_PASS', refId: pass.id, raisedBy: 'SK', raisedAt: nowIso(),
      keyValue: pass.passNo, status: approval,
    };
  });
  return getDb().gatePasses[pass.id];
}

export const yesterdayAt = (h: number) => istAt(addDays(today(), -1), h).toISOString();

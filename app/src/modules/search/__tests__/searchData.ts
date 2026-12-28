import { transact } from '@/store';
import type { GatePass, Grn, Invoice, Lot, Party, PurchaseOrder, SalesOrder, ScrapReceipt } from '@/types';

const AT = '2026-12-23T04:30:00.000Z';

/** Small cross-module data set for search tests (standard values from .scratch/erp-prototype/test-cases/README.md). */
export function seedSearchData() {
  transact((db) => {
    const party = (id: string, name: string, p: Partial<Party> = {}): Party => ({
      id, plant: 'PLX', type: 'supplier', kind: 'SCRAP_DEALER', name, town: 'Rudrapur', gstRegistered: false, stateCode: '05', createdAt: AT, ...p,
    });
    db.parties['D-01'] = party('D-01', 'Gupta Traders', { mobile: '9876501234' });
    db.parties['C-01'] = party('C-01', 'Himalaya Cement Works', { type: 'customer', kind: 'CUSTOMER', town: 'Dehradun' });
    db.parties['PLM-B1'] = party('PLM-B1', 'Laminator Buyer 1234', { plant: 'PLM', type: 'customer', kind: 'CUSTOMER' });

    db.scrapReceipts.sr_t1 = {
      id: 'sr_t1', plant: 'PLX', receiptNo: 'PLX/SR/26-27/0001', status: 'SORTED', statusAt: AT, dealerId: 'D-01', vehicleNo: 'UK06AB1234',
      driverName: 'Ramesh Kumar', driverMobile: '9876543210', materialType: 'PET bottles', gatePassId: 'gp_t1', inAt: AT, lines: [], history: [],
    } as ScrapReceipt;
    db.gatePasses.gp_t1 = {
      id: 'gp_t1', plant: 'PLX', passNo: 'PLX/GPI/26-27/0001', type: 'INWARD', status: 'INSIDE', vehicleNo: 'UK06AB1234', partyId: 'D-01',
      refType: 'SCRAP_RECEIPT', refId: 'sr_t1', createdAt: AT,
    } as GatePass;
    db.lots.lot_t1 = {
      id: 'lot_t1', plant: 'PLX', lotNo: 'PLX/LOT/26-27/1234', itemId: 'PET_FLAKES', qty: 10250, zoneId: 'PLX-WIP', source: 'SHIFT_LOG', sourceId: 'sl_1',
      producedAt: AT, qcStatus: 'PENDING', blocked: false, qcHistory: [],
    } as Lot;
    db.salesOrders.so_t1 = {
      id: 'so_t1', plant: 'PLX', soNo: 'PLX/SO/26-27/0001', customerId: 'C-01', date: '2026-12-23', dueDate: '2026-12-30', status: 'CONFIRMED', lines: [], createdAt: AT,
    } as SalesOrder;
    db.salesOrders.so_t2 = {
      id: 'so_t2', plant: 'PLX', soNo: 'PLX/SO/26-27/1234', customerId: 'C-01', date: '2026-12-22', dueDate: '2026-12-30', status: 'CONFIRMED', lines: [], createdAt: AT,
    } as SalesOrder;
    db.salesOrders.so_m = { ...db.salesOrders.so_t2, id: 'so_m', plant: 'PLM', soNo: 'PLM/SO/26-27/1234' } as SalesOrder;
    db.invoices.inv_t1 = {
      id: 'inv_t1', plant: 'PLX', invoiceNo: 'PLX/INV/26-27/1234', kind: 'TAX', customerId: 'C-01', date: '2026-12-23', placeOfSupply: '05', lines: [],
      taxable: 0, cgst: 0, sgst: 0, igst: 0, roundOff: 0, total: 0, amountInWords: '', soId: 'so_t1', status: 'ACTIVE', createdAt: AT,
    } as Invoice;
    db.invoices.inv_m = { ...db.invoices.inv_t1, id: 'inv_m', plant: 'PLM', invoiceNo: 'PLM/INV/26-27/1234' } as Invoice;
    db.purchaseOrders.po_t1 = {
      id: 'po_t1', plant: 'PLX', poNo: 'PLX/PO/26-27/0001', postFacto: true, supplierId: 'D-01', date: '2026-12-23', status: 'CLOSED', lines: [], createdAt: AT,
    } as PurchaseOrder;
    db.grns.grn_t1 = {
      id: 'grn_t1', plant: 'PLX', grnNo: 'PLX/GRN/26-27/0001', poId: 'po_t1', supplierId: 'D-01', zoneId: 'PLX-BALE_YARD', date: '2026-12-23', lines: [], createdAt: AT,
    } as Grn;
  });
}

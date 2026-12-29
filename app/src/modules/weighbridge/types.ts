import type { PlantCode, RoleCode } from '@/types';

/** What the truck was weighed for (Maharishi's weighbridge purposes). */
export type WeighPurpose = 'SCRAP_INWARD' | 'RM_INWARD' | 'SALES_DISPATCH' | 'SCRAP_SALE' | 'OTHER';
/** Documents a weigh slip can be linked to (one document per slip, one slip per document). */
export type WeighDocType = 'SCRAP_RECEIPT' | 'DISPATCH' | 'GRN' | 'SCRAP_SALE';
export interface WeighDocRef {
  type: WeighDocType;
  id: string;
}
/** OPEN = only the first weight is captured; COMPLETE = both weights. */
export type WeighSlipStatus = 'OPEN' | 'COMPLETE';

/**
 * Weigh slip: the weighbridge record of one truck. Captured as a first and a second weight;
 * gross is the higher of the two and tare the lower, so inward and outward trucks both work.
 */
export interface WeighSlip {
  id: string;
  plant: PlantCode;
  slipNo: string; // PLX/WBS/26-27/0001
  vehicleNo: string;
  purpose: WeighPurpose;
  /** Master party (dealer / supplier / customer), if any. */
  partyId?: string;
  /** Free-text party for a third-party weighing with no master record. */
  partyName?: string;
  firstWeight: number;
  firstAt: string;
  firstBy: RoleCode;
  secondWeight?: number;
  secondAt?: string;
  secondBy?: RoleCode;
  /** Derived when the second weight is captured. */
  gross?: number;
  tare?: number;
  net?: number;
  grossAt?: string;
  tareAt?: string;
  /** ₹ fee for an Empty/Other (third-party) weighment. */
  fee?: number;
  remarks?: string;
  status: WeighSlipStatus;
  /** IST date of the first weight, YYYY-MM-DD. */
  date: string;
  /** Linked Gate pass (ticket 12). */
  gatePassId?: string;
  /** Linked document by type and id (ticket 12). */
  doc?: WeighDocRef;
  /**
   * Set when a document's own weighing step created the slip (the Scrap receipt flow).
   * Its weights and links then follow that document and cannot be changed from the register.
   */
  origin?: 'SCRAP_RECEIPT';
  /** Set by the unusual tare rule (ticket 20) when the tare is off the vehicle's average by more than the limit. */
  tareAlert?: TareAlert;
}

/** Unusual tare: the vehicle's average tare over past visits and how far this slip's tare is from it (signed %). */
export interface TareAlert {
  avgTare: number;
  diffPct: number;
  visits: number;
  limitPct: number;
}

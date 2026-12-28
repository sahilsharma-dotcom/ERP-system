/**
 * S-B2: the 15-minute demo script (scope doc §12) as guide steps. Each step says who does it, where, what to say and
 * what to click, and how it ticks itself off: by visiting a screen, or when a domain event fires (a GRN created …).
 */
import type { DomainEvents } from '@/lib/events';
import type { Db } from '@/store/db';
import type { PlantCode, RoleCode } from '@/types';

export type StepTick =
  | { kind: 'visit'; path: RegExp }
  | { kind: 'event'; event: keyof DomainEvents & string; when?: (payload: Record<string, unknown>, db: Db) => boolean };

export interface DemoStep {
  id: string;
  n: number;
  title: string;
  role: RoleCode;
  plant: PlantCode;
  route: string;
  /** Show on a phone-sized window. */
  mobile?: boolean;
  /** The talking point. */
  say: string;
  /** What to click, in order. */
  todo: string[];
  /** CSS selectors to spotlight; the first one on screen wins. */
  spotlight: string[];
  tick: StepTick;
}

const plantOfLog = (p: Record<string, unknown>, db: Db) => db.shiftLogs[String(p.shiftLogId)]?.plant;

export const DEMO_STEPS: DemoStep[] = [
  {
    id: 'dashboard', n: 1, title: 'The Plant Head’s morning view', role: 'PH', plant: 'PLX', route: '/dashboard',
    say: 'Live yield against the 85 % target. Wash Line 2 has been under target all week, and the bale stock covers less than two days.',
    todo: ['Point at the yield tile (amber / red)', 'Scroll to the line table and the 30-day trend: Wash Line 2 is the weak line'],
    spotlight: ['[data-testid="widget-kpis"]'],
    tick: { kind: 'visit', path: /^\/dashboard$/ },
  },
  {
    id: 'truck-in', n: 2, title: 'A scrap truck arrives at the gate', role: 'GS', plant: 'PLX', route: '/gate/truck-in', mobile: true,
    say: 'The guard logs the truck from his phone in under a minute: vehicle, dealer, driver. No paper register.',
    todo: ['Vehicle no. UK06AB1234', 'Dealer: Gupta Traders, Rudrapur', 'Driver Ramesh Kumar, 9876543210', 'Tap “Save & mark IN”'],
    spotlight: ['main form', '[data-testid^="page-"]'],
    tick: { kind: 'event', event: 'gate.truckIn', when: (p) => !!p.scrapReceiptId },
  },
  {
    id: 'weighbridge', n: 3, title: 'Weighbridge: gross, unload, tare', role: 'WB', plant: 'PLX', route: '/gate/weighbridge',
    say: 'Gross and tare weights come straight off the weighbridge. The net is calculated, no arithmetic by hand.',
    todo: ['Gross 18,450 kg → Record gross', 'Mark Unloaded', 'Tare 6,200 kg → Record tare: net 12,250 kg'],
    spotlight: ['[data-testid="queue-row"]', 'main section'],
    tick: { kind: 'event', event: 'scrap.statusChanged', when: (p) => p.status === 'WEIGHED_TARE' },
  },
  {
    id: 'sorting', n: 4, title: 'Sorting, deductions and the rate', role: 'PO', plant: 'PLX', route: '/procurement/receipts',
    say: 'This is how scrap is really bought: sort first, deduct moisture, then set the rate, with the dealer’s last five rates right there.',
    todo: ['Open UK06AB1234', 'Sort Clear 8,100 · Green 2,400 · Mixed 1,500 · Rejects 250', 'Moisture 3 %', 'Rates Clear 33 · Green 24 · Mixed 15 → Submit for approval'],
    spotlight: ['main table tbody tr', 'main section'],
    tick: { kind: 'event', event: 'scrap.statusChanged', when: (p) => p.status === 'RATE_PENDING_APPROVAL' },
  },
  {
    id: 'approve', n: 5, title: 'Plant Head approves the rate', role: 'PH', plant: 'PLX', route: '/approvals',
    say: 'One tap. The purchase order and the GRN are created automatically and the stock lands in the Bale Yard.',
    todo: ['Open the scrap-rate approval for UK06AB1234', 'Approve', 'Show the PO (post-facto) and GRN links'],
    spotlight: ['[data-testid="approval-row"]', '[data-testid="page-approvals"]'],
    tick: { kind: 'event', event: 'grn.created', when: (p) => !!p.scrapReceiptId },
  },
  {
    id: 'shift-log', n: 6, title: 'Shift Supervisor logs Wash Line 2', role: 'SS', plant: 'PLX', route: '/production/log-shift', mobile: true,
    say: 'Input, output and waste per machine per shift, from the shop floor. Yield is calculated live, and the dashboard updates.',
    todo: ['Machine: Wash Line 2 · Hot Wash', 'Input 12,400 kg Clear PET bales → output 10,250 kg natural flakes', 'Add the waste lines', 'Submit: yield 82.7 % (amber)'],
    spotlight: ['[data-testid="sticky-submit"]', 'main form'],
    tick: { kind: 'event', event: 'shiftLog.posted', when: (p, db) => plantOfLog(p, db) === 'PLX' },
  },
  {
    id: 'qc', n: 7, title: 'QC passes the flake lot', role: 'QC', plant: 'PLX', route: '/quality/queue',
    say: 'Nothing moves to finished goods without QC. Passing the lot releases it.',
    todo: ['Find the new Wash Line 2 lot at the top of the queue', 'Pass'],
    spotlight: ['[data-testid="qc-lot"]'],
    tick: { kind: 'event', event: 'lot.qcDecided', when: (p) => String(p.decision).toUpperCase().startsWith('PASS') },
  },
  {
    id: 'laminators', n: 8, title: 'Laminators: made-to-order cement bags', role: 'PH', plant: 'PLM', route: '/packaging/orders',
    say: 'Same system, second plant. A sales order for printed cement bags became a production order; here is its stage progress.',
    todo: ['Open the printed cement bag production order', 'Show the progress bar and the fabric material check'],
    spotlight: ['[data-testid="page-production-orders"] tbody tr', '[data-testid="page-production-orders"]'],
    tick: { kind: 'visit', path: /^\/packaging\/orders\/[^/]+$/ },
  },
  {
    id: 'dispatch', n: 9, title: 'Dispatch, gate pass and GST invoice', role: 'SD', plant: 'PLX', route: '/sales/dispatch',
    say: 'Pick QC-passed stock FIFO, the outward gate pass is created, and the GST invoice is ready with the client’s logo.',
    todo: ['Dispatch an order: FIFO pick, vehicle, weighment', 'Create the invoice: GST split and amount in words'],
    spotlight: ['main table tbody tr', 'main section'],
    tick: { kind: 'event', event: 'invoice.created' },
  },
  {
    id: 'scrap-sale', n: 10, title: 'Selling labels and caps scrap', role: 'SK', plant: 'PLX', route: '/sales/scrap-sales',
    say: 'Even scrap going out is controlled: the sale needs the Plant Head’s approval before the gate lets the truck out.',
    todo: ['Sell labels/caps from the Scrap Yard', 'Plant Head approves the scrap gate pass', 'Gate marks it OUT'],
    spotlight: ['[data-testid="sell-scrap-form"]', '[data-testid="scrap-yard"]'],
    tick: { kind: 'event', event: 'gatePass.approved', when: (p, db) => db.gatePasses[String(p.gatePassId)]?.type === 'SCRAP' },
  },
  {
    id: 'close', n: 11, title: 'Close on the dashboard', role: 'PH', plant: 'PLX', route: '/dashboard',
    say: 'Everything we just did is already in the numbers: input, output, yield, trucks, stock and pending approvals.',
    todo: ['Show the KPI tiles and the yield chain', 'Show the side panels: approvals, trucks, QC, dispatch'],
    spotlight: ['[data-testid="widget-kpis"]'],
    tick: { kind: 'visit', path: /^\/dashboard$/ },
  },
];

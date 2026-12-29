import { Badge, type Tone } from './ui/misc';

/** Display labels for lifecycle codes (fallback: Title Case of the code). */
const LABELS: Record<string, string> = {
  AT_GATE: 'At Gate', WEIGHED_GROSS: 'Weighed (Gross)', UNLOADED: 'Unloaded', WEIGHED_TARE: 'Weighed (Tare)', SORTED: 'Sorted',
  DEDUCTED: 'Deducted', RATE_PENDING_APPROVAL: 'Rate Pending', APPROVED: 'Approved', REJECTED: 'Rejected', BILLED: 'Billed', PAID: 'Paid',
  PENDING: 'Pending', PASSED: 'Passed', FAILED: 'Failed', HOLD: 'Hold', PART_PAID: 'Part-paid', PENDING_APPROVAL: 'Pending Approval',
  IN_PRODUCTION: 'In Production', PARTLY_DISPATCHED: 'Partly dispatched', PARTLY_RECEIVED: 'Partly received', PARTLY_RETURNED: 'Partly returned',
  IN_PROGRESS: 'In Progress', DUE_TODAY: 'Due today', OVERDUE: 'Overdue', REJECTED_RETURN: 'Rejected — Return', BELOW_MIN: 'Below min',
};

const TONES: Record<string, Tone> = {
  APPROVED: 'ok', PASSED: 'ok', PAID: 'ok', CLOSED: 'ok', COMPLETED: 'ok', CONFIRMED: 'ok', INVOICED: 'ok', READY: 'ok', DISPATCHED: 'ok', RUNNING: 'ok', ACCEPTED: 'ok', GREEN: 'ok', OK: 'ok', BILLED: 'brand', GRN_DONE: 'brand', CONVERTED: 'brand',
  REJECTED: 'bad', FAILED: 'bad', OVERDUE: 'bad', BREAKDOWN: 'bad', CANCELLED: 'bad', EXPIRED: 'bad', RED: 'bad', DUE_TODAY: 'bad', REJECTED_RETURN: 'bad',
  PENDING: 'warn', RATE_PENDING_APPROVAL: 'warn', PENDING_APPROVAL: 'warn', HOLD: 'warn', PART_PAID: 'warn', PARTLY_DISPATCHED: 'warn', PARTLY_RECEIVED: 'warn', PARTLY_RETURNED: 'warn', AMBER: 'warn', IDLE: 'warn', BELOW_MIN: 'warn',
  AT_GATE: 'info', WEIGHED_GROSS: 'info', UNLOADED: 'info', WEIGHED_TARE: 'info', SORTED: 'violet', DEDUCTED: 'violet', IN_PRODUCTION: 'info', IN_PROGRESS: 'info', INSIDE: 'info', OUT: 'info', SENT: 'info', OPEN: 'info', PLANNED: 'info', UPCOMING: 'info',
  DRAFT: 'neutral',
  POSTED: 'ok',
};

export const statusLabel = (s: string): string =>
  LABELS[s] ?? s.toLowerCase().split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

export const statusTone = (s: string): Tone => TONES[s] ?? 'neutral';

export function StatusChip({ status, label, tone, className }: { status: string; label?: string; tone?: Tone; className?: string }) {
  return <Badge tone={tone ?? statusTone(status)} dot className={className}>{label ?? statusLabel(status)}</Badge>;
}

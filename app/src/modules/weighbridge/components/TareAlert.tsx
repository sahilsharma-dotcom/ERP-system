// Owned by the weighbridge module (ticket 20): the unusual tare alert as shown on a weigh slip.
import { AlertTriangle } from 'lucide-react';
import { Badge } from '@/components/ui/misc';
import { formatKg } from '@/lib/format';
import type { TareAlert } from '../types';

export const tareAlertText = (a: TareAlert): string =>
  `Tare is ${Math.abs(a.diffPct).toFixed(1)}% ${a.diffPct > 0 ? 'above' : 'below'} this vehicle's average ${formatKg(a.avgTare)} over ${a.visits} past visits (limit ${a.limitPct}%).`;

/** Small badge for tables. */
export function TareAlertBadge({ alert }: { alert?: TareAlert }) {
  if (!alert) return null;
  return (
    <span data-testid="tare-alert-badge" title={tareAlertText(alert)}><Badge tone="warn">Unusual tare</Badge></span>
  );
}

/** Full-width note for the slip and the slip card. */
export function TareAlertNote({ alert }: { alert?: TareAlert }) {
  if (!alert) return null;
  return (
    <p role="status" data-testid="tare-alert" className="flex items-start gap-1.5 rounded-xl bg-warn-soft px-3 py-2 text-[12.5px] font-medium text-warn">
      <AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> <span><b>Unusual tare.</b> {tareAlertText(alert)}</span>
    </p>
  );
}

import { AlertTriangle, Sparkles } from 'lucide-react';
import type { MistakeWarning } from '../smartDefaults.logic';

/** "Suggested" tag next to a field the voucher filled in by itself (ticket 19). */
export function SuggestedTag({ testId }: { testId: string }) {
  return (
    <span data-testid={testId} title="Filled in from earlier vouchers; change it if it's wrong"
      className="ml-2 inline-flex items-center gap-1 rounded-full bg-info-soft px-2 py-0.5 text-[11px] font-semibold text-info">
      <Sparkles className="size-3" aria-hidden /> Suggested
    </span>
  );
}

/** Class and attributes for an input holding a suggested value. */
export const suggestedProps = (on: boolean) =>
  on ? { 'data-suggested': 'true', className: 'bg-info-soft/60', title: 'Suggested from earlier vouchers' } : { className: '' };

/** Where the suggestions came from. */
export function SmartDefaultsNote({ voucherNo }: { voucherNo?: string }) {
  return (
    <p data-testid="smart-defaults" className="flex items-center gap-1.5 rounded-lg bg-info-soft px-3 py-2 text-[12.5px] text-info">
      <Sparkles className="size-3.5" aria-hidden />
      Suggested from {voucherNo ?? 'the last voucher'}, the party's last posted voucher. Fields marked Suggested can be changed.
    </p>
  );
}

/** The mistake catcher's warning for one field. Shown inline; never blocks saving. */
export function MistakeNote({ warnings, field }: { warnings: MistakeWarning[]; field: MistakeWarning['field'] }) {
  const ws = warnings.filter((w) => w.field === field);
  if (!ws.length) return null;
  return (
    <div data-testid={`warn-${field}`} className="flex flex-col gap-0.5">
      {ws.map((w) => (
        <p key={w.code} className="flex items-start gap-1.5 text-[12.5px] font-medium text-warn">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {w.message}
        </p>
      ))}
    </div>
  );
}

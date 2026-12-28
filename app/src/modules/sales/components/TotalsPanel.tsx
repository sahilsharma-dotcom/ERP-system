import { formatINR, formatNumber } from '@/lib/format';
import { amountInWords } from '@/lib/gst';
import { stateName } from '@/lib/gstin';
import { cn } from '@/lib/utils';
import type { SalesTotals } from '../quotes.logic';

/** Taxable → CGST/SGST or IGST → round off → total, with amount in words. */
export function TotalsPanel({ totals, placeOfSupply, className, words = true }: { totals: SalesTotals; placeOfSupply?: string; className?: string; words?: boolean }) {
  const Row = ({ label, value, strong, muted }: { label: string; value: string; strong?: boolean; muted?: boolean }) => (
    <div className={cn('flex items-center justify-between gap-4 py-1.5', strong && 'pt-3')}>
      <span className={cn('text-[13px]', muted ? 'text-muted' : 'text-ink-2', strong && 'text-[14px] font-semibold text-ink')}>{label}</span>
      <span className={cn('num text-[13.5px] text-ink', strong && 'font-display text-[20px] font-bold')}>{value}</span>
    </div>
  );
  const rates = totals.byRate.map((r) => r.ratePct);
  const pct = (div = 1) => {
    if (rates.length !== 1) return '';
    const v = rates[0] / div;
    return ` @ ${formatNumber(v, Number.isInteger(v) ? 0 : 1)}%`;
  };
  return (
    <div data-testid="totals-panel" className={cn('flex flex-col', className)}>
      {placeOfSupply && (
        <div className="mb-2 flex items-center justify-between rounded-xl bg-canvas px-3 py-2 text-[12.5px]">
          <span className="text-muted">Place of supply</span>
          <span className="font-semibold text-ink">{stateName(placeOfSupply)} ({placeOfSupply}) · <span className={totals.interState ? 'text-violet' : 'text-brand'}>{totals.interState ? 'Inter-state · IGST' : 'Intra-state · CGST + SGST'}</span></span>
        </div>
      )}
      <Row label="Taxable value" value={formatINR(totals.taxable)} />
      {totals.interState ? (
        <Row label={`IGST${pct()}`} value={formatINR(totals.igst)} />
      ) : (
        <>
          <Row label={`CGST${pct(2)}`} value={formatINR(totals.cgst)} />
          <Row label={`SGST${pct(2)}`} value={formatINR(totals.sgst)} />
        </>
      )}
      {totals.roundOff !== 0 && <Row label="Round off" value={formatINR(totals.roundOff)} muted />}
      <div className="mt-1.5 border-t border-dashed border-line-strong" />
      <Row label="Total" value={formatINR(totals.total)} strong />
      {words && <p data-testid="amount-words" className="mt-1 text-right text-[12px] italic text-muted">{amountInWords(totals.total)}</p>}
    </div>
  );
}

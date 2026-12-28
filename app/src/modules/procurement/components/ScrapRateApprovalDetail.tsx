import { useState } from 'react';
import { Pencil, Truck } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/misc';
import { formatINR, formatKg, formatNumber } from '@/lib/format';
import { round2 } from '@/lib/gst';
import { cn } from '@/lib/utils';
import type { ApprovalItem } from '@/types';
import { deviationPct, lineAmount } from '../logic';
import type { ScrapRatePayload } from '../service';
import { GRADE_COLOR } from './grades';

/** S-15 AC1/AC3: the SCRAP_RATE approval card (inbox renderDetail). Inline rate edits = "Modify". */
export function ScrapRateApprovalDetail({ item, readOnly, setFinalValues }: { item: ApprovalItem; readOnly: boolean; setFinalValues: (v: unknown) => void }) {
  const p = item.payload as ScrapRatePayload | undefined;
  const original = (item.originalValues as { rates?: Record<string, number> } | undefined)?.rates ?? {};
  const final = (item.finalValues as { rates?: Record<string, number> } | undefined)?.rates;
  const [rates, setRates] = useState<Record<string, string>>(() => Object.fromEntries((p?.lines ?? []).map((l) => [l.gradeId, String(final?.[l.gradeId] ?? l.rate)])));
  if (!p) return <p className="text-[13px] text-muted">No details recorded for this approval.</p>;

  const rows = p.lines.map((l) => {
    const r = Number(rates[l.gradeId]);
    const rate = Number.isFinite(r) && r > 0 ? r : l.rate;
    const dev = deviationPct(rate, l.last5Avg);
    const band = dev === null ? 'none' : dev > 2 * p.thresholdPct ? 'red' : dev > p.thresholdPct ? 'amber' : 'ok';
    return { ...l, rate, amount: lineAmount(l.acceptedKg, rate), dev, band, modified: rate !== (original[l.gradeId] ?? l.rate) };
  });
  const total = round2(rows.reduce((a, r) => a + r.amount, 0));
  const modified = rows.some((r) => r.modified);

  const change = (gradeId: string, v: string) => {
    const next = { ...rates, [gradeId]: v.replace(/[^\d.]/g, '') };
    setRates(next);
    setFinalValues({ rates: Object.fromEntries(p.lines.map((l) => { const n = Number(next[l.gradeId]); return [l.gradeId, Number.isFinite(n) && n > 0 ? n : l.rate]; })) });
  };

  return (
    <div data-testid="scrap-rate-detail" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-2xl bg-canvas px-4 py-3 text-[13px]">
        <div><div className="text-[11.5px] font-medium text-muted">Dealer</div><div className="font-semibold text-ink">{p.dealerName}</div></div>
        <div><div className="text-[11.5px] font-medium text-muted">Vehicle</div><div className="inline-flex items-center gap-1.5 font-mono font-bold text-ink"><Truck className="size-3.5 text-muted" />{p.vehicleNo}</div></div>
        <div><div className="text-[11.5px] font-medium text-muted">Receipt</div><div className="num font-semibold text-ink">{p.receiptNo}</div></div>
        <div><div className="text-[11.5px] font-medium text-muted">Net</div><div className="num font-semibold text-ink">{formatKg(p.netKg)}</div></div>
        <Badge tone={p.dealerRegistered ? 'ok' : 'neutral'}>{p.dealerRegistered ? 'GST registered' : 'Unregistered · RCM'}</Badge>
      </div>
      <div className="scrollbar-thin overflow-x-auto">
        <table className="w-full min-w-[560px] text-[13.5px]">
          <thead>
            <tr className="border-b border-line text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted">
              <th className="py-2 text-left">Grade</th><th className="py-2 text-right">Accepted</th><th className="py-2 text-right">Rate ₹/kg</th>
              <th className="py-2 text-right">Last-5 avg</th><th className="py-2 text-right">Deviation</th><th className="py-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.gradeId} data-testid={`ap-row-${r.gradeId}`} data-band={r.band} className={cn('border-b border-line/70 last:border-0', r.band === 'amber' && 'bg-warn-soft/50', r.band === 'red' && 'bg-bad-soft/50')}>
                <td className="py-2.5"><span className="flex items-center gap-2 font-semibold text-ink"><span className="size-2.5 rounded-full" style={{ background: GRADE_COLOR[r.gradeId] }} />{r.gradeName}</span>{r.remark && <div className="mt-0.5 text-[12px] italic text-warn">“{r.remark}”</div>}</td>
                <td className="num py-2.5 text-right">{formatNumber(r.acceptedKg)} kg</td>
                <td className="py-1.5 text-right">
                  {readOnly ? <span className="num font-bold text-ink">₹{r.rate.toFixed(2)}</span> : (
                    <Input aria-label={`${r.gradeName} approved rate`} value={rates[r.gradeId]} onChange={(e) => change(r.gradeId, e.target.value)} inputMode="decimal"
                      className={cn('num ml-auto h-9 w-24 text-right font-bold', r.modified && 'border-brand bg-brand-soft/50')} />
                  )}
                  {r.modified && <div className="num mt-0.5 text-[11.5px] text-muted line-through">₹{(original[r.gradeId] ?? 0).toFixed(2)}</div>}
                </td>
                <td className="num py-2.5 text-right text-ink-2">{r.last5Avg === null ? '—' : `₹${r.last5Avg.toFixed(2)}`}</td>
                <td className="py-2.5 text-right">
                  {r.dev === null ? <span className="text-muted">—</span> : (
                    <span data-testid={`dev-${r.gradeId}`} className={cn('num inline-flex rounded-md px-1.5 py-0.5 text-[12px] font-bold', r.band === 'red' ? 'bg-bad-soft text-bad' : r.band === 'amber' ? 'bg-warn-soft text-warn' : 'bg-ok-soft text-ok')}>
                      {r.dev > 0 ? '+' : ''}{r.dev.toFixed(1)}%
                    </span>
                  )}
                </td>
                <td className="num py-2.5 text-right font-semibold text-ink">{formatINR(r.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl brand-gradient px-4 py-3 text-white">
        <span className="text-[13px] font-medium text-white/85">{modified ? <span className="inline-flex items-center gap-1.5"><Pencil className="size-3.5" /> Modified — original and final rates are both kept</span> : `Threshold ±${p.thresholdPct}% vs last-5 average`}</span>
        <span className="text-right"><span className="mr-2 text-[12px] text-white/75">Total value</span><span data-testid="ap-total" className="num font-display text-[22px] font-bold">{formatINR(total)}</span></span>
      </div>
    </div>
  );
}

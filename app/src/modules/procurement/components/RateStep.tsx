import { useState } from 'react';
import { AlertTriangle, IndianRupee, Send, TrendingUp } from 'lucide-react';
import { api, useApi } from '@/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/misc';
import { formatDate, formatINR, formatNumber, formatPct } from '@/lib/format';
import { round2 } from '@/lib/gst';
import { today } from '@/lib/time';
import { notify } from '@/lib/notify';
import { cn } from '@/lib/utils';
import type { ScrapReceipt } from '@/types';
import { deviationPct, isRateAboveThreshold, lineAmount, validateRate } from '../logic';
import { PanelShell, Swatch } from './steps';
import { num } from './bits';
import { useSubmit } from './useSubmit';

/** S-14: rate per grade against this dealer's last 5 and today's average; submit for PH approval. */
export function RateStep({ receipt, readOnly, rejection }: { receipt: ScrapReceipt; readOnly: boolean; rejection?: string }) {
  const ctx = useApi(() => api.procurement.rateContext(receipt.id), [receipt.id]);
  const paying = receipt.lines.filter((l) => (l.acceptedKg ?? 0) > 0);
  const [rates, setRates] = useState<Record<string, string>>(() => Object.fromEntries(paying.map((l) => [l.gradeId, l.rate ? String(l.finalRate ?? l.rate) : ''])));
  const [remarks, setRemarks] = useState<Record<string, string>>(() => Object.fromEntries(paying.map((l) => [l.gradeId, l.remark ?? ''])));
  const save = useSubmit();

  if (!ctx.data) return <PanelShell title="Rate" icon={<IndianRupee />}><Skeleton className="h-48" /></PanelShell>;
  const { thresholdPct, gstRate } = ctx.data;

  const rows = paying.map((l) => {
    const c = ctx.data!.lines.find((x) => x.gradeId === l.gradeId)!;
    const rate = num(rates[l.gradeId] ?? '');
    let error: string | undefined;
    if (rate !== undefined) { try { validateRate(rate); } catch (e) { error = (e as Error).message; } }
    const flagged = rate !== undefined && !error && isRateAboveThreshold(rate, c.todayAvg?.rate, thresholdPct);
    const needsRemark = flagged && !remarks[l.gradeId]?.trim();
    return { l, c, rate, error, flagged, needsRemark, amount: rate !== undefined && !error ? lineAmount(l.acceptedKg!, rate) : undefined };
  });
  const total = round2(rows.reduce((a, r) => a + (r.amount ?? 0), 0));
  const gst = round2((total * gstRate) / 100);
  const blocked = rows.some((r) => r.rate === undefined || r.error || r.needsRemark);

  const submit = async () => {
    const res = await save.submit(() => api.procurement.submitRates(receipt.id,
      Object.fromEntries(rows.map((r) => [r.l.gradeId, r.rate!])), Object.fromEntries(rows.filter((r) => remarks[r.l.gradeId]?.trim()).map((r) => [r.l.gradeId, remarks[r.l.gradeId]]))));
    if (res.ok) notify.success('Sent to the Plant Head', `${formatINR(total)} · approval ${res.value.refNo ?? ''}`);
    else notify.error(res.error);
  };

  return (
    <PanelShell title="Rate" subtitle={`₹/kg per grade · more than ${thresholdPct}% above today's average needs a remark`} icon={<IndianRupee />} locked={readOnly}>
      {rejection && (
        <div role="alert" className="mb-4 flex items-start gap-3 rounded-2xl bg-bad-soft px-4 py-3 text-[13.5px] text-bad ring-1 ring-inset ring-bad/20">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <div><div className="font-semibold">Rate rejected by the Plant Head</div><div className="text-ink-2">{rejection}</div></div>
        </div>
      )}
      <div className="flex flex-col gap-3">
        {rows.map(({ l, c, rate, error, flagged, needsRemark, amount }) => {
          const dev = rate !== undefined && c.todayAvg ? deviationPct(rate, c.todayAvg.rate) : null;
          return (
            <div key={l.gradeId} data-testid={`rate-row-${l.gradeId}`} data-flagged={flagged || undefined}
              className={cn('rounded-2xl border p-4 transition-colors', flagged ? 'border-warn/40 bg-warn-soft/70' : 'border-line bg-surface')}>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-[1.1fr_1fr_1.6fr]">
                <div>
                  <div className="flex items-center gap-2 text-[15px] font-semibold text-ink"><Swatch gradeId={l.gradeId} />{c.gradeName}</div>
                  <div className="num mt-1 text-[13px] text-muted">Accepted <b className="text-ink">{formatNumber(l.acceptedKg)} kg</b></div>
                  <div className="num mt-2 text-[13px] text-muted">Amount <b className="text-ink">{amount === undefined ? '—' : formatINR(amount)}</b></div>
                </div>
                <div>
                  <label className="text-[12px] font-medium text-ink-2" htmlFor={`rate-${l.gradeId}`}>Rate (₹/kg)</label>
                  <Input id={`rate-${l.gradeId}`} aria-label={`${c.gradeName} rate`} readOnly={readOnly} inputMode="decimal" value={rates[l.gradeId] ?? ''} placeholder="0.00"
                    onChange={(e) => setRates((x) => ({ ...x, [l.gradeId]: e.target.value.replace(/[^\d.]/g, '') }))} aria-invalid={!!error || undefined}
                    leading={<span className="text-[13px] font-semibold">₹</span>} className="num mt-1 h-11 text-right text-[17px] font-bold" />
                  {error && <p className="mt-1 text-[12px] font-medium text-bad">{error}</p>}
                  {dev !== null && !error && (
                    <p className={cn('num mt-1 text-[12px] font-semibold', flagged ? 'text-warn' : dev > 0 ? 'text-ink-2' : 'text-ok')}>
                      {dev > 0 ? '+' : ''}{formatPct(dev, 1)} vs today's avg
                    </p>
                  )}
                </div>
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between rounded-xl bg-canvas px-3 py-2 text-[12.5px]">
                    <span className="inline-flex items-center gap-1.5 text-muted"><TrendingUp className="size-3.5" /> Today's avg (all dealers)</span>
                    <span className="num font-bold text-ink">{c.todayAvg ? `₹${c.todayAvg.rate.toFixed(2)}` : '—'}{c.todayAvg && c.todayAvg.asOf !== today() ? <span className="ml-1 font-normal text-muted">({formatDate(c.todayAvg.asOf)})</span> : null}</span>
                  </div>
                  <div>
                    <div className="mb-1 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-faint">Last 5 · this dealer</div>
                    {c.last5.length === 0 ? <span className="text-[12.5px] text-muted">No past receipts for this grade</span> : (
                      <ul aria-label={`${c.gradeName} last rates`} className="flex flex-wrap gap-1.5">
                        {c.last5.map((p) => (
                          <li key={p.receiptId} className="num rounded-lg bg-surface px-2 py-1 text-[12px] ring-1 ring-line" title={p.receiptNo}>
                            <span className="text-muted">{formatDate(p.date).slice(0, 6)}</span> <b className="text-ink">₹{p.rate.toFixed(2)}</b>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
              {(flagged || l.remark) && (
                <div className="mt-3">
                  <label htmlFor={`remark-${l.gradeId}`} className="text-[12px] font-semibold text-warn">Remark {flagged && <span className="text-bad">*</span>} — why is this rate above the market?</label>
                  <Input id={`remark-${l.gradeId}`} aria-label={`${c.gradeName} remark`} readOnly={readOnly} value={remarks[l.gradeId] ?? ''} aria-invalid={needsRemark || undefined}
                    onChange={(e) => setRemarks((x) => ({ ...x, [l.gradeId]: e.target.value }))} placeholder="e.g. Hand-sorted premium bottles, low moisture" className="mt-1" />
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-5 rounded-2xl bg-canvas p-4 ring-1 ring-inset ring-line">
        <div className="flex items-center justify-between text-[14px]"><span className="font-medium text-ink-2">Total value</span><span data-testid="rate-total" className="num font-display text-[22px] font-bold text-ink">{formatINR(total)}</span></div>
        <div className="num mt-1 flex items-center justify-between text-[13px] text-muted" data-testid="gst-line"><span>GST {gstRate}% (indicative — placeholder rate)</span><span>{formatINR(gst)}</span></div>
        <div className="num mt-1 flex items-center justify-between border-t border-line pt-2 text-[13px] text-ink-2"><span>Total incl. GST (indicative)</span><span className="font-semibold">{formatINR(total + gst)}</span></div>
      </div>
      {!readOnly && (
        <div className="mt-4 flex items-center justify-end gap-3">
          {rows.some((r) => r.needsRemark) && <span className="text-[12.5px] font-medium text-warn">Add a remark for the highlighted rate</span>}
          <Button onClick={() => void submit()} disabled={blocked} loading={save.pending}><Send /> Submit for approval</Button>
        </div>
      )}
    </PanelShell>
  );
}

import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Layers, Lock, Percent, Save } from 'lucide-react';
import { api } from '@/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatKg, formatNumber } from '@/lib/format';
import { notify } from '@/lib/notify';
import { cn } from '@/lib/utils';
import type { Deduction, ScrapReceipt } from '@/types';
import type { WeighedReceipt } from '@/modules/weighbridge/scrapFlow';
import { SCRAP_GRADES, acceptedKg, defaultDeduction, sortingVariance } from '../logic';
import { GRADE_COLOR } from './grades';
import { num } from './bits';
import { useSubmit } from './useSubmit';

export function PanelShell({ title, subtitle, icon, children, locked, actions }: { title: string; subtitle?: string; icon: React.ReactNode; children: React.ReactNode; locked?: boolean; actions?: React.ReactNode }) {
  return (
    <section className="card animate-enter overflow-hidden" aria-label={title}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
        <div className="flex items-start gap-3">
          <div className="grid size-9 place-items-center rounded-xl bg-brand-soft text-brand [&_svg]:size-[18px]">{icon}</div>
          <div>
            <h2 className="text-[16px] font-semibold">{title}</h2>
            {subtitle && <p className="mt-0.5 text-[13px] text-muted">{subtitle}</p>}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {locked && <span className="inline-flex items-center gap-1.5 rounded-full bg-ink/[0.05] px-2.5 py-1 text-[12px] font-semibold text-muted"><Lock className="size-3.5" /> Read-only</span>}
          {actions}
        </div>
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

export const Swatch = ({ gradeId }: { gradeId: string }) => <span className="size-3 shrink-0 rounded-full ring-2 ring-white" style={{ background: GRADE_COLOR[gradeId] ?? '#94a3b8' }} />;

// ───────── S-12 Sorting ─────────
export function SortingStep({ receipt, gradeNames, tolerancePct, readOnly }: { receipt: WeighedReceipt; gradeNames: Record<string, string>; tolerancePct: number; readOnly: boolean }) {
  const [kg, setKg] = useState<Record<string, string>>(() =>
    Object.fromEntries(SCRAP_GRADES.map((g) => { const l = receipt.lines.find((x) => x.gradeId === g); return [g, l ? String(l.sortedKg) : '']; })));
  const save = useSubmit();
  const net = receipt.net ?? 0;
  const values = SCRAP_GRADES.map((g) => num(kg[g] ?? '') ?? 0);
  const negative = values.some((v) => v < 0);
  const v = sortingVariance(net, values, tolerancePct);
  const ok = v.withinTolerance && !negative;
  const started = values.some((x) => x > 0);

  const submit = async () => {
    const res = await save.submit(() => api.procurement.saveSorting(receipt.id, Object.fromEntries(SCRAP_GRADES.map((g, i) => [g, values[i]]))));
    if (res.ok) notify.success('Sorting saved', `${formatKg(v.sortedKg)} across ${values.filter((x) => x > 0).length} grades`);
    else notify.error(res.error);
  };

  return (
    <PanelShell title="Sorting" subtitle={`Split the net weight into grades · tolerance ±${tolerancePct}% handling loss`} icon={<Layers />} locked={readOnly}>
      <div className="flex flex-col gap-2.5">
        {SCRAP_GRADES.map((g, i) => {
          const share = net ? Math.min(100, (values[i] / net) * 100) : 0;
          return (
            <div key={g} data-testid="sort-row" className="grid grid-cols-[1fr_150px] items-center gap-4 rounded-xl border border-line px-4 py-2.5 sm:grid-cols-[180px_1fr_160px]">
              <label htmlFor={`sort-${g}`} className="flex items-center gap-2.5 text-[14px] font-semibold text-ink"><Swatch gradeId={g} />{gradeNames[g] ?? g}</label>
              <div className="hidden h-2 overflow-hidden rounded-full bg-ink/[0.06] sm:block">
                <div className="h-full rounded-full transition-all duration-500" style={{ width: `${share}%`, background: GRADE_COLOR[g] }} />
              </div>
              <Input id={`sort-${g}`} aria-label={`${gradeNames[g] ?? g} kg`} inputMode="numeric" readOnly={readOnly} value={kg[g] ?? ''} trailing="kg"
                onChange={(e) => setKg((x) => ({ ...x, [g]: e.target.value.replace(/[^\d.-]/g, '') }))} className="num text-right font-semibold" placeholder="0" />
            </div>
          );
        })}
      </div>
      <div data-testid="sort-counter" data-state={!started ? 'idle' : ok ? 'ok' : 'bad'}
        className={cn('mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3.5 ring-1 ring-inset transition-colors',
          !started ? 'bg-canvas ring-line' : ok ? 'bg-ok-soft ring-ok/20' : 'bg-bad-soft ring-bad/25')}>
        <div className={cn('flex items-center gap-2.5 font-display text-[17px] font-bold', !started ? 'text-ink-2' : ok ? 'text-ok' : 'text-bad')}>
          {ok && started ? <CheckCircle2 className="size-5" /> : started ? <AlertTriangle className="size-5" /> : <Layers className="size-5" />}
          <span className="num">Sorted {formatNumber(v.sortedKg)} / Net {formatNumber(net)} kg</span>
        </div>
        <span className={cn('num text-[13px] font-semibold', !started ? 'text-muted' : ok ? 'text-ok' : 'text-bad')}>
          {negative ? 'Weights cannot be negative'
            : !started ? 'Enter kg per grade'
            : ok ? (v.diffKg === 0 ? 'Exact match' : `Difference ${v.diffKg > 0 ? '+' : ''}${formatNumber(v.diffKg)} kg — within tolerance`)
            : `Difference ${v.diffKg > 0 ? '+' : ''}${formatNumber(v.diffKg)} kg (${v.diffPct.toFixed(2)}%) is more than ±${tolerancePct}% — re-check the weights`}
        </span>
      </div>
      {!readOnly && (
        <div className="mt-4 flex justify-end">
          <Button onClick={() => void submit()} disabled={!ok || !started} loading={save.pending}><Save /> Save sorting</Button>
        </div>
      )}
    </PanelShell>
  );
}

// ───────── S-13 Deductions ─────────
type Field = 'moisturePct' | 'labelsPct' | 'dirtPct' | 'fixedKg';
const FIELDS: { key: Field; label: string; short: string; unit: string }[] = [
  { key: 'moisturePct', label: 'Moisture %', short: 'moisture %', unit: '%' },
  { key: 'labelsPct', label: 'Labels / caps %', short: 'labels %', unit: '%' },
  { key: 'dirtPct', label: 'Dirt / unusable %', short: 'dirt %', unit: '%' },
  { key: 'fixedKg', label: 'Fixed kg', short: 'fixed kg', unit: 'kg' },
];

const toStrings = (d: Deduction): Record<Field, string> => ({ moisturePct: String(d.moisturePct || ''), labelsPct: String(d.labelsPct || ''), dirtPct: String(d.dirtPct || ''), fixedKg: String(d.fixedKg || '') });

export function DeductionsStep({ receipt, gradeNames, readOnly }: { receipt: ScrapReceipt; gradeNames: Record<string, string>; readOnly: boolean }) {
  const [rows, setRows] = useState<Record<string, Record<Field, string>>>(() =>
    Object.fromEntries(receipt.lines.map((l) => [l.gradeId, toStrings(l.deduction ?? defaultDeduction(l.gradeId))])));
  const [all, setAll] = useState<Record<'moisturePct' | 'labelsPct' | 'dirtPct', string>>({ moisturePct: '', labelsPct: '', dirtPct: '' });
  const save = useSubmit();

  const calc = useMemo(() => receipt.lines.map((l) => {
    const r = rows[l.gradeId];
    const d = { moisture: num(r.moisturePct) ?? 0, labels: num(r.labelsPct) ?? 0, dirt: num(r.dirtPct) ?? 0 };
    const fixed = num(r.fixedKg) ?? 0;
    try {
      const acc = acceptedKg(l.sortedKg, d, fixed);
      return { gradeId: l.gradeId, sorted: l.sortedKg, accepted: acc, deducted: l.sortedKg - acc, error: undefined as string | undefined };
    } catch (e) {
      return { gradeId: l.gradeId, sorted: l.sortedKg, accepted: 0, deducted: 0, error: (e as Error).message };
    }
  }), [rows, receipt.lines]);
  const totalSorted = calc.reduce((a, c) => a + c.sorted, 0);
  const totalAccepted = calc.reduce((a, c) => a + c.accepted, 0);
  const totalDeducted = totalSorted - totalAccepted;
  const invalid = calc.some((c) => c.error);

  const applyAll = (f: 'moisturePct' | 'labelsPct' | 'dirtPct', value: string) => {
    setAll((x) => ({ ...x, [f]: value }));
    setRows((x) => Object.fromEntries(Object.entries(x).map(([g, r]) => [g, { ...r, [f]: value }])));
  };

  const submit = async () => {
    const payload = Object.fromEntries(receipt.lines.map((l) => {
      const r = rows[l.gradeId];
      return [l.gradeId, { moisturePct: num(r.moisturePct) ?? 0, labelsPct: num(r.labelsPct) ?? 0, dirtPct: num(r.dirtPct) ?? 0, fixedKg: num(r.fixedKg) ?? 0 }];
    }));
    const res = await save.submit(() => api.procurement.saveDeductions(receipt.id, payload));
    if (res.ok) notify.success('Deductions saved', `Accepted ${formatKg(totalAccepted)}`);
    else notify.error(res.error);
  };

  const clean = (s: string) => s.replace(/[^\d.-]/g, '');

  return (
    <PanelShell title="Deductions" subtitle="Accepted kg = sorted × (1 − Σ%) − fixed kg · Rejects default to 100%" icon={<Percent />} locked={readOnly}>
      {!readOnly && (
        <div className="mb-4 flex flex-wrap items-end gap-3 rounded-2xl border border-dashed border-brand-line bg-brand-soft/40 p-3.5">
          <div className="mr-2 self-center text-[13px] font-semibold text-brand-strong">Apply to all grades</div>
          {(['moisturePct', 'labelsPct', 'dirtPct'] as const).map((f) => (
            <label key={f} className="flex flex-col gap-1 text-[12px] font-medium text-ink-2">
              {FIELDS.find((x) => x.key === f)!.label}
              <Input aria-label={`All grades ${FIELDS.find((x) => x.key === f)!.short}`} value={all[f]} onChange={(e) => applyAll(f, clean(e.target.value))} inputMode="decimal" className="num h-9 w-28 text-right" trailing="%" />
            </label>
          ))}
        </div>
      )}
      <div className="scrollbar-thin overflow-x-auto">
        <table className="w-full min-w-[720px] text-[13.5px]">
          <thead>
            <tr className="border-b border-line text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted">
              <th className="py-2 pr-3 text-left">Grade</th>
              <th className="px-2 py-2 text-right">Sorted</th>
              {FIELDS.map((f) => <th key={f.key} className="px-2 py-2 text-right">{f.label}</th>)}
              <th className="px-2 py-2 text-right">Deducted</th>
              <th className="py-2 pl-2 text-right">Accepted</th>
            </tr>
          </thead>
          <tbody>
            {receipt.lines.map((l, i) => {
              const c = calc[i];
              const name = gradeNames[l.gradeId] ?? l.gradeId;
              return (
                <tr key={l.gradeId} data-testid={`ded-row-${l.gradeId}`} className="border-b border-line/70 last:border-0">
                  <td className="py-2.5 pr-3"><span className="flex items-center gap-2 font-semibold text-ink"><Swatch gradeId={l.gradeId} />{name}</span></td>
                  <td className="num px-2 text-right text-ink-2">{formatNumber(l.sortedKg)}</td>
                  {FIELDS.map((f) => (
                    <td key={f.key} className="px-2 py-1.5">
                      <Input aria-label={`${name} ${f.short}`} readOnly={readOnly} inputMode="decimal" value={rows[l.gradeId][f.key]} placeholder="0"
                        onChange={(e) => setRows((x) => ({ ...x, [l.gradeId]: { ...x[l.gradeId], [f.key]: clean(e.target.value) } }))}
                        aria-invalid={!!c.error || undefined} className="num ml-auto h-9 w-24 text-right" />
                    </td>
                  ))}
                  <td className="num px-2 text-right text-bad">{c.deducted ? `−${formatNumber(c.deducted)}` : '0'}</td>
                  <td className="num py-2.5 pl-2 text-right font-bold text-ink" data-testid={`accepted-${l.gradeId}`}>{formatNumber(c.accepted)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {invalid && <p role="alert" className="mt-3 text-[12.5px] font-medium text-bad">{calc.find((c) => c.error)?.error}</p>}
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl bg-canvas px-4 py-3 ring-1 ring-inset ring-line"><div className="text-[12px] font-medium text-muted">Sorted</div><div className="num font-display text-[20px] font-bold">{formatKg(totalSorted)}</div></div>
        <div className="rounded-2xl bg-bad-soft px-4 py-3 ring-1 ring-inset ring-bad/20"><div className="text-[12px] font-medium text-bad">Total deducted</div><div data-testid="total-deducted" className="num font-display text-[20px] font-bold text-bad">{formatKg(totalDeducted)}</div></div>
        <div className="rounded-2xl bg-ok-soft px-4 py-3 ring-1 ring-inset ring-ok/20"><div className="text-[12px] font-medium text-ok">Total accepted</div><div data-testid="total-accepted" className="num font-display text-[20px] font-bold text-ok">{formatKg(totalAccepted)}</div></div>
      </div>
      {!readOnly && (
        <div className="mt-4 flex justify-end">
          <Button onClick={() => void submit()} disabled={invalid} loading={save.pending}><Save /> Save deductions</Button>
        </div>
      )}
    </PanelShell>
  );
}

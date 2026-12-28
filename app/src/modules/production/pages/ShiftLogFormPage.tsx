import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ProOrderField } from '@/modules/packaging/components/ProOrderField';
import {
  AlertTriangle, ArrowDownToLine, ArrowUpFromLine, CalendarDays, CheckCircle2, Clock3, Factory, PackageCheck, Plus, Recycle, Send, Trash2,
} from 'lucide-react';
import { api, useAction, useApi, useSession } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { MobileActionButton } from '@/components/MobileActionButton';
import { Button } from '@/components/ui/button';
import { Input, Label, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/misc';
import { cn } from '@/lib/utils';
import { formatDate, formatKg, formatNumber, formatPct } from '@/lib/format';
import { notify } from '@/lib/notify';
import { SHIFTS, shiftFor } from '@/lib/time';
import { DOWNTIME_REASONS, type DowntimeReason, type ShiftCode, type WasteType } from '@/types';
import { MAX_DOWNTIME_MIN, unaccounted, yieldBand } from '../logic';
import type { ShiftLog } from '@/types';
import type { ShiftLogInput } from '../service';
import { BAND_LABEL, BAND_TEXT, YieldGauge, targetText } from '../components/yield';

interface WasteDraft { type: WasteType; itemId: string; kg: string }
interface DowntimeDraft { minutes: string; reason: DowntimeReason; remark: string }

const WASTE_TYPES: { value: WasteType; label: string }[] = [
  { value: 'SELLABLE', label: 'Sellable scrap' },
  { value: 'REUSABLE', label: 'Reusable' },
  { value: 'DISPOSAL', label: 'Disposal' },
];
const WASTE_HINT: Record<WasteType, string> = { SELLABLE: 'to Scrap Yard', REUSABLE: 'back to WIP', DISPOSAL: 'no stock' };

const num = (s: string) => {
  const n = parseFloat(String(s).replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
};
const key = (itemId: string, gradeId?: string) => `${itemId}|${gradeId ?? ''}`;
const splitKey = (k: string) => {
  const [itemId, gradeId] = k.split('|');
  return { itemId, gradeId: gradeId || undefined };
};

function Section({ icon, title, subtitle, children, aside }: { icon: ReactNode; title: string; subtitle?: ReactNode; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="card animate-enter p-5 md:p-6">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand [&_svg]:size-[18px]">{icon}</div>
          <div>
            <h2 className="font-display text-[16px] font-semibold">{title}</h2>
            {subtitle && <p className="mt-0.5 text-[13px] text-muted">{subtitle}</p>}
          </div>
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

const bigInput = 'h-14 rounded-2xl text-[20px] font-semibold num';

function KgInput({ id, label, value, onChange, hint, invalid, unit = 'kg' }: { id: string; label: string; value: string; onChange: (v: string) => void; hint?: ReactNode; invalid?: boolean; unit?: string }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} inputMode="decimal" autoComplete="off" placeholder="0" value={value} aria-invalid={invalid || undefined}
        onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, ''))} className={bigInput} trailing={unit} />
      {hint}
    </div>
  );
}

/** S-21 / S-22: the supervisor's shift log — tablet/mobile first, live yield vs target, sticky submit. */
export function ShiftLogFormPage() {
  const { id: editId } = useParams();
  const session = useSession();
  const navigate = useNavigate();
  const now = shiftFor(new Date());

  const [date, setDate] = useState(now.shiftDate);
  const [shift, setShift] = useState<ShiftCode>(now.shift);
  const [machineId, setMachineId] = useState('');
  const [inputKey, setInputKey] = useState('');
  const [inputKg, setInputKg] = useState('');
  const [outputKey, setOutputKey] = useState('');
  const [outputKg, setOutputKg] = useState('');
  const [pieces, setPieces] = useState('');
  const [waste, setWaste] = useState<WasteDraft[]>([]);
  const [downtime, setDowntime] = useState<DowntimeDraft[]>([]);
  const [remark, setRemark] = useState('');
  const [proId, setProId] = useState('');
  const [saved, setSaved] = useState<ShiftLog | null>(null);
  const [prefilled, setPrefilled] = useState(!editId);

  const machines = useApi(() => api.machines.list(), [session?.plant]);
  const existing = useApi(() => (editId ? api.production.get(editId) : Promise.resolve(null)), [editId]);
  const opts = useApi(() => (machineId ? api.production.formOptions(machineId) : Promise.resolve(null)), [machineId]);
  const o = opts.data && opts.data.machine.id === machineId ? opts.data : null;

  // Edit mode: prefill once from the stored log.
  useEffect(() => {
    const l = existing.data;
    if (!l || prefilled) return;
    setDate(l.date); setShift(l.shift); setMachineId(l.machineId);
    setInputKey(key(l.input.itemId, l.input.gradeId)); setInputKg(String(l.input.kg));
    setOutputKey(key(l.output.itemId, l.output.gradeId)); setOutputKg(String(l.output.kg)); setPieces(l.output.pieces ? String(l.output.pieces) : '');
    setWaste(l.waste.map((w) => ({ type: w.type, itemId: w.itemId ?? '', kg: String(w.kg) })));
    setDowntime(l.downtime.map((d) => ({ minutes: String(d.minutes), reason: d.reason, remark: d.remark ?? '' })));
    setRemark(l.remark ?? '');
    setProId(l.productionOrderId ?? '');
    setPrefilled(true);
  }, [existing.data, prefilled]);

  // A new machine → default input/output to the first stage option.
  useEffect(() => {
    if (!o) return;
    if (!o.inputs.some((x) => x.key === inputKey)) setInputKey(o.inputs.find((x) => (x.available ?? 0) > 0)?.key ?? o.inputs[0]?.key ?? '');
    if (!o.outputs.some((x) => x.key === outputKey)) setOutputKey(o.outputs[0]?.key ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [o?.machine.id]);

  const inOpt = o?.inputs.find((x) => x.key === inputKey);
  const outOpt = o?.outputs.find((x) => x.key === outputKey);
  const target = o?.machine.targetYield ?? machines.data?.find((m) => m.id === machineId)?.targetYield ?? 85;

  const calc = useMemo(() => {
    const inK = num(inputKg);
    const outK = num(outputKg);
    const wK = waste.reduce((s, w) => s + num(w.kg), 0);
    const y = inK > 0 ? Math.round((outK / inK) * 10000) / 100 : null;
    const u = unaccounted(inK, outK, wK, o?.unaccountedRemarkPct ?? 2);
    const dt = downtime.reduce((s, d) => s + num(d.minutes), 0);
    return { inK, outK, wK, y, band: y !== null ? yieldBand(y, target) : undefined, u, dt };
  }, [inputKg, outputKg, waste, downtime, target, o?.unaccountedRemarkPct]);

  const issues: string[] = [];
  if (!machineId) issues.push('Pick a machine');
  if (calc.inK <= 0) issues.push('Enter the input kg');
  if (calc.outK <= 0) issues.push('Enter the output kg');
  if (calc.u.exceeds) issues.push('Output and waste exceed input');
  if (!editId && inOpt && inOpt.available !== undefined && calc.inK > inOpt.available) issues.push(`Only ${formatKg(inOpt.available)} in ${inOpt.zoneName}`);
  if (waste.some((w) => num(w.kg) <= 0)) issues.push('Each waste line needs kg');
  if (waste.some((w) => w.type !== 'DISPOSAL' && !w.itemId)) issues.push('Pick the item for each waste line');
  if (downtime.some((d) => num(d.minutes) <= 0)) issues.push('Each downtime row needs minutes');
  if (calc.dt > MAX_DOWNTIME_MIN) issues.push(`Downtime cannot exceed ${MAX_DOWNTIME_MIN} min per shift`);
  const otherMissing = downtime.some((d) => d.reason === 'Other' && !d.remark.trim());
  if (otherMissing) issues.push('Add a remark for downtime "Other"');
  const remarkNeeded = calc.u.remarkRequired && !calc.u.exceeds;
  if (remarkNeeded && !remark.trim()) issues.push(`Unaccounted loss ${formatPct(calc.u.pct)} — add a remark`);

  const submitFn = editId ? (i: ShiftLogInput) => api.production.update(editId, i) : api.production.submit;
  const submit = useAction(submitFn);

  const wasteItems = (t: WasteType) => (t === 'SELLABLE' ? o?.waste.sellable : t === 'REUSABLE' ? o?.waste.reusable : []) ?? [];
  const setWasteAt = (i: number, patch: Partial<WasteDraft>) => setWaste((ws) => ws.map((w, j) => {
    if (j !== i) return w;
    const next = { ...w, ...patch };
    if (patch.type && patch.type !== w.type) next.itemId = patch.type === 'DISPOSAL' ? '' : wasteItems(patch.type)[0]?.id ?? '';
    return next;
  }));
  const setDtAt = (i: number, patch: Partial<DowntimeDraft>) => setDowntime((ds) => ds.map((d, j) => (j === i ? { ...d, ...patch } : d)));

  const onSubmit = async () => {
    if (issues.length) return;
    const i = splitKey(inputKey);
    const out = splitKey(outputKey);
    const payload: ShiftLogInput = {
      date, shift, machineId,
      input: { itemId: i.itemId, gradeId: i.gradeId, kg: calc.inK },
      output: { itemId: out.itemId, gradeId: out.gradeId, kg: calc.outK, ...(num(pieces) > 0 && { pieces: num(pieces) }) },
      waste: waste.map((w) => ({ type: w.type, kg: num(w.kg), ...(w.type !== 'DISPOSAL' && { itemId: w.itemId }) })),
      downtime: downtime.map((d) => ({ minutes: num(d.minutes), reason: d.reason, ...(d.remark.trim() && { remark: d.remark.trim() }) })),
      remark: remark.trim() || undefined,
      ...(proId && { productionOrderId: proId }),
    };
    const r = await submit.run(payload);
    if (!r) return;
    notify.success(editId ? 'Shift log updated' : 'Shift log saved', `${o?.machine.name} · ${formatPct(r.yieldPct)} yield`);
    if (editId) navigate(`/production/shift-logs/${r.id}`);
    else setSaved(r);
  };

  const reset = () => {
    setSaved(null); setInputKg(''); setOutputKg(''); setPieces(''); setWaste([]); setDowntime([]); setRemark(''); setMachineId('');
  };

  if (saved) return <SavedCard log={saved} machineName={o?.machine.name ?? ''} target={target} onAnother={reset} />;

  const machineOptions = (machines.data ?? []).map((m) => ({ value: m.id, label: `${m.name} · ${m.stageName}` }));
  const outIsCount = outOpt && outOpt.uom !== 'kg';

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader eyebrow="Production · Shift log" title={editId ? 'Edit shift log' : 'Log a shift'}
        subtitle={editId ? 'Allowed until QC acts on the lot. Old stock movements are reversed and re-posted.' : 'What went into and came out of your machine this shift. Yield is calculated as you type.'} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <Section icon={<CalendarDays />} title="When & where" subtitle="Defaults to the current shift by the clock">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-[200px_minmax(0,1fr)]">
              <div className="grid gap-1.5">
                <Label htmlFor="sl-date">Shift date</Label>
                <Input id="sl-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} inputSize="lg" className="h-14 rounded-2xl text-[16px]" />
              </div>
              <div className="grid gap-1.5">
                <span className="text-[13px] font-medium text-ink-2" id="sl-shift">Shift</span>
                <div role="radiogroup" aria-labelledby="sl-shift" className="grid grid-cols-3 gap-2">
                  {SHIFTS.map((s) => {
                    const on = s.code === shift;
                    return (
                      <button key={s.code} type="button" role="radio" aria-checked={on} aria-label={`Shift ${s.code} ${s.label.split('· ')[1]}`} onClick={() => setShift(s.code)}
                        className={cn('flex min-h-14 flex-col items-center justify-center rounded-2xl border text-center transition-all active:scale-[0.98]',
                          on ? 'border-brand bg-brand-soft text-brand-strong shadow-[0_0_0_3px] shadow-brand/12' : 'border-line-strong bg-surface text-ink-2 hover:bg-canvas')}>
                        <span className="font-display text-[18px] font-bold leading-none">{s.code}</span>
                        <span className="num mt-1 text-[11.5px] opacity-75">{s.label.split('· ')[1]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="mt-4 grid gap-1.5">
              <Label htmlFor="sl-machine">Machine</Label>
              <Select id="sl-machine" options={machineOptions} placeholder="Choose machine…" value={machineId} disabled={!!editId}
                onChange={(e) => setMachineId(e.target.value)} inputSize="lg" className="h-14 rounded-2xl text-[16px]" />
              {o && <p className="text-[12.5px] text-muted">Stage <b className="font-semibold text-ink-2">{o.stage.name}</b> · target yield <b className="num font-semibold text-ink-2">{targetText(target)}</b> · capacity {formatNumber(o.machine.capacityKgHr)} kg/hr</p>}
              <ProOrderField machineId={machineId} value={proId} onChange={setProId} />
            </div>
          </Section>

          {o && (
            <>
              <Section icon={<ArrowDownToLine />} title="Input" subtitle="Consumed first-in, first-out from the source zone">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="grid gap-1.5">
                    <Label htmlFor="sl-in-item">Input material</Label>
                    <Select id="sl-in-item" options={o.inputs.map((x) => ({ value: x.key, label: x.label }))} value={inputKey} onChange={(e) => setInputKey(e.target.value)} inputSize="lg" className="h-14 rounded-2xl text-[15px]" />
                    {inOpt && (
                      <p data-testid="available-stock" className={cn('inline-flex items-center gap-1.5 text-[12.5px]', (inOpt.available ?? 0) > 0 ? 'text-muted' : 'text-bad')}>
                        <PackageCheck className="size-3.5" />{inOpt.zoneName}: <b className="num font-semibold text-ink-2">{formatKg(inOpt.available ?? 0)}</b> available
                      </p>
                    )}
                  </div>
                  <KgInput id="sl-in-kg" label="Input kg" value={inputKg} onChange={setInputKg} invalid={!editId && !!inOpt && calc.inK > (inOpt.available ?? Infinity)} />
                </div>
              </Section>

              <Section icon={<ArrowUpFromLine />} title="Output" subtitle="Posted to WIP as a new lot, QC pending">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="grid gap-1.5">
                    <Label htmlFor="sl-out-item">Output material</Label>
                    <Select id="sl-out-item" options={o.outputs.map((x) => ({ value: x.key, label: x.label }))} value={outputKey} onChange={(e) => setOutputKey(e.target.value)} inputSize="lg" className="h-14 rounded-2xl text-[15px]" />
                  </div>
                  <KgInput id="sl-out-kg" label="Output kg" value={outputKg} onChange={setOutputKg} />
                  {outIsCount && <KgInput id="sl-out-pcs" label={`Output count (${outOpt!.uom})`} unit={outOpt!.uom} value={pieces} onChange={setPieces} />}
                </div>
              </Section>

              <Section icon={<Recycle />} title="Waste" subtitle="Sellable scrap goes to the Scrap Yard, reusable back to WIP, disposal posts no stock"
                aside={<span className="num text-[13px] font-semibold text-ink-2">{formatKg(calc.wK)}</span>}>
                <div className="space-y-3">
                  {waste.length === 0 && <p className="rounded-xl border border-dashed border-line-strong px-4 py-5 text-center text-[13px] text-muted">No waste lines yet.</p>}
                  {waste.map((w, i) => {
                    const items = wasteItems(w.type);
                    return (
                      <div key={i} className="grid gap-3 rounded-2xl border border-line bg-canvas/50 p-3 sm:grid-cols-[170px_minmax(0,1fr)_150px_auto] sm:items-end">
                        <div className="grid gap-1">
                          <Label htmlFor={`w-type-${i}`} className="text-[12px]">Type</Label>
                          <Select id={`w-type-${i}`} aria-label={`Waste type ${i + 1}`} options={WASTE_TYPES} value={w.type} onChange={(e) => setWasteAt(i, { type: e.target.value as WasteType })} inputSize="lg" />
                        </div>
                        <div className="grid gap-1">
                          <Label htmlFor={`w-item-${i}`} className="text-[12px]">Item <span className="font-normal text-faint">· {WASTE_HINT[w.type]}</span></Label>
                          {w.type === 'DISPOSAL' ? (
                            <div className="flex h-12 items-center rounded-xl border border-dashed border-line-strong px-3.5 text-[13.5px] text-muted">Sludge / dirt — not stocked</div>
                          ) : (
                            <Select id={`w-item-${i}`} aria-label={`Waste item ${i + 1}`} options={items.map((x) => ({ value: x.id, label: x.name }))} placeholder={items.length ? undefined : 'None for this stage'}
                              value={w.itemId} onChange={(e) => setWasteAt(i, { itemId: e.target.value })} inputSize="lg" />
                          )}
                        </div>
                        <div className="grid gap-1">
                          <Label htmlFor={`w-kg-${i}`} className="text-[12px]">Kg</Label>
                          <Input id={`w-kg-${i}`} aria-label={`Waste kg ${i + 1}`} inputMode="decimal" placeholder="0" value={w.kg} inputSize="lg" className="num font-semibold"
                            onChange={(e) => setWasteAt(i, { kg: e.target.value.replace(/[^\d.]/g, '') })} trailing="kg" />
                        </div>
                        <Button variant="ghost" size="icon" className="size-12" aria-label={`Remove waste line ${i + 1}`} onClick={() => setWaste((ws) => ws.filter((_, j) => j !== i))}><Trash2 /></Button>
                      </div>
                    );
                  })}
                  <Button variant="soft" size="lg" className="w-full sm:w-auto" onClick={() => setWaste((ws) => [...ws, { type: 'SELLABLE', itemId: o.waste.sellable[0]?.id ?? '', kg: '' }])}>
                    <Plus /> Add waste line
                  </Button>
                </div>
              </Section>

              <Section icon={<Clock3 />} title="Downtime" subtitle={`Stops this shift, with reasons (max ${MAX_DOWNTIME_MIN} min)`}
                aside={<span className={cn('num text-[13px] font-semibold', calc.dt > MAX_DOWNTIME_MIN ? 'text-bad' : 'text-ink-2')}>{calc.dt} min</span>}>
                <div className="space-y-3">
                  {downtime.length > 0 && (
                    <div className="h-1.5 overflow-hidden rounded-full bg-ink/[0.06]">
                      <div className={cn('h-full rounded-full transition-all', calc.dt > MAX_DOWNTIME_MIN ? 'bg-bad' : 'bg-warn')} style={{ width: `${Math.min(100, (calc.dt / MAX_DOWNTIME_MIN) * 100)}%` }} />
                    </div>
                  )}
                  {downtime.map((d, i) => {
                    const needRemark = d.reason === 'Other';
                    return (
                      <div key={i} className="grid gap-3 rounded-2xl border border-line bg-canvas/50 p-3 sm:grid-cols-[120px_200px_minmax(0,1fr)_auto] sm:items-end">
                        <div className="grid gap-1">
                          <Label htmlFor={`d-min-${i}`} className="text-[12px]">Minutes</Label>
                          <Input id={`d-min-${i}`} aria-label={`Downtime minutes ${i + 1}`} inputMode="numeric" placeholder="0" value={d.minutes} inputSize="lg" className="num font-semibold"
                            onChange={(e) => setDtAt(i, { minutes: e.target.value.replace(/[^\d]/g, '') })} />
                        </div>
                        <div className="grid gap-1">
                          <Label htmlFor={`d-reason-${i}`} className="text-[12px]">Reason</Label>
                          <Select id={`d-reason-${i}`} aria-label={`Downtime reason ${i + 1}`} options={DOWNTIME_REASONS.map((r) => ({ value: r, label: r }))} value={d.reason}
                            onChange={(e) => setDtAt(i, { reason: e.target.value as DowntimeReason })} inputSize="lg" />
                        </div>
                        <div className="grid gap-1">
                          <Label htmlFor={`d-remark-${i}`} className="text-[12px]">Remark{needRemark && <span className="ml-0.5 text-bad">*</span>}</Label>
                          <Input id={`d-remark-${i}`} aria-label={`Downtime remark ${i + 1}`} required={needRemark} aria-invalid={(needRemark && !d.remark.trim()) || undefined}
                            placeholder={needRemark ? 'Required for "Other"' : 'Optional'} value={d.remark} inputSize="lg" onChange={(e) => setDtAt(i, { remark: e.target.value })} />
                        </div>
                        <Button variant="ghost" size="icon" className="size-12" aria-label={`Remove downtime ${i + 1}`} onClick={() => setDowntime((ds) => ds.filter((_, j) => j !== i))}><Trash2 /></Button>
                      </div>
                    );
                  })}
                  <Button variant="soft" size="lg" className="w-full sm:w-auto" onClick={() => setDowntime((ds) => [...ds, { minutes: '', reason: 'Screen choke', remark: '' }])}>
                    <Plus /> Add downtime
                  </Button>
                </div>
              </Section>

              <Section icon={<AlertTriangle />} title="Remark" subtitle={remarkNeeded ? 'Required: unaccounted loss is above the plant limit' : 'Optional note for the Plant Head'}>
                <Label htmlFor="sl-remark" className="sr-only">Remark</Label>
                <Textarea id="sl-remark" required={remarkNeeded} aria-invalid={(remarkNeeded && !remark.trim()) || undefined} value={remark} onChange={(e) => setRemark(e.target.value)}
                  placeholder={remarkNeeded ? 'Why is material unaccounted? e.g. wet bales, spillage…' : 'Anything worth noting about this shift'} className="min-h-24 rounded-2xl text-[15px]" />
              </Section>
            </>
          )}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20 lg:h-fit">
          <LivePanel y={calc.y} band={calc.band} target={target} inK={calc.inK} outK={calc.outK} wK={calc.wK} u={calc.u} dt={calc.dt} />
        </aside>
      </div>

      <div data-testid="sticky-submit" className="sticky bottom-0 z-20 -mx-4 mt-6 border-t border-line bg-surface/90 px-4 py-3 backdrop-blur-md md:mx-0 md:rounded-2xl md:border md:shadow-[var(--shadow-lift)]">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className={cn('num font-display text-[22px] font-extrabold', calc.band ? BAND_TEXT[calc.band] : 'text-faint')}>{calc.y !== null ? formatPct(calc.y) : '—'}</span>
            <span className="truncate text-[12.5px] text-muted">
              {issues.length ? <span className="text-warn">{issues[0]}{issues.length > 1 && ` · +${issues.length - 1} more`}</span> : <span className="text-ok">Ready to submit</span>}
            </span>
          </div>
          <MobileActionButton label={editId ? 'Save changes' : 'Submit shift log'} icon={<Send />} disabled={issues.length > 0 || submit.pending} onClick={onSubmit} className="sm:w-64" />
        </div>
        {submit.error && <p role="alert" className="mx-auto mt-2 max-w-6xl text-[13px] font-medium text-bad">{submit.error.message}</p>}
      </div>
    </div>
  );
}

function LivePanel({ y, band, target, inK, outK, wK, u, dt }: { y: number | null; band?: ReturnType<typeof yieldBand>; target: number; inK: number; outK: number; wK: number; u: ReturnType<typeof unaccounted>; dt: number }) {
  const total = Math.max(inK, outK + wK, 1);
  const seg = (v: number) => `${Math.max(0, (v / total) * 100)}%`;
  const gap = y !== null ? Math.round((y - target) * 10) / 10 : null;
  return (
    <div className="card overflow-hidden">
      <div className="relative flex flex-col items-center px-5 pb-4 pt-5">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-brand-soft/70 to-transparent" />
        <div className="eyebrow relative mb-1 text-brand">Live yield</div>
        <div className="relative"><YieldGauge value={y} target={target} band={band} /></div>
        {band && gap !== null && (
          <Badge tone={band === 'GREEN' ? 'ok' : band === 'AMBER' ? 'warn' : 'bad'} dot className="relative mt-3">
            {BAND_LABEL[band]} · {gap > 0 ? '+' : gap < 0 ? '−' : '±'}{Math.abs(gap).toFixed(1)} pts
          </Badge>
        )}
      </div>
      <div className="space-y-3 border-t border-line px-5 py-4">
        <div className="eyebrow">Mass balance</div>
        <div className="flex h-3 overflow-hidden rounded-full bg-ink/[0.06]" aria-hidden="true">
          <div className="bg-brand transition-all duration-500" style={{ width: seg(outK) }} />
          <div className="bg-accent transition-all duration-500" style={{ width: seg(wK) }} />
          <div className={cn('transition-all duration-500', u.exceeds ? 'bg-bad' : 'bg-warn/70')} style={{ width: seg(Math.max(0, u.kg)) }} />
        </div>
        <dl className="grid gap-1.5 text-[13px]">
          <Row label="Input" value={formatKg(inK)} />
          <Row label="Output" value={formatKg(outK)} dot="bg-brand" />
          <Row label="Waste" value={formatKg(wK)} dot="bg-accent" />
          <div className="flex items-center justify-between">
            <dt className="flex items-center gap-2 text-muted"><span className={cn('size-2 rounded-full', u.exceeds ? 'bg-bad' : 'bg-warn/70')} />Unaccounted</dt>
            <dd data-testid="unaccounted" className={cn('num font-semibold', u.exceeds || u.remarkRequired ? 'text-bad' : 'text-ink')}>
              {formatKg(u.kg)}{u.kg !== 0 && ` (${formatPct(u.pct)})`}
            </dd>
          </div>
          <Row label="Downtime" value={`${dt} min`} />
        </dl>
        {u.exceeds && <p className="rounded-lg bg-bad-soft px-3 py-2 text-[12.5px] font-medium text-bad">Output and waste exceed input</p>}
      </div>
    </div>
  );
}

const Row = ({ label, value, dot }: { label: string; value: string; dot?: string }) => (
  <div className="flex items-center justify-between">
    <dt className="flex items-center gap-2 text-muted">{dot && <span className={cn('size-2 rounded-full', dot)} />}{label}</dt>
    <dd className="num font-semibold text-ink">{value}</dd>
  </div>
);

function SavedCard({ log, machineName, target, onAnother }: { log: ShiftLog; machineName: string; target: number; onAnother: () => void }) {
  const { data: lot } = useApi(() => (log.lotId ? api.production.lot(log.lotId) : Promise.resolve(undefined)), [log.lotId]);
  const band = yieldBand(log.yieldPct, target);
  return (
    <div className="mx-auto max-w-xl animate-enter pt-6">
      <div className="card overflow-hidden text-center">
        <div className="brand-gradient px-6 py-8 text-white">
          <CheckCircle2 className="mx-auto size-12" />
          <h1 className="mt-3 font-display text-[24px] font-bold">Shift log saved</h1>
          <p className="mt-1 text-[14px] opacity-85">{machineName} · {formatDate(log.date)} · Shift {log.shift}</p>
        </div>
        <div className="grid grid-cols-2 divide-x divide-line border-b border-line">
          <div className="p-5">
            <div className="eyebrow">Yield</div>
            <div className={cn('num font-display text-[28px] font-extrabold', BAND_TEXT[band])}>{formatPct(log.yieldPct)}</div>
            <div className="text-[12.5px] text-muted">target {targetText(target)}</div>
          </div>
          <div className="p-5">
            <div className="eyebrow">New lot · QC pending</div>
            <div className="num mt-1 font-mono text-[15px] font-semibold text-ink">{lot?.lotNo ?? '…'}</div>
            <div className="text-[12.5px] text-muted">{formatKg(log.output.kg)}</div>
          </div>
        </div>
        <div className="grid gap-3 p-5 sm:grid-cols-2">
          <MobileActionButton label="Log another shift" icon={<Factory />} onClick={onAnother} />
          <Link to={`/production/shift-logs/${log.id}`} className="flex min-h-14 items-center justify-center rounded-2xl border border-line-strong bg-surface text-[16px] font-semibold text-ink shadow-[var(--shadow-card)] hover:bg-canvas">
            View shift log
          </Link>
        </div>
      </div>
    </div>
  );
}

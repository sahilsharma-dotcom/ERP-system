import { useMemo, type Dispatch, type SetStateAction } from 'react';
import { AlertTriangle, Boxes, PackageCheck, Plus, Ruler, Trash2 } from 'lucide-react';
import { api, useApi } from '@/api';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { formatINR, formatNumber, formatPct } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { BagSpec, Grade, Item } from '@/types';
import { salesApi } from '../api';
import { discountPctVsList, lineAmount, netRate } from '../quotes.logic';
import type { SalesLineInput } from '../lines';

export interface EditorLine {
  key: string;
  itemId: string;
  gradeId: string;
  qty: string;
  rate: string;
  /** undefined = not looked up yet, null = no list rate (manual). */
  listRate?: number | null;
  discountPct: string;
  bagSpec?: Partial<BagSpec>;
}

let seq = 0;
export const blankLine = (): EditorLine => ({ key: `ln${++seq}`, itemId: '', gradeId: '', qty: '', rate: '', discountPct: '' });

export const fromSalesLine = (l: { itemId: string; gradeId?: string; qty: number; rate: number; listRate?: number; discountPct?: number; bagSpec?: BagSpec }): EditorLine => ({
  key: `ln${++seq}`, itemId: l.itemId, gradeId: l.gradeId ?? '', qty: String(l.qty), rate: String(l.rate),
  listRate: l.listRate ?? null, discountPct: l.discountPct ? String(l.discountPct) : '', bagSpec: l.bagSpec,
});

export const toLineInput = (l: EditorLine): SalesLineInput => ({
  itemId: l.itemId, gradeId: l.gradeId || undefined, qty: Number(l.qty), rate: Number(l.rate),
  listRate: l.listRate === undefined ? undefined : l.listRate, discountPct: Number(l.discountPct) || 0,
  bagSpec: l.bagSpec,
});

export function useSalesCatalogue() {
  const items = useApi(() => api.masters.items({ sellable: true }), []);
  const grades = useApi(() => api.masters.grades(), []);
  const stock = useApi(() => salesApi.fgStock(), []);
  return useMemo(() => {
    const itemMap = new Map<string, Item>((items.data ?? []).map((i) => [i.id, i]));
    const gradesBy = new Map<string, Grade[]>();
    for (const g of grades.data ?? []) gradesBy.set(g.itemId, [...(gradesBy.get(g.itemId) ?? []), g]);
    const stockFor = (itemId: string, gradeId?: string) =>
      (stock.data ?? []).filter((s) => s.itemId === itemId && (!gradeId || s.gradeId === gradeId)).reduce((a, s) => a + s.qty, 0);
    // FG first, then the rest, alphabetically
    const list = [...(items.data ?? [])].sort((a, b) => (a.category === 'FG' ? 0 : 1) - (b.category === 'FG' ? 0 : 1) || a.name.localeCompare(b.name));
    return { items: list, itemMap, gradesBy, stockFor, loading: items.loading || grades.loading };
  }, [items.data, items.loading, grades.data, grades.loading, stock.data]);
}

/** Editable sales lines with price-list pre-fill, discount, amount, stock hint and the MTO bag-spec sub-form. */
export function LinesEditor({ lines, onChange, date, thresholdPct, errorField }: {
  lines: EditorLine[]; onChange: Dispatch<SetStateAction<EditorLine[]>>; date: string; thresholdPct?: number; errorField?: string;
}) {
  const cat = useSalesCatalogue();

  const patch = (key: string, p: Partial<EditorLine>) => onChange((ls) => ls.map((l) => (l.key === key ? { ...l, ...p } : l)));

  /** Rate pre-filled from the price list (editable). Applied only if the line still has the same item / grade. */
  const prefill = async (key: string, itemId: string, gradeId: string) => {
    if (!itemId) return;
    const rate = await salesApi.priceFor(itemId, gradeId || undefined, date);
    onChange((ls) => ls.map((l) => (l.key === key && l.itemId === itemId && l.gradeId === gradeId ? { ...l, listRate: rate, rate: rate === null ? '' : String(rate) } : l)));
  };

  const setItem = (l: EditorLine, itemId: string) => {
    const item = cat.itemMap.get(itemId);
    const grades = cat.gradesBy.get(itemId) ?? [];
    patch(l.key, { itemId, gradeId: '', rate: '', listRate: undefined, bagSpec: item?.mto ? (l.bagSpec ?? { laminated: false, printColours: 1 }) : undefined });
    if (itemId && grades.length === 0) void prefill(l.key, itemId, '');
  };
  const setGrade = (l: EditorLine, gradeId: string) => {
    patch(l.key, { gradeId });
    void prefill(l.key, l.itemId, gradeId);
  };

  return (
    <div className="flex flex-col gap-3">
      {lines.map((l, i) => {
        const n = i + 1;
        const item = cat.itemMap.get(l.itemId);
        const grades = cat.gradesBy.get(l.itemId) ?? [];
        const qty = Number(l.qty) || 0;
        const rate = Number(l.rate) || 0;
        const disc = Number(l.discountPct) || 0;
        const amount = lineAmount({ qty, rate, discountPct: disc });
        const offered = netRate(rate, disc);
        const below = l.listRate ? discountPctVsList(l.listRate, offered) : 0;
        const over = thresholdPct !== undefined && !!l.listRate && below > thresholdPct;
        const stock = l.itemId ? cat.stockFor(l.itemId, l.gradeId || undefined) : 0;
        const bad = (f: string) => errorField === `lines.${i}.${f}`;
        return (
          <div key={l.key} data-testid={`line-${n}`} className={cn('rounded-2xl border bg-surface p-4 transition-colors', over ? 'border-warn/40 bg-warn-soft/20' : 'border-line')}>
            <div className="flex items-start gap-3">
              <span className="num mt-7 grid size-7 shrink-0 place-items-center rounded-lg bg-brand-soft text-[12px] font-bold text-brand">{n}</span>
              <div className="grid min-w-0 flex-1 grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`${l.key}-item`}>Item {n}</Label>
                <Select id={`${l.key}-item`} value={l.itemId} onChange={(e) => setItem(l, e.target.value)} placeholder="Select item" aria-invalid={bad('itemId') || undefined}
                  options={cat.items.map((x) => ({ value: x.id, label: `${x.name}${x.mto ? ' · MTO' : ''}` }))} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`${l.key}-grade`}>Grade {n}</Label>
                <Select id={`${l.key}-grade`} value={l.gradeId} disabled={grades.length === 0} onChange={(e) => setGrade(l, e.target.value)}
                  placeholder={grades.length ? 'Select grade' : '—'} options={grades.map((g) => ({ value: g.id, label: g.name }))} />
              </div>
              </div>
              <Button variant="ghost" size="icon" aria-label={`Remove line ${n}`} onClick={() => onChange((ls) => ls.filter((x) => x.key !== l.key))} disabled={lines.length === 1} className="mt-6 shrink-0 text-muted hover:text-bad">
                <Trash2 />
              </Button>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:ml-10 sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,0.7fr)_minmax(0,1.2fr)]">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`${l.key}-qty`}>Qty {n}</Label>
                <Input id={`${l.key}-qty`} inputMode="decimal" value={l.qty} onChange={(e) => patch(l.key, { qty: e.target.value })} trailing={item?.uom ?? ''} className="num text-right" aria-invalid={bad('qty') || undefined} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`${l.key}-rate`}>Rate {n}</Label>
                <Input id={`${l.key}-rate`} inputMode="decimal" value={l.rate} onChange={(e) => patch(l.key, { rate: e.target.value })} leading={<span className="text-[13px]">₹</span>} className="num text-right" aria-invalid={bad('rate') || undefined} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`${l.key}-disc`}>Disc % {n}</Label>
                <Input id={`${l.key}-disc`} inputMode="decimal" value={l.discountPct} onChange={(e) => patch(l.key, { discountPct: e.target.value })} placeholder="0" className="num text-right" />
              </div>
              <div className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-ink-2">Amount</span>
                <div data-testid={`amount-${n}`} className="num flex h-10 items-center justify-end rounded-xl bg-canvas px-3 text-[14px] font-semibold text-ink">{formatINR(amount)}</div>
              </div>
            </div>

            {l.itemId && (
              <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] sm:ml-10">
                {l.listRate === null ? (
                  <span className="inline-flex items-center gap-1 font-medium text-warn"><AlertTriangle className="size-3.5" />No list rate on {date.split('-').reverse().join('-')} — enter a rate manually</span>
                ) : l.listRate ? (
                  <span className="text-muted">List <span className="num font-semibold text-ink-2">{formatINR(l.listRate)}</span>{offered !== l.listRate && rate > 0 && <> · net <span className="num font-semibold text-ink-2">{formatINR(offered)}</span></>}</span>
                ) : null}
                {below > 0 && (
                  <span className={cn('num rounded-md px-1.5 py-px font-semibold', over ? 'bg-warn-soft text-warn' : 'bg-ink/[0.05] text-ink-2')}>
                    {formatPct(below, 2)} below list{over ? ' · needs PH approval' : ''}
                  </span>
                )}
                {item && !item.mto && (
                  <span className={cn('inline-flex items-center gap-1', stock >= qty && qty > 0 ? 'text-ok' : 'text-muted')}>
                    <PackageCheck className="size-3.5" />{formatNumber(stock)} {item.uom} free in FG Godown
                  </span>
                )}
                {item?.mto && <span className="inline-flex items-center gap-1 text-violet"><Boxes className="size-3.5" />Made to order — bag spec required</span>}
              </div>
            )}

            {item?.mto && <BagSpecFields n={n} spec={l.bagSpec ?? {}} onChange={(bagSpec) => patch(l.key, { bagSpec })} errorField={errorField?.startsWith(`lines.${i}.bagSpec`) ? errorField.split('.').pop() : undefined} />}
          </div>
        );
      })}
      <Button variant="soft" className="self-start" onClick={() => onChange((ls) => [...ls, blankLine()])}><Plus /> Add line</Button>
    </div>
  );
}

function BagSpecFields({ n, spec, onChange, errorField }: { n: number; spec: Partial<BagSpec>; onChange: (s: Partial<BagSpec>) => void; errorField?: string }) {
  const num = (k: keyof BagSpec, label: string, suffix?: string) => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`bs-${n}-${k}`}>{label}</Label>
      <Input id={`bs-${n}-${k}`} required inputMode="numeric" value={spec[k] === undefined ? '' : String(spec[k])} trailing={suffix}
        aria-invalid={errorField === k || undefined} className="num text-right"
        onChange={(e) => onChange({ ...spec, [k]: e.target.value === '' ? undefined : Number(e.target.value) })} />
    </div>
  );
  return (
    <fieldset data-testid={`bag-spec-${n}`} className="mt-3 rounded-xl sm:ml-10 border border-violet/20 bg-violet-soft/40 p-3">
      <legend className="flex items-center gap-1.5 px-1 text-[12px] font-semibold uppercase tracking-[0.06em] text-violet"><Ruler className="size-3.5" /> Bag spec · line {n}</legend>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {num('widthMm', 'Width', 'mm')}
        {num('lengthMm', 'Length', 'mm')}
        {num('gsm', 'GSM')}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`bs-${n}-colour`}>Colour</Label>
          <Input id={`bs-${n}-colour`} required value={spec.colour ?? ''} aria-invalid={errorField === 'colour' || undefined} onChange={(e) => onChange({ ...spec, colour: e.target.value })} />
        </div>
        <label className="flex h-10 items-center gap-2 self-end text-[13px] font-medium text-ink-2">
          <input type="checkbox" checked={!!spec.laminated} onChange={(e) => onChange({ ...spec, laminated: e.target.checked })} className="size-4 accent-[var(--primary)]" />
          Laminated
        </label>
        {num('printColours', 'Print colours')}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`bs-${n}-artworkRef`}>Artwork ref</Label>
          <Input id={`bs-${n}-artworkRef`} required value={spec.artworkRef ?? ''} aria-invalid={errorField === 'artworkRef' || undefined} onChange={(e) => onChange({ ...spec, artworkRef: e.target.value })} />
        </div>
      </div>
    </fieldset>
  );
}

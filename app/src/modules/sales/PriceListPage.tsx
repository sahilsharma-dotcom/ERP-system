import { useMemo, useState } from 'react';
import { CalendarClock, History, Plus, Tag, TrendingDown, TrendingUp } from 'lucide-react';
import { api, useAction, useApi } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { EmptyState } from '@/components/EmptyState';
import { Field } from '@/components/FormField';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge, Skeleton } from '@/components/ui/misc';
import { formatDate, formatINR, formatPct } from '@/lib/format';
import { today } from '@/lib/time';
import { notify } from '@/lib/notify';
import { cn } from '@/lib/utils';
import type { Item } from '@/types';
import { salesApi } from './api';
import type { PriceRow } from './customers.service';
import { useSalesCatalogue } from './components/LinesEditor';

/** S-70 AC2: price list per plant — item, grade, UOM, list rate and effective-from. */
export function PriceListPage() {
  const list = useApi(() => salesApi.priceList(), []);
  const items = useApi(() => api.masters.items({ sellable: true }), []);
  const grades = useApi(() => api.masters.grades(), []);
  const [open, setOpen] = useState(false);
  const itemMap = useMemo(() => new Map((items.data ?? []).map((i) => [i.id, i])), [items.data]);
  const gradeName = useMemo(() => new Map((grades.data ?? []).map((g) => [g.id, g.name])), [grades.data]);

  const groups = useMemo(() => {
    const m = new Map<string, PriceRow[]>();
    for (const r of list.data ?? []) m.set(r.itemId, [...(m.get(r.itemId) ?? []), r]);
    return [...m.entries()];
  }, [list.data]);

  return (
    <div data-testid="page-price-list" className="flex flex-col gap-6">
      <PageHeader eyebrow="Masters · Sales" title="Price list" subtitle="List rates by item and grade. Quotes pre-fill from the rate effective on the quote date."
        actions={<Button onClick={() => setOpen(true)}><Plus /> New rate</Button>} />

      {list.loading ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{[0, 1].map((i) => <Skeleton key={i} className="h-48 rounded-2xl" />)}</div>
      ) : groups.length === 0 ? (
        <div className="card"><EmptyState icon={<Tag />} title="No rates yet" message="Add a list rate to start quoting." /></div>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          {groups.map(([itemId, rows]) => (
            <PriceCard key={itemId} item={itemMap.get(itemId)} rows={rows} gradeName={(g) => (g ? gradeName.get(g) ?? g : 'All grades')} />
          ))}
        </div>
      )}
      {open && <PriceDialog onClose={() => setOpen(false)} />}
    </div>
  );
}

function PriceCard({ item, rows, gradeName }: { item?: Item; rows: PriceRow[]; gradeName: (g?: string) => string }) {
  return (
    <section className="card overflow-hidden">
      <header className="flex items-center justify-between gap-3 border-b border-line bg-gradient-to-r from-brand-soft/70 to-surface px-5 py-3.5">
        <div className="flex items-center gap-3">
          <span className="grid size-9 place-items-center rounded-xl bg-surface text-brand shadow-[var(--shadow-card)]"><Tag className="size-4" /></span>
          <div>
            <h3 className="font-display text-[15px] font-bold text-ink">{item?.name ?? rows[0].itemId}</h3>
            <p className="text-[12px] text-muted">{item?.code} · HSN {item?.hsn} · GST {item?.gstRate}%</p>
          </div>
        </div>
        <Badge tone="brand">{rows.filter((r) => r.current).length} active</Badge>
      </header>
      <table className="w-full border-collapse text-[13.5px]">
        <thead>
          <tr className="border-b border-line text-left text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
            <th className="px-5 py-2">Grade</th><th className="px-3 py-2">UOM</th><th className="px-3 py-2 text-right">List rate</th><th className="px-3 py-2">Effective from</th><th className="px-5 py-2 text-right">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const prev = rows[i + 1] && (rows[i + 1].gradeId ?? '') === (r.gradeId ?? '') ? rows[i + 1] : undefined;
            const change = prev ? ((r.rate - prev.rate) / prev.rate) * 100 : undefined;
            return (
              <tr key={r.id} data-testid="price-row" className={cn('border-b border-line/70 last:border-0', !r.current && !r.upcoming && 'text-muted')}>
                <td className="px-5 py-2.5 font-medium text-ink-2">{gradeName(r.gradeId)}</td>
                <td className="px-3 py-2.5">{r.uom}</td>
                <td className="num px-3 py-2.5 text-right">
                  <span className={cn(r.current ? 'font-bold text-ink' : '')}>{formatINR(r.rate)}</span>
                  {change !== undefined && change !== 0 && (
                    <span className={cn('ml-2 inline-flex items-center gap-0.5 text-[11.5px] font-semibold', change > 0 ? 'text-ok' : 'text-bad')}>
                      {change > 0 ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />}{formatPct(Math.abs(change), 1)}
                    </span>
                  )}
                </td>
                <td className="num px-3 py-2.5">{formatDate(r.effectiveFrom)}</td>
                <td className="px-5 py-2.5 text-right">
                  {r.current ? <Badge tone="ok" dot>Current</Badge> : r.upcoming ? <Badge tone="info"><CalendarClock className="size-3" />Upcoming</Badge> : <Badge tone="neutral"><History className="size-3" />Superseded</Badge>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function PriceDialog({ onClose }: { onClose: () => void }) {
  const cat = useSalesCatalogue();
  const [itemId, setItemId] = useState('');
  const [gradeId, setGradeId] = useState('');
  const [rate, setRate] = useState('');
  const [from, setFrom] = useState(today());
  const item = cat.itemMap.get(itemId);
  const grades = cat.gradesBy.get(itemId) ?? [];
  const save = useAction(salesApi.addPrice);

  const submit = async () => {
    const r = await save.run({ itemId, gradeId: gradeId || undefined, uom: item?.uom ?? 'kg', rate: Number(rate), effectiveFrom: from });
    if (r) {
      notify.success('Rate saved', `${item?.name} · ${formatINR(r.rate)} from ${formatDate(r.effectiveFrom)}`);
      onClose();
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm" title="New list rate" description="A new rate supersedes the old one from its effective date."
        footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={save.pending} disabled={!itemId || !rate} onClick={() => void submit()}>Save rate</Button></>}>
        <div className="flex flex-col gap-3">
          <Field label="Item" htmlFor="pl-item" required>
            <Select id="pl-item" value={itemId} onChange={(e) => { setItemId(e.target.value); setGradeId(''); }} placeholder="Select item" options={cat.items.map((i) => ({ value: i.id, label: i.name }))} />
          </Field>
          <Field label="Grade" htmlFor="pl-grade">
            <Select id="pl-grade" value={gradeId} disabled={!grades.length} onChange={(e) => setGradeId(e.target.value)} placeholder={grades.length ? 'All grades' : '—'} options={grades.map((g) => ({ value: g.id, label: g.name }))} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={`List rate (₹/${item?.uom ?? 'unit'})`} htmlFor="pl-rate" required>
              <Input id="pl-rate" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} className="num text-right" />
            </Field>
            <Field label="Effective from" htmlFor="pl-from" required>
              <Input id="pl-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </Field>
          </div>
          {save.error && <p role="alert" className="text-[13px] font-medium text-bad">{save.error.message}</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}

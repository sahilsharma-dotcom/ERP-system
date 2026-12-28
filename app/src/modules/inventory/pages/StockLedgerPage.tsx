import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowDownLeft, ArrowUpRight, BookOpenText, CalendarRange, Scale, Sigma } from 'lucide-react';
import { api, useApi } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { EmptyState, ErrorState } from '@/components/EmptyState';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { Input, Label } from '@/components/ui/input';
import { Badge, Skeleton, type Tone } from '@/components/ui/misc';
import { downloadCsv } from '@/components/DataTable';
import { Button } from '@/components/ui/button';
import { formatDate, formatNumber, formatTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { REF_LABELS } from '../docLinks';
import type { RefType } from '@/types';

const REF_TONES: Record<RefType, Tone> = {
  GRN: 'info', SHIFT_LOG: 'violet', QC: 'warn', ZT: 'brand', MI: 'neutral', DISPATCH: 'ok', SCRAP_SALE: 'ok', OPENING: 'neutral', ADJUSTMENT: 'bad',
};

const n = (v: number) => formatNumber(v, Number.isInteger(v) ? 0 : 2);

function Stat({ label, value, uom, icon, tone }: { label: string; value: number; uom: string; icon: React.ReactNode; tone: string }) {
  return (
    <div className="card flex items-center gap-3 p-4">
      <div className={cn('grid size-10 shrink-0 place-items-center rounded-xl [&_svg]:size-[18px]', tone)}>{icon}</div>
      <div className="min-w-0">
        <p className="text-[12.5px] font-medium text-muted">{label}</p>
        <p className="num font-display text-[22px] font-bold leading-tight text-ink">
          {n(value)} <span className="text-[13px] font-medium text-muted">{uom}</span>
        </p>
      </div>
    </div>
  );
}

export function StockLedgerPage() {
  const params = useParams<{ itemId?: string }>();
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const items = useApi(() => api.inventory.ledgerItems(), []);
  const zones = useApi(() => api.masters.zones(), []);
  const [zoneId, setZoneId] = useState(search.get('zone') ?? '');
  const [gradeId, setGradeId] = useState(search.get('grade') ?? '');
  const [from, setFrom] = useState(search.get('from') ?? '');
  const [to, setTo] = useState(search.get('to') ?? '');
  const itemId = params.itemId ?? items.data?.find((i) => i.movements > 0)?.itemId ?? '';
  const grades = useApi(() => (itemId ? api.masters.grades(itemId) : Promise.resolve([])), [itemId]);
  const ledger = useApi(() => (itemId ? api.inventory.ledger({ itemId, zoneId, gradeId, from, to }) : Promise.resolve(undefined)), [itemId, zoneId, gradeId, from, to]);
  const l = ledger.data;

  const itemOptions = useMemo(
    () => (items.data ?? []).map((i) => ({ value: i.itemId, label: `${i.name} · ${i.code}${i.movements ? ` (${i.movements})` : ''}` })),
    [items.data],
  );

  const pickItem = (id: string) => {
    setGradeId('');
    navigate(`/inventory/ledger/${id}`);
  };

  const exportCsv = () => {
    if (!l) return;
    downloadCsv(`ledger-${l.itemCode}`, ['Date', 'Time', 'Document type', 'Document no.', 'Zone', 'Grade', 'Lot', 'In', 'Out', 'Balance'],
      l.rows.map((r) => [formatDate(r.at), formatTime(r.at), REF_LABELS[r.refType], r.refNo ?? r.refId, r.zoneName, r.gradeName ?? '', r.lotNo ?? '', r.inQty || '', r.outQty || '', r.balance]));
  };

  const hasRange = !!(from || to);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Inventory"
        title="Stock ledger"
        subtitle={l ? `${l.itemName} · ${l.itemCode} — every movement and the document behind it` : 'Every movement and the document behind it'}
        breadcrumbs={[{ label: 'Stock by zone', to: '/inventory' }, { label: 'Ledger' }]}
        actions={<Button variant="secondary" onClick={exportCsv} disabled={!l?.rows.length}>Export CSV</Button>}
      />

      <Card className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2 xl:grid-cols-6">
        <div className="flex flex-col gap-1.5 xl:col-span-2">
          <Label htmlFor="ledger-item">Item</Label>
          <Select id="ledger-item" aria-label="Item" value={itemId} onChange={(e) => pickItem(e.target.value)} options={itemOptions} placeholder={itemOptions.length ? undefined : 'Loading…'} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ledger-zone">Zone</Label>
          <Select id="ledger-zone" aria-label="Zone" value={zoneId} onChange={(e) => setZoneId(e.target.value)} placeholder="All zones"
            options={(zones.data ?? []).map((z) => ({ value: z.id, label: z.name }))} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ledger-grade">Grade</Label>
          <Select id="ledger-grade" aria-label="Grade" value={gradeId} onChange={(e) => setGradeId(e.target.value)} placeholder="All grades" disabled={!grades.data?.length}
            options={(grades.data ?? []).map((g) => ({ value: g.id, label: g.name }))} />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5 xl:col-span-2">
          <Label>Date range</Label>
          <div className="flex items-center gap-2">
            <Input type="date" className="min-w-0" aria-label="From date" value={from} onChange={(e) => setFrom(e.target.value)} />
            <Input type="date" className="min-w-0" aria-label="To date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
        </div>
      </Card>

      {ledger.error && <ErrorState message={ledger.error.message} onRetry={ledger.reload} />}

      {l ? (
        <>
          <section className="grid grid-cols-2 gap-4 lg:grid-cols-4" aria-label="Ledger summary">
            <Stat label={hasRange && from ? `Opening · ${formatDate(from)}` : 'Opening'} value={l.opening} uom={l.uom} icon={<CalendarRange />} tone="bg-ink/[0.05] text-ink-2" />
            <Stat label="Total in" value={l.totalIn} uom={l.uom} icon={<ArrowDownLeft />} tone="bg-ok-soft text-ok" />
            <Stat label="Total out" value={l.totalOut} uom={l.uom} icon={<ArrowUpRight />} tone="bg-bad-soft text-bad" />
            <Stat label={hasRange && to ? `Closing · ${formatDate(to)}` : 'Closing'} value={l.closing} uom={l.uom} icon={<Scale />} tone="bg-brand-soft text-brand" />
          </section>

          <Card className="overflow-hidden">
            <div className="scrollbar-thin overflow-x-auto">
              <table className="w-full border-collapse text-[13.5px]">
                <thead>
                  <tr className="border-b border-line bg-canvas/60 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted">
                    <th scope="col" className="px-4 py-2.5 text-left">Date</th>
                    <th scope="col" className="px-4 py-2.5 text-left">Document</th>
                    <th scope="col" className="px-4 py-2.5 text-left">Zone</th>
                    <th scope="col" className="px-4 py-2.5 text-left">Grade / lot</th>
                    <th scope="col" className="px-4 py-2.5 text-right">In</th>
                    <th scope="col" className="px-4 py-2.5 text-right">Out</th>
                    <th scope="col" className="px-4 py-2.5 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody>
                  <tr data-testid="ledger-opening" className="border-b border-line/70 bg-canvas/40">
                    <td className="px-4 py-2.5 text-muted" colSpan={6}>
                      <span className="inline-flex items-center gap-2 font-medium text-ink-2"><Sigma className="size-3.5" /> Opening balance{from ? ` as of ${formatDate(from)}` : ''}</span>
                    </td>
                    <td className="num px-4 py-2.5 text-right font-semibold text-ink">{n(l.opening)}</td>
                  </tr>
                  {l.rows.map((r) => (
                    <tr key={r.id} className="border-b border-line/70 transition-colors hover:bg-brand-soft/40">
                      <td className="whitespace-nowrap px-4 py-3">
                        <p className="num text-ink-2">{formatDate(r.at)}</p>
                        <p className="num text-[11.5px] text-faint">{formatTime(r.at)}</p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone={REF_TONES[r.refType]}>{REF_LABELS[r.refType]}</Badge>
                          {r.href ? (
                            <Link to={r.href} className="num font-medium text-brand hover:underline">{r.refNo ?? r.refId}</Link>
                          ) : (
                            <span className="num text-ink-2">{r.refNo ?? r.refId}</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-ink-2">{r.zoneName}</td>
                      <td className="px-4 py-3">
                        <p className="text-ink-2">{r.gradeName ?? '—'}</p>
                        {r.lotNo && <p className="num text-[11.5px] text-faint">{r.lotNo}</p>}
                      </td>
                      <td className="num px-4 py-3 text-right font-medium text-ok">{r.inQty ? `+${n(r.inQty)}` : ''}</td>
                      <td className="num px-4 py-3 text-right font-medium text-bad">{r.outQty ? `−${n(r.outQty)}` : ''}</td>
                      <td data-testid="ledger-balance" className="num px-4 py-3 text-right font-semibold text-ink">{n(r.balance)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr data-testid="ledger-closing" className="border-t border-line-strong bg-canvas/60 font-semibold text-ink">
                    <td className="px-4 py-3" colSpan={4}>Closing balance{to ? ` as of ${formatDate(to)}` : ''} <span className="ml-1 font-normal text-muted">({l.uom})</span></td>
                    <td className="num px-4 py-3 text-right text-ok">+{n(l.totalIn)}</td>
                    <td className="num px-4 py-3 text-right text-bad">−{n(l.totalOut)}</td>
                    <td className="num px-4 py-3 text-right">{n(l.closing)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            {l.rows.length === 0 && <EmptyState icon={<BookOpenText />} message="No movements for this filter" className="border-0" />}
          </Card>
        </>
      ) : ledger.loading || items.loading ? (
        <Skeleton className="h-64 rounded-2xl" />
      ) : (
        <Card><EmptyState icon={<BookOpenText />} title="Pick an item" message="Choose an item to see its movements and running balance." /></Card>
      )}
    </div>
  );
}

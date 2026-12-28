import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpenText, CircleCheck, Siren, TrendingDown, TriangleAlert } from 'lucide-react';
import { api, useApi } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { DataTable, type Column } from '@/components/DataTable';
import { StatusChip } from '@/components/StatusChip';
import { ErrorState } from '@/components/EmptyState';
import { Badge } from '@/components/ui/misc';
import { Switch } from '@/components/ui/misc';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { LowStockRow } from '../api';

const GAUGE_MAX = 10;
const BAND_LABEL = { RED: 'Critical', AMBER: 'Low', OK: 'OK' } as const;
const bandText = { RED: 'text-bad', AMBER: 'text-warn', OK: 'text-ok' } as const;
const bandBar = { RED: 'bg-bad', AMBER: 'bg-warn', OK: 'bg-ok' } as const;

const qty = (v: number, uom: string) => `${formatNumber(v, Number.isInteger(v) ? 0 : 1)} ${uom}`;
export const coverText = (d: number) => (Number.isFinite(d) ? d.toFixed(1) : '∞');

/** Days-of-cover gauge with the 2-day and 5-day thresholds marked. */
function CoverGauge({ row }: { row: LowStockRow }) {
  const pct = Number.isFinite(row.daysOfCover) ? Math.min(100, (row.daysOfCover / GAUGE_MAX) * 100) : 100;
  return (
    <div className="flex min-w-[180px] items-center gap-3">
      <span data-testid="cover-days" className={cn('num w-12 shrink-0 text-right font-display text-[17px] font-bold', bandText[row.band])}>{coverText(row.daysOfCover)}</span>
      <div className="relative h-2 flex-1 rounded-full bg-ink/[0.06]">
        <div className={cn('absolute inset-y-0 left-0 rounded-full transition-[width] duration-700', bandBar[row.band])} style={{ width: `${Math.max(pct, 2)}%` }} />
        <span className="absolute -top-1 h-4 w-px bg-bad/50" style={{ left: `${(2 / GAUGE_MAX) * 100}%` }} aria-hidden />
        <span className="absolute -top-1 h-4 w-px bg-warn/50" style={{ left: `${(5 / GAUGE_MAX) * 100}%` }} aria-hidden />
      </div>
      <span className="text-[11.5px] text-faint">days</span>
    </div>
  );
}

function SummaryTile({ label, count, hint, icon, tone }: { label: string; count: number; hint: string; icon: React.ReactNode; tone: 'bad' | 'warn' | 'info' | 'ok' }) {
  const t = { bad: 'bg-bad-soft text-bad', warn: 'bg-warn-soft text-warn', info: 'bg-info-soft text-info', ok: 'bg-ok-soft text-ok' }[tone];
  return (
    <div className="card flex items-center gap-4 p-4">
      <div className={cn('grid size-11 place-items-center rounded-xl [&_svg]:size-5', t)}>{icon}</div>
      <div>
        <p className="num font-display text-[26px] font-bold leading-none text-ink">{count}</p>
        <p className="mt-1 text-[13px] font-medium text-ink-2">{label}</p>
        <p className="text-[12px] text-muted">{hint}</p>
      </div>
    </div>
  );
}

export function LowStockPage() {
  const [showAll, setShowAll] = useState(false);
  const all = useApi(() => api.inventory.lowStock({ includeAll: true }), []);
  const rows = useMemo(() => (all.data ?? []).filter((r) => showAll || r.band !== 'OK' || r.flags.length > 0), [all.data, showAll]);
  const counts = useMemo(() => {
    const d = all.data ?? [];
    return { red: d.filter((r) => r.band === 'RED').length, amber: d.filter((r) => r.band === 'AMBER').length, below: d.filter((r) => r.flags.includes('BELOW_MIN')).length, ok: d.filter((r) => r.band === 'OK' && !r.flags.length).length };
  }, [all.data]);

  const columns = useMemo<Column<LowStockRow>[]>(() => [
    { key: 'item', header: 'Item', accessor: (r) => r.label, sortable: false, cell: (r) => (
      <div className="flex items-center gap-3">
        <span className={cn('h-9 w-1 shrink-0 rounded-full', bandBar[r.band])} aria-hidden />
        <div className="min-w-0">
          <p className="truncate font-medium text-ink">{r.label}</p>
          <p className="text-[11.5px] text-faint">{r.category === 'CONSUMABLE' ? 'Consumable / spare' : r.category === 'RM' ? 'Raw material' : r.category}</p>
        </div>
      </div>
    ) },
    { key: 'stock', header: 'Stock', align: 'right', sortable: false, accessor: (r) => r.stock, cell: (r) => <span className="num font-semibold text-ink">{qty(r.stock, r.uom)}</span> },
    { key: 'cover', header: 'Days of cover', sortable: false, accessor: (r) => (Number.isFinite(r.daysOfCover) ? r.daysOfCover : 9999), csv: (r) => coverText(r.daysOfCover), cell: (r) => <CoverGauge row={r} /> },
    { key: 'min', header: 'Minimum', align: 'right', sortable: false, accessor: (r) => r.minStock, cell: (r) => <span className={cn('num', r.flags.includes('BELOW_MIN') ? 'font-semibold text-warn' : 'text-ink-2')}>{qty(r.minStock, r.uom)}</span> },
    { key: 'use', header: 'Daily use', align: 'right', sortable: false, accessor: (r) => r.dailyConsumption, cell: (r) => (
      <div className="flex flex-col items-end gap-0.5">
        <span className="num text-ink-2">{qty(r.dailyConsumption, r.uom)}</span>
        <span className="text-[11px] text-faint">{r.consumptionSource === 'SHIFT_LOGS' ? '7-day avg · shift logs' : 'Seeded estimate'}</span>
      </div>
    ) },
    { key: 'band', header: 'Status', sortable: false, accessor: (r) => r.band, cell: (r) => (
      <div className="flex flex-wrap items-center gap-1.5">
        <StatusChip status={r.band} label={BAND_LABEL[r.band]} />
        {r.flags.includes('BELOW_MIN') && <StatusChip status="BELOW_MIN" />}
      </div>
    ) },
    { key: 'go', header: '', sortable: false, csv: false, accessor: () => '', cell: (r) => (
      <Link to={`/inventory/ledger/${r.itemId}${r.gradeId ? `?grade=${r.gradeId}` : ''}`} aria-label={`Ledger for ${r.label}`} className="inline-flex items-center gap-1 text-[12.5px] font-medium text-brand hover:underline">
        <BookOpenText className="size-3.5" /> Ledger
      </Link>
    ) },
  ], []);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Inventory" title="Low-stock alerts" subtitle="Days of cover = current stock ÷ average daily consumption. Red below 2 days, amber below 5."
        breadcrumbs={[{ label: 'Stock by zone', to: '/inventory' }, { label: 'Low stock' }]}
        actions={<Switch checked={showAll} onCheckedChange={setShowAll} label="Show all tracked items" />} />

      {all.error && <ErrorState message={all.error.message} onRetry={all.reload} />}

      <section aria-label="Alert summary" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryTile label="Critical" hint="Under 2 days of cover" count={counts.red} icon={<Siren />} tone="bad" />
        <SummaryTile label="Running low" hint="2 – 5 days of cover" count={counts.amber} icon={<TriangleAlert />} tone="warn" />
        <SummaryTile label="Below minimum" hint="Stock under the item minimum" count={counts.below} icon={<TrendingDown />} tone="info" />
        <SummaryTile label="Healthy" hint="5+ days and above minimum" count={counts.ok} icon={<CircleCheck />} tone="ok" />
      </section>

      <DataTable data={rows} loading={all.loading && !all.data} columns={columns} rowKey={(r) => r.key} pageSize={20} searchable={false} csvName="low-stock"
        emptyIcon={<CircleCheck />} emptyMessage="All tracked materials have at least 5 days of cover."
        rowClassName={(r) => (r.band === 'RED' ? 'bg-bad-soft/35' : undefined)}
        toolbar={<Badge tone="neutral">Sorted by days of cover, lowest first</Badge>} />
    </div>
  );
}

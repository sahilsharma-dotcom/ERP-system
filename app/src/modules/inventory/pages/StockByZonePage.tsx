import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeftRight, BookOpenText, Boxes, Lock, PackageMinus, Recycle, TriangleAlert } from 'lucide-react';
import { api, useApi } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { DataTable, type Column } from '@/components/DataTable';
import { StatusChip } from '@/components/StatusChip';
import { ErrorState } from '@/components/EmptyState';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Segmented } from '@/components/ui/tabs';
import { Skeleton, Tooltip } from '@/components/ui/misc';
import { formatDate, formatMT, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { ZoneCard, zoneLook } from '../components/ZoneCard';
import type { ZoneStockRow } from '../api';

type GroupBy = 'item' | 'lot';

const qty = (n: number, uom: string) => (
  <span className="num">
    {formatNumber(n, Number.isInteger(n) ? 0 : 2)}
    <span className="ml-1 text-[11.5px] text-faint">{uom}</span>
  </span>
);

const SEGMENT_COLOURS = ['bg-brand', 'bg-info', 'bg-violet', 'bg-ok', 'bg-warn', 'bg-faint'];

export function StockByZonePage() {
  const navigate = useNavigate();
  const zones = useApi(() => api.inventory.zones(), []);
  const [picked, setPicked] = useState<string | undefined>();
  const [groupBy, setGroupBy] = useState<GroupBy>('item');
  const zoneId = picked ?? zones.data?.[0]?.zoneId;
  const zone = zones.data?.find((z) => z.zoneId === zoneId);
  const rows = useApi(() => (zoneId ? api.inventory.zoneStock({ zoneId, groupBy }) : Promise.resolve([] as ZoneStockRow[])), [zoneId, groupBy]);

  const totals = useMemo(() => {
    const z = zones.data ?? [];
    return { kg: z.reduce((s, x) => s + x.onHandKg, 0), held: z.reduce((s, x) => s + x.heldKg, 0), lines: z.reduce((s, x) => s + x.items, 0) };
  }, [zones.data]);

  const mix = useMemo(() => {
    const data = (rows.data ?? []).filter((r) => r.uom === 'kg' && r.onHand > 0);
    const byLine = new Map<string, { label: string; kg: number }>();
    for (const r of data) {
      const k = `${r.itemId}|${r.gradeId ?? ''}`;
      const cur = byLine.get(k) ?? { label: r.gradeName ? `${r.gradeName}` : r.itemName, kg: 0 };
      cur.kg += r.onHand;
      byLine.set(k, cur);
    }
    const all = [...byLine.values()].sort((a, b) => b.kg - a.kg);
    const total = all.reduce((s, x) => s + x.kg, 0);
    const top = all.slice(0, 5);
    const rest = all.slice(5).reduce((s, x) => s + x.kg, 0);
    if (rest > 0) top.push({ label: 'Other', kg: rest });
    return { total, parts: top };
  }, [rows.data]);

  const columns = useMemo<Column<ZoneStockRow>[]>(() => {
    const cols: Column<ZoneStockRow>[] = [
      {
        key: 'item', header: 'Item', accessor: (r) => r.itemName,
        cell: (r) => (
          <div className="flex items-center gap-2">
            {r.held && (
              <Tooltip content={`${formatNumber(r.heldQty)} ${r.uom} held (QC hold / awaiting QC)`}>
                <span className="grid size-6 place-items-center rounded-md bg-warn-soft text-warn"><Lock aria-label="Held stock" className="size-3.5" /></span>
              </Tooltip>
            )}
            <div className="min-w-0">
              <p className="truncate font-medium text-ink">{r.itemName}</p>
              <p className="text-[11.5px] text-faint">{r.itemCode}</p>
            </div>
          </div>
        ),
      },
      { key: 'grade', header: 'Grade', accessor: (r) => r.gradeName ?? '—' },
    ];
    if (groupBy === 'lot') {
      cols.push(
        { key: 'lot', header: 'Lot no.', accessor: (r) => r.lotNo ?? '', cell: (r) => (r.lotNo ? <span className="num text-[12.5px] font-medium text-ink-2">{r.lotNo}</span> : <span className="text-faint">Unlotted</span>) },
        { key: 'qc', header: 'QC', accessor: (r) => r.qcStatus ?? '', cell: (r) => (r.qcStatus ? <StatusChip status={r.qcStatus} /> : <span className="text-faint">—</span>) },
      );
    }
    cols.push(
      { key: 'onHand', header: 'On hand', align: 'right', accessor: (r) => r.onHand, cell: (r) => <span className="font-semibold text-ink">{qty(r.onHand, r.uom)}</span> },
      { key: 'available', header: 'Available', align: 'right', accessor: (r) => r.available, cell: (r) => <span className={cn(r.held && 'text-warn')}>{qty(r.available, r.uom)}</span> },
      { key: 'alt', header: 'Alt. UOM', align: 'right', accessor: (r) => r.alt ?? '', cell: (r) => (r.alt ? <span className="num text-ink-2">{r.alt}</span> : <span className="text-faint">—</span>) },
    );
    if (groupBy === 'item') cols.push({ key: 'lots', header: 'Lots', align: 'right', accessor: (r) => r.lots, cell: (r) => <span className="num">{r.lots || '—'}</span> });
    cols.push({ key: 'last', header: 'Last movement', align: 'right', accessor: (r) => r.lastMovementAt, cell: (r) => <span className="num text-muted">{formatDate(r.lastMovementAt)}</span> });
    return cols;
  }, [groupBy]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Inventory"
        title="Stock by zone"
        subtitle={zones.data ? <span className="num">{formatMT(totals.kg)} on hand across {zones.data.length} zones · {totals.lines} stock lines{totals.held > 0 ? ` · ${formatMT(totals.held)} held` : ''}</span> : 'Live from the stock ledger'}
        actions={
          <>
            <Button variant="secondary" asChild><Link to="/inventory/low-stock"><TriangleAlert /> Low stock</Link></Button>
            <Button variant="secondary" asChild><Link to="/inventory/issues"><PackageMinus /> Issue material</Link></Button>
            <Button asChild><Link to="/inventory/transfers"><ArrowLeftRight /> Zone transfer</Link></Button>
          </>
        }
      />

      {zones.error && <ErrorState message={zones.error.message} onRetry={zones.reload} />}

      <section aria-label="Zones" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {zones.loading && !zones.data
          ? Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-[148px] rounded-2xl" />)
          : zones.data?.map((z, i) => (
              <div key={z.zoneId} className="animate-enter" style={{ animationDelay: `${i * 40}ms` }}>
                <ZoneCard zone={z} selected={z.zoneId === zoneId} onSelect={() => setPicked(z.zoneId)} />
              </div>
            ))}
      </section>

      {zone && (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line px-5 py-4">
            <div className="flex items-center gap-3">
              <div className={cn('grid size-10 place-items-center rounded-xl [&_svg]:size-5', zoneLook(zone.code).tint)}><Boxes /></div>
              <div>
                <h2 className="font-display text-[17px] font-semibold">{zone.name}</h2>
                <p className="num text-[13px] text-muted">
                  {formatMT(zone.onHandKg)} on hand · {formatMT(zone.availableKg)} available{zone.heldKg > 0 && <> · <span className="font-semibold text-warn">{formatMT(zone.heldKg)} held</span></>}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
            {zone.code === 'SCRAP_YARD' && (
              <Button size="sm" variant="soft" asChild><Link to="/sales/scrap-sales?sell=1"><Recycle /> Sell scrap</Link></Button>
            )}
            <Segmented<GroupBy>
              value={groupBy}
              onChange={setGroupBy}
              options={[{ value: 'item', label: 'Group by item' }, { value: 'lot', label: 'Group by lot' }]}
            />
            </div>
          </div>
          {mix.total > 0 && (
            <div className="px-5 pt-4">
              <div className="flex h-2.5 overflow-hidden rounded-full bg-ink/[0.05]" aria-hidden>
                {mix.parts.map((p, i) => (
                  <div key={p.label} className={cn('h-full first:rounded-l-full last:rounded-r-full', SEGMENT_COLOURS[i % SEGMENT_COLOURS.length])} style={{ width: `${(p.kg / mix.total) * 100}%`, marginRight: 2 }} />
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted">
                {mix.parts.map((p, i) => (
                  <span key={p.label} className="inline-flex items-center gap-1.5">
                    <span className={cn('size-2 rounded-full', SEGMENT_COLOURS[i % SEGMENT_COLOURS.length])} />
                    {p.label} <span className="num font-medium text-ink-2">{formatNumber((p.kg / mix.total) * 100, 0)}%</span>
                  </span>
                ))}
              </div>
            </div>
          )}
          <div className="p-5 pt-4">
            <DataTable
              key={`${zone.zoneId}-${groupBy}`}
              className="shadow-none"
              data={rows.data ?? []}
              loading={rows.loading && !rows.data}
              columns={columns}
              rowKey={(r) => r.key}
              pageSize={15}
              csvName={`stock-${zone.code.toLowerCase()}`}
              emptyMessage={`Nothing in ${zone.name} right now`}
              emptyIcon={<Boxes />}
              rowClassName={(r) => (r.held ? 'bg-warn-soft/40' : undefined)}
              onRowClick={(r) => navigate(`/inventory/ledger/${r.itemId}?zone=${zone.zoneId}${r.gradeId ? `&grade=${r.gradeId}` : ''}`)}
              toolbar={<span className="inline-flex items-center gap-1.5 text-[12.5px] text-muted"><BookOpenText className="size-3.5" /> Click a row for its stock ledger</span>}
            />
          </div>
        </Card>
      )}
    </div>
  );
}

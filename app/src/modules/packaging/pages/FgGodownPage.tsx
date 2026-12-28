import { Link } from 'react-router-dom';
import { Lock, Package, PackageOpen, Warehouse } from 'lucide-react';
import { api, useApi, useSession } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { EmptyState } from '@/components/EmptyState';
import { KpiTile } from '@/components/KpiTile';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Badge, Skeleton } from '@/components/ui/misc';
import { formatNumber } from '@/lib/format';
import { toBales } from '../logic';

const bales = (qty: number, per?: number) => {
  if (!per) return '';
  const b = toBales(qty, per);
  return `${formatNumber(b.bales)} bales${b.loose ? ` + ${formatNumber(b.loose)}` : ''}`;
};

/** S-64 AC2: FG Godown — free (make-to-stock) stock and MTO stock reserved for an SO, shown apart. */
export function FgGodownPage() {
  const s = useSession();
  const { data } = useApi(() => api.packaging.fgGodown(), [s?.plant]);
  if (!data) return <Skeleton className="h-96 rounded-2xl" />;
  return (
    <div data-testid="page-fg-godown" className="space-y-6">
      <PageHeader eyebrow="Laminators · Inventory" title="FG Godown" subtitle="Free stock can go to any customer; reserved stock waits for its own sales order" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <KpiTile label="Free stock" value={data.totals.free} decimals={0} unit="bags" icon={<PackageOpen />} hint={<span data-testid="total-free" className="num text-muted">{formatNumber(data.totals.free)} bags free</span>} />
        <KpiTile label="Reserved for orders" value={data.totals.reserved} decimals={0} unit="bags" icon={<Lock />} hint={<span data-testid="total-reserved" className="num text-muted">{formatNumber(data.totals.reserved)} bags reserved</span>} />
        <KpiTile label="Items in godown" value={data.totals.items} decimals={0} icon={<Warehouse />} />
      </div>
      {data.rows.length === 0 ? <Card><EmptyState icon={<Package />} title="Godown is empty" message="Baled output and QC-passed FG lots land here." /></Card> : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.rows.map((r) => (
            <Card key={r.itemId} data-testid={`fg-${r.itemId}`} className="card-hover animate-enter">
              <CardHeader icon={<Package />} title={r.itemName} subtitle={<span className="num">{r.itemCode}{r.mto ? ' · made to order' : ' · made to stock'}</span>} />
              <CardBody className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-ok-soft/60 px-3 py-2.5">
                    <div className="eyebrow !text-ok">Free</div>
                    <div className="num font-display text-[20px] font-bold text-ink">{formatNumber(r.free)} <span className="text-[12px] font-medium text-muted">{r.uom}</span></div>
                    <div className="num text-[11.5px] text-muted">{bales(r.free, r.perBale)}</div>
                  </div>
                  <div className="rounded-xl bg-violet-soft/70 px-3 py-2.5">
                    <div className="eyebrow !text-violet">Reserved</div>
                    <div className="num font-display text-[20px] font-bold text-ink">{formatNumber(r.reserved)} <span className="text-[12px] font-medium text-muted">{r.uom}</span></div>
                    <div className="num text-[11.5px] text-muted">{bales(r.reserved, r.perBale)}</div>
                  </div>
                </div>
                {r.blocked > 0 && <Badge tone="warn">{formatNumber(r.blocked)} {r.uom} on QC hold</Badge>}
                {r.reservations.map((x) => (
                  <div key={x.soLineId} className="flex items-center justify-between gap-2 rounded-xl border border-line px-3 py-2 text-[13px]">
                    <span className="flex min-w-0 items-center gap-2"><Badge tone="violet">Reserved: {x.soNo}</Badge><span className="truncate text-muted">{x.customerName}</span></span>
                    <span className="num shrink-0 font-semibold">{formatNumber(x.qty)}</span>
                  </div>
                ))}
                {r.reservations.some((x) => x.proNo) && <div className="text-[12px] text-muted">From {r.reservations.filter((x) => x.proNo).map((x) => x.proNo).join(', ')} · <Link to="/packaging/orders" className="text-brand hover:underline">orders</Link></div>}
              </CardBody>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

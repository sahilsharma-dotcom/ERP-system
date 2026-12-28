import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, ClipboardList, Factory, Timer } from 'lucide-react';
import { api, useApi, useSession } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { DataTable, type Column } from '@/components/DataTable';
import { StatusChip } from '@/components/StatusChip';
import { KpiTile } from '@/components/KpiTile';
import { Card } from '@/components/ui/card';
import { Segmented } from '@/components/ui/tabs';
import { formatDate, formatNumber } from '@/lib/format';
import { today } from '@/lib/time';
import type { ProductionOrderStatus } from '@/types';
import type { ProRow } from '../pro.service';
import { PRO_STAGE_LABEL, proStages } from '../logic';
import { Meter } from '../components/bits';

type F = 'ACTIVE' | ProductionOrderStatus | 'ALL';

/** S-63: production orders for made-to-order bags, one per confirmed SO line. */
export function ProductionOrdersPage() {
  const s = useSession();
  const nav = useNavigate();
  const [f, setF] = useState<F>('ACTIVE');
  const { data, loading } = useApi(() => api.packaging.productionOrders(), [s?.plant]);
  const rows = useMemo(() => (data ?? []).filter((r) => f === 'ALL' || (f === 'ACTIVE' ? r.status !== 'COMPLETED' : r.status === f)), [data, f]);
  const all = data ?? [];

  const cols: Column<ProRow>[] = [
    { key: 'proNo', header: 'PRO no.', accessor: (r) => r.proNo, cell: (r) => <span className="num font-semibold text-ink">{r.proNo}</span> },
    { key: 'so', header: 'Sales order', accessor: (r) => r.soNo, cell: (r) => <span><span className="num">{r.soNo}</span><span className="block text-[12px] text-muted">{r.customerName}</span></span> },
    { key: 'item', header: 'Bag', accessor: (r) => r.itemName, cell: (r) => <span><span className="font-medium text-ink">{r.itemName}</span><span className="num block text-[12px] text-muted">{r.bagSpec.widthMm}×{r.bagSpec.lengthMm} mm · {r.bagSpec.gsm} GSM{r.bagSpec.laminated ? ' · laminated' : ''}</span></span> },
    { key: 'qty', header: 'Qty', align: 'right', accessor: (r) => r.qtyBags, cell: (r) => <span className="num">{formatNumber(r.qtyBags)} bags<span className="block text-[12px] text-muted">{r.bales.bales} bales{r.bales.loose ? ` + ${r.bales.loose}` : ''}</span></span> },
    { key: 'stages', header: 'Stages', sortable: false, csv: false, accessor: () => '', cell: (r) => (
      <div className="flex items-center gap-1" aria-label="Stage progress">
        {proStages(r.bagSpec.laminated).map((st) => {
          const req = st === 'FABRIC' ? r.fabricKg : r.qtyBags;
          const pct = req ? Math.min(100, ((r.progress[st] ?? 0) / req) * 100) : 0;
          return <span key={st} title={`${PRO_STAGE_LABEL[st]} ${Math.round(pct)}%`} className="relative h-2 w-7 overflow-hidden rounded-full bg-ink/[0.08]"><span className={`absolute inset-y-0 left-0 ${pct >= 100 ? 'bg-ok' : 'brand-gradient'}`} style={{ width: `${pct}%` }} /></span>;
        })}
      </div>
    ) },
    { key: 'now', header: 'At stage', accessor: (r) => r.currentStageLabel },
    { key: 'baled', header: 'Baled', accessor: (r) => r.pct, cell: (r) => <div className="w-24"><div className="num mb-1 text-[12px] text-muted">{r.pct}%</div><Meter pct={r.pct} tone={r.status === 'COMPLETED' ? 'ok' : 'brand'} /></div> },
    { key: 'due', header: 'Due', accessor: (r) => r.dueDate ?? '', cell: (r) => (r.dueDate ? <span className={r.status !== 'COMPLETED' && r.dueDate < today() ? 'font-semibold text-bad' : ''}>{formatDate(r.dueDate)}</span> : '—') },
    { key: 'status', header: 'Status', accessor: (r) => r.status, cell: (r) => <StatusChip status={r.status} /> },
  ];

  return (
    <div data-testid="page-production-orders" className="space-y-6">
      <PageHeader eyebrow="Laminators · Make to order" title="Production orders" subtitle="Created automatically when a sales order with printed / laminated bags is confirmed" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiTile label="Planned" value={all.filter((r) => r.status === 'PLANNED').length} decimals={0} icon={<ClipboardList />} />
        <KpiTile label="In progress" value={all.filter((r) => r.status === 'IN_PROGRESS').length} decimals={0} icon={<Factory />} />
        <KpiTile label="Completed" value={all.filter((r) => r.status === 'COMPLETED').length} decimals={0} icon={<CheckCircle2 />} />
        <KpiTile label="Bags on order" value={all.filter((r) => r.status !== 'COMPLETED').reduce((a, r) => a + r.qtyBags - r.baled, 0)} decimals={0} icon={<Timer />} />
      </div>
      <Card className="p-4">
        <DataTable data={rows} columns={cols} rowKey={(r) => r.id} loading={loading} csvName="production-orders" onRowClick={(r) => nav(`/packaging/orders/${r.id}`)}
          emptyMessage="No production orders — confirm a sales order with made-to-order bags" emptyIcon={<ClipboardList />}
          toolbar={<Segmented<F> size="sm" value={f} onChange={setF} options={[{ value: 'ACTIVE', label: 'Open' }, { value: 'PLANNED', label: 'Planned' }, { value: 'IN_PROGRESS', label: 'In progress' }, { value: 'COMPLETED', label: 'Completed' }, { value: 'ALL', label: 'All' }]} />} />
      </Card>
    </div>
  );
}

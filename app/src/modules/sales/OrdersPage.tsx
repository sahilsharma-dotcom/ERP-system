import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ClipboardList, Plus } from 'lucide-react';
import { useApi } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { DataTable, type Column } from '@/components/DataTable';
import { StatusChip, statusLabel } from '@/components/StatusChip';
import { Button } from '@/components/ui/button';
import { formatDate, formatINR, formatNumber } from '@/lib/format';
import { today } from '@/lib/time';
import { cn } from '@/lib/utils';
import type { SalesOrderStatus } from '@/types';
import { salesApi } from './api';
import type { OrderSummary } from './orders.service';

const STATUSES: SalesOrderStatus[] = ['DRAFT', 'PENDING_APPROVAL', 'CONFIRMED', 'IN_PRODUCTION', 'READY', 'PARTLY_DISPATCHED', 'DISPATCHED', 'INVOICED'];

/** S-72 (list): sales orders with status filter counts. */
export function OrdersPage() {
  const nav = useNavigate();
  const all = useApi(() => salesApi.orderSummaries(), []);
  const [filter, setFilter] = useState<SalesOrderStatus | 'ALL'>('ALL');
  const data = useMemo(() => all.data ?? [], [all.data]);
  const rows = filter === 'ALL' ? data : data.filter((s) => s.status === filter);
  const present = STATUSES.filter((s) => data.some((o) => o.status === s));
  const t = today();

  const columns: Column<OrderSummary>[] = [
    { key: 'no', header: 'SO no.', accessor: (s) => s.soNo, cell: (s) => <span className="num font-semibold text-ink">{s.soNo}</span> },
    { key: 'customer', header: 'Customer', accessor: (s) => s.customerName, cell: (s) => (
      <div><div className="font-medium text-ink">{s.customerName}</div><div className="text-[12px] text-muted">{s.quoteNo ? `From ${s.quoteNo}` : 'Direct order'}</div></div>
    ) },
    { key: 'date', header: 'Date', accessor: (s) => s.date, cell: (s) => formatDate(s.date) },
    { key: 'due', header: 'Due', accessor: (s) => s.dueDate, cell: (s) => <span className={cn(s.dueDate < t && !['DISPATCHED', 'INVOICED'].includes(s.status) && 'font-semibold text-bad')}>{formatDate(s.dueDate)}</span> },
    { key: 'qty', header: 'Qty', align: 'right', accessor: (s) => s.qty, cell: (s) => `${formatNumber(s.qty)} ${s.lines[0]?.uom ?? ''}` },
    { key: 'total', header: 'Value', align: 'right', accessor: (s) => s.total, cell: (s) => <span className="font-semibold text-ink">{formatINR(s.total, 0)}</span> },
    { key: 'status', header: 'Status', accessor: (s) => s.status, cell: (s) => <StatusChip status={s.status} /> },
  ];

  return (
    <div data-testid="page-orders" className="flex flex-col gap-6">
      <PageHeader eyebrow="Sales" title="Sales orders" subtitle="Orders from accepted quotes or direct enquiries. Deep discounts go to the Plant Head first."
        actions={<Button asChild><Link to="/sales/orders/new"><Plus /> New order</Link></Button>} />
      <DataTable data={rows} columns={columns} rowKey={(s) => s.id} loading={all.loading} csvName="sales-orders" onRowClick={(s) => nav(`/sales/orders/${s.id}`)}
        emptyMessage="No sales orders yet" emptyIcon={<ClipboardList />} initialSort={{ key: 'no', desc: true }}
        toolbar={
          <div role="radiogroup" aria-label="Status filter" className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-line bg-canvas p-1">
            {(['ALL', ...present] as const).map((s) => (
              <button key={s} type="button" role="radio" aria-checked={filter === s} onClick={() => setFilter(s)}
                className={cn('inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium transition-all', filter === s ? 'bg-surface text-ink shadow-[var(--shadow-card)]' : 'text-muted hover:text-ink')}>
                {s === 'ALL' ? 'All' : statusLabel(s)}
                <span className="num rounded bg-ink/[0.06] px-1 text-[11px] font-semibold">{s === 'ALL' ? data.length : data.filter((o) => o.status === s).length}</span>
              </button>
            ))}
          </div>
        } />
    </div>
  );
}

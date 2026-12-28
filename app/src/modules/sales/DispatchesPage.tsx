import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlarmClock, CalendarClock, PackageCheck, Truck, Weight } from 'lucide-react';
import { useApi } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { DataTable, type Column } from '@/components/DataTable';
import { EmptyState } from '@/components/EmptyState';
import { KpiTile } from '@/components/KpiTile';
import { StatusChip } from '@/components/StatusChip';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/misc';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatDate, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { salesApi } from './api';
import type { DispatchRow, PlanRow } from './dispatch.service';

/** S-74 AC1: dispatch plan (confirmed / ready SOs with pending qty, due-today highlights) + dispatch notes. */
export function DispatchesPage() {
  const nav = useNavigate();
  const plan = useApi(() => salesApi.dispatchPlan(), []);
  const notes = useApi(() => salesApi.dispatches(), []);
  const [tab, setTab] = useState('plan');
  const rows = plan.data ?? [];
  const dn = notes.data ?? [];
  const dueToday = rows.filter((r) => r.dueToday).length;
  const overdue = rows.filter((r) => r.overdue).length;
  const pendingKg = rows.reduce((s, r) => s + (r.uom === 'kg' ? r.pending : 0), 0);
  const notInvoiced = dn.filter((d) => !d.invoiceId).length;

  const columns: Column<DispatchRow>[] = [
    { key: 'dn', header: 'Dispatch note', accessor: (d) => d.dnNo, cell: (d) => <span className="num font-semibold text-ink">{d.dnNo}</span> },
    { key: 'date', header: 'Date', accessor: (d) => d.createdAt, cell: (d) => formatDate(d.date) },
    { key: 'customer', header: 'Customer', accessor: (d) => d.customerName, cell: (d) => <div><div className="font-medium text-ink">{d.customerName}</div><div className="num text-[12px] text-muted">{d.soNo}</div></div> },
    { key: 'items', header: 'Material', accessor: (d) => d.items },
    { key: 'vehicle', header: 'Vehicle', accessor: (d) => d.vehicleNo, cell: (d) => <span className="num font-mono text-[12.5px]">{d.vehicleNo}</span> },
    { key: 'qty', header: 'Qty', align: 'right', accessor: (d) => d.qty, cell: (d) => `${formatNumber(d.qty)} ${d.uom}` },
    { key: 'gp', header: 'Gate pass', accessor: (d) => d.gatePassNo ?? '', cell: (d) => <div className="flex flex-col items-start gap-1"><span className="num text-[12px]">{d.gatePassNo}</span>{d.gateStatus && <StatusChip status={d.gateStatus} label={d.gateStatus === 'CLOSED' ? 'Out' : d.gateStatus === 'INSIDE' ? 'At gate' : undefined} />}</div> },
    { key: 'inv', header: 'Invoice', accessor: (d) => d.invoiceNo ?? '', cell: (d) => (d.invoiceNo ? <span className="num font-semibold text-ok">{d.invoiceNo}</span> : <StatusChip status="PENDING" label="To invoice" />) },
  ];

  return (
    <div data-testid="page-dispatches" className="flex flex-col gap-6">
      <PageHeader eyebrow="Sales & Dispatch" title="Dispatch" subtitle="Pick QC-passed finished goods for confirmed orders, weigh the truck and send it out with an outward gate pass." />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiTile label="Orders to dispatch" value={rows.length} decimals={0} icon={<PackageCheck />} />
        <KpiTile label="Due today" value={dueToday} decimals={0} icon={<CalendarClock />} band={dueToday ? 'AMBER' : undefined} />
        <KpiTile label="Overdue" value={overdue} decimals={0} icon={<AlarmClock />} band={overdue ? 'RED' : 'GREEN'} />
        <KpiTile label="Pending to ship" value={pendingKg / 1000} unit="MT" decimals={1} icon={<Weight />} hint={notInvoiced ? <span className="text-warn">{notInvoiced} dispatch{notInvoiced === 1 ? '' : 'es'} to invoice</span> : undefined} />
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="plan" count={rows.length}>Dispatch plan</TabsTrigger>
          <TabsTrigger value="notes" count={dn.length}>Dispatch notes</TabsTrigger>
        </TabsList>
        <TabsContent value="plan" className="mt-4">
          {plan.loading ? <Skeleton className="h-48 w-full rounded-2xl" /> : rows.length === 0 ? (
            <Card><EmptyState icon={<Truck />} title="Nothing to dispatch" message="Confirmed and ready sales orders with pending quantity appear here." /></Card>
          ) : (
            <div data-testid="dispatch-plan" className="grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3">
              {rows.map((r) => <PlanCard key={r.soId} r={r} />)}
            </div>
          )}
        </TabsContent>
        <TabsContent value="notes" className="mt-4">
          <DataTable data={dn} columns={columns} rowKey={(d) => d.id} loading={notes.loading} csvName="dispatch-notes" onRowClick={(d) => nav(`/sales/dispatches/${d.id}`)}
            emptyMessage="No dispatches yet" emptyIcon={<Truck />} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function PlanCard({ r }: { r: PlanRow }) {
  const pct = r.ordered > 0 ? (r.dispatched / r.ordered) * 100 : 0;
  return (
    <div data-testid="plan-row" data-due-today={r.dueToday || undefined} data-overdue={r.overdue || undefined}
      className={cn('card card-hover relative flex flex-col gap-4 overflow-hidden p-5', r.dueToday && 'ring-2 ring-warn/50', r.overdue && 'ring-2 ring-bad/40')}>
      {(r.dueToday || r.overdue) && <span className={cn('absolute inset-x-0 top-0 h-1', r.overdue ? 'bg-bad' : 'bg-warn')} />}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link to={`/sales/orders/${r.soId}`} className="num text-[12.5px] font-semibold text-brand hover:underline">{r.soNo}</Link>
          <div className="truncate font-display text-[16px] font-bold text-ink">{r.customerName}</div>
          <div className="text-[12px] text-muted">{r.town}</div>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <StatusChip status={r.status} />
          {r.dueToday ? <StatusChip status="DUE_TODAY" /> : r.overdue ? <StatusChip status="OVERDUE" /> : <span className="text-[12px] text-muted">Due {formatDate(r.dueDate)}</span>}
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        {r.lines.map((l) => (
          <div key={l.lineId} className="flex items-center justify-between gap-3 text-[13px]">
            <span className="truncate text-ink-2">{l.label}</span>
            <span className="num shrink-0 font-semibold text-ink">{formatNumber(l.pending)} {l.uom}</span>
          </div>
        ))}
      </div>
      <div>
        <div className="mb-1 flex justify-between text-[11.5px] text-muted"><span>{formatNumber(r.dispatched)} of {formatNumber(r.ordered)} {r.uom} dispatched</span><span className="num">Pending {formatNumber(r.pending)}</span></div>
        <div className="h-1.5 overflow-hidden rounded-full bg-ink/[0.06]"><div className="brand-gradient h-full rounded-full" style={{ width: `${pct}%` }} /></div>
      </div>
      <Button asChild className="self-end"><Link to={`/sales/dispatches/new?so=${r.soId}`}><Truck /> Create dispatch</Link></Button>
    </div>
  );
}

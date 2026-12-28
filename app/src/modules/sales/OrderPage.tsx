import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { BadgePercent, CheckCircle2, FilePen, FileText, Hourglass, Inbox, Truck, XCircle } from 'lucide-react';
import { api, useApi, useSession } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { ErrorState } from '@/components/EmptyState';
import { StatusChip } from '@/components/StatusChip';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/misc';
import { formatDate, formatPct } from '@/lib/format';
import { addDays, today } from '@/lib/time';
import { notify } from '@/lib/notify';
import { roleName } from '@/app/roles';
import { salesApi } from './api';
import type { OrderView } from './orders.service';
import { DocEditor, type DocEditorValues } from './components/DocEditor';
import { blankLine, fromSalesLine, toLineInput } from './components/LinesEditor';
import { CustomerCard } from './components/CustomerCard';
import { TotalsPanel } from './components/TotalsPanel';
import { DocLinesTable } from './components/DocLinesTable';
import { LineProgressTable, OrderTimeline } from './components/OrderTimeline';
import { DISPATCHABLE } from './fulfil.logic';

/** S-72: /sales/orders/new (direct SO) and /sales/orders/:id */
export function OrderPage() {
  const { id = 'new' } = useParams();
  return id === 'new' ? <NewOrder /> : <OrderDetail id={id} />;
}

const announce = (soNo: string, status: string) =>
  status === 'PENDING_APPROVAL'
    ? notify.info(`${soNo} sent for discount approval`, 'A line is priced below the allowed discount. The Plant Head will review it.')
    : notify.success(`${soNo} confirmed`);

function NewOrder() {
  const nav = useNavigate();
  const t = today();
  return (
    <div data-testid="page-order-new" className="flex flex-col gap-6">
      <PageHeader eyebrow="Sales · Orders" title="New sales order" subtitle="A direct order without a quote. Discounts beyond the plant limit go to the Plant Head."
        breadcrumbs={[{ label: 'Sales orders', to: '/sales/orders' }, { label: 'New' }]} />
      <DocEditor kind="order" submitLabel="Save order" initial={{ customerId: '', date: t, until: addDays(t, 7), lines: [blankLine()] }}
        onSubmit={async (v: DocEditorValues) => {
          const so = await salesApi.createOrder({ customerId: v.customerId, date: v.date, dueDate: v.until, lines: v.lines.map(toLineInput) });
          announce(so.soNo, so.status);
          nav(`/sales/orders/${so.id}`, { replace: true });
        }} />
    </div>
  );
}

function OrderDetail({ id }: { id: string }) {
  const session = useSession();
  const v = useApi(() => salesApi.orderView(id), [id]);
  const plant = useApi(() => api.masters.plant(), []);
  const [editing, setEditing] = useState(false);

  if (v.error) return <ErrorState message={v.error.message} onRetry={v.reload} />;
  if (!v.data) return <div className="flex flex-col gap-6"><Skeleton className="h-20 w-1/2" /><Skeleton className="h-80 w-full rounded-2xl" /></div>;
  const { so, customer, lines, totals, placeOfSupply, quoteNo, approval, discount, thresholdPct, progress } = v.data as OrderView;
  const canDispatch = DISPATCHABLE.includes(so.status) && session?.role !== undefined && ['SD', 'PH'].includes(session.role);
  const flagged = new Map(discount.filter((d) => d.needsApproval).map((d) => [d.lineId, d]));

  if (editing && so.status === 'DRAFT') {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader eyebrow="Sales · Orders" title={`Edit ${so.soNo}`} breadcrumbs={[{ label: 'Sales orders', to: '/sales/orders' }, { label: so.soNo, to: `/sales/orders/${so.id}` }, { label: 'Edit' }]} />
        <DocEditor kind="order" submitLabel="Resubmit order"
          initial={{ customerId: so.customerId, date: so.date, until: so.dueDate, lines: so.lines.map(fromSalesLine) }}
          extraActions={<Button variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>}
          onSubmit={async (val) => {
            const r = await salesApi.resubmitOrder(so.id, { lines: val.lines.map(toLineInput), dueDate: val.until });
            announce(r.soNo, r.status);
            setEditing(false);
          }} />
      </div>
    );
  }

  return (
    <div data-testid="page-order" className="flex flex-col gap-6">
      <PageHeader eyebrow="Sales · Sales order" title={<span className="num">{so.soNo}</span>}
        subtitle={<>{customer.name} · {formatDate(so.date)} · due {formatDate(so.dueDate)}</>}
        breadcrumbs={[{ label: 'Sales orders', to: '/sales/orders' }, { label: so.soNo }]}
        actions={<>
          {so.quoteId && <Button variant="secondary" asChild><Link to={`/sales/quotes/${so.quoteId}`}><FileText /> {quoteNo}</Link></Button>}
          {so.status === 'PENDING_APPROVAL' && session?.role === 'PH' && <Button asChild><Link to="/approvals"><Inbox /> Review in inbox</Link></Button>}
          {so.status === 'DRAFT' && <Button onClick={() => setEditing(true)}><FilePen /> Edit &amp; resubmit</Button>}
          {canDispatch && <Button asChild><Link to={`/sales/dispatches/new?so=${so.id}`}><Truck /> Create dispatch</Link></Button>}
        </>} />

      {so.status === 'PENDING_APPROVAL' && (
        <Banner tone="warn" icon={<Hourglass />} title="Awaiting Plant Head approval"
          text={`${flagged.size} line${flagged.size === 1 ? ' is' : 's are'} more than ${formatPct(thresholdPct, 0)} below list. The order is confirmed once the discount is approved.`} />
      )}
      {so.status === 'DRAFT' && so.rejectionReason && (
        <Banner tone="bad" icon={<XCircle />} title="Discount rejected"
          text={<><span data-testid="rejection-reason" className="font-semibold">“{so.rejectionReason}”</span>{approval?.decidedBy ? ` — ${roleName(approval.decidedBy)}` : ''}. Revise the rates and resubmit.</>} />
      )}
      {so.status === 'CONFIRMED' && approval?.status === 'APPROVED' && (
        <Banner tone="ok" icon={<CheckCircle2 />} title="Discount approved" text={`Approved by ${roleName(approval.decidedBy ?? 'PH')} on ${formatDate(approval.decidedAt)}. The order is confirmed.`} />
      )}

      {so.status !== 'DRAFT' && <OrderTimeline progress={progress} />}

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-line bg-gradient-to-r from-brand-soft/60 via-surface to-surface px-6 py-4">
          <StatusChip status={so.status} />
          <span className="text-[13px] text-muted">{so.quoteId ? `Converted from ${quoteNo}` : 'Direct order'} · {lines.length} line{lines.length === 1 ? '' : 's'}</span>
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0 border-line xl:border-r">
            <CardHeader title="Lines" icon={<BadgePercent />} subtitle={`Discounts up to ${formatPct(thresholdPct, 0)} below list need no approval`} />
            <DocLinesTable lines={lines} flag={(l) => (flagged.has(l.id) ? `${formatPct(flagged.get(l.id)!.discountPct, 2)} below list` : undefined)} />
          </div>
          <div className="flex flex-col gap-4 p-5">
            <CustomerCard customer={customer} ourState={plant.data?.stateCode} />
            <TotalsPanel totals={totals} placeOfSupply={placeOfSupply} />
          </div>
        </div>
      </Card>

      {so.status !== 'DRAFT' && <LineProgressTable progress={progress} />}
    </div>
  );
}

function Banner({ tone, icon, title, text }: { tone: 'warn' | 'bad' | 'ok'; icon: React.ReactNode; title: string; text: React.ReactNode }) {
  const cls = { warn: 'border-warn/25 bg-warn-soft/70 text-warn', bad: 'border-bad/25 bg-bad-soft/70 text-bad', ok: 'border-ok/25 bg-ok-soft/70 text-ok' }[tone];
  return (
    <div role="status" className={`flex items-start gap-3 rounded-2xl border px-5 py-4 animate-enter ${cls}`}>
      <span className="mt-0.5 [&_svg]:size-5">{icon}</span>
      <div><div className="font-semibold">{title}</div><div className="text-[13px] text-ink-2">{text}</div></div>
    </div>
  );
}

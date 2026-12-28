import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, CalendarClock, CheckCheck, History, LogOut, PackageCheck, Printer, Wrench } from 'lucide-react';
import { api, useAction, useApi, useSession } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { MobileActionButton } from '@/components/MobileActionButton';
import { StatusChip } from '@/components/StatusChip';
import { ErrorState } from '@/components/EmptyState';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/misc';
import { formatDate, formatDateTime } from '@/lib/format';
import { notify } from '@/lib/notify';
import { cn } from '@/lib/utils';
import { approverLabel, TypeBadge } from '../components/bits';
import { RETURN_ROLES } from '../service';

/** S-82 AC3/AC4: the pass, what is still outside, and "Mark returned" per item. */
export function ReturnableDetailPage() {
  const { id = '' } = useParams();
  const session = useSession();
  const { data, error, loading } = useApi(() => api.gate.pass(id), [id]);
  const [qty, setQty] = useState<Record<number, string>>({});
  const ret = useAction(api.gate.markReturned);

  if (error && !data) return <div className="mx-auto max-w-3xl"><ErrorState message={error.message} /></div>;
  if (loading || !data) return <div className="mx-auto flex max-w-3xl flex-col gap-3"><Skeleton className="h-10 w-64" /><Skeleton className="h-72 rounded-2xl" /></div>;

  const { pass: gp, card } = data;
  const items = gp.items ?? [];
  const isOut = gp.status === 'OUT' || gp.status === 'PARTLY_RETURNED';
  const canReturn = isOut && !!session && RETURN_ROLES.includes(session.role);
  const entries = Object.entries(qty).map(([i, v]) => ({ index: Number(i), qty: Number(v) })).filter((r) => v(r.qty));

  const submit = async (all = false) => {
    const lines = all ? items.map((it, index) => ({ index, qty: it.qty - it.returnedQty })).filter((r) => r.qty > 0) : entries;
    if (!lines.length) return notify.info('Enter the qty that came back');
    const r = await ret.run(id, lines);
    if (r) {
      setQty({});
      notify.success(r.status === 'CLOSED' ? `${r.passNo} closed — everything is back` : `${r.passNo}: return recorded`);
    }
  };

  return (
    <div className="mx-auto w-full max-w-3xl">
      <PageHeader eyebrow="Gate · Returnable" title={gp.passNo} subtitle={data.partyName}
        breadcrumbs={[{ label: 'Gate', to: '/gate' }, { label: 'Returnables', to: '/gate/returnable' }, { label: gp.passNo }]}
        actions={<Button variant="secondary" size="sm" asChild><Link to={`/gate/passes/${gp.id}/print`}><Printer /> Print pass</Link></Button>} />

      {card.overdue && (
        <div role="alert" data-testid="overdue-banner" className="mb-5 flex items-center gap-3 rounded-2xl border border-bad/25 bg-bad-soft px-4 py-3 text-[14px] font-semibold text-bad animate-enter">
          <AlertTriangle className="size-5 shrink-0" /> Overdue — expected back on {formatDate(gp.expectedReturn)}. Chase {data.partyName}.
        </div>
      )}

      <section className="card mb-5 grid gap-4 p-5 sm:grid-cols-4">
        <Info label="Type"><TypeBadge type="RETURNABLE" /></Info>
        <Info label="Status"><StatusChip status={card.overdue ? 'OVERDUE' : gp.status} /></Info>
        <Info label="Back by"><span className={cn('inline-flex items-center gap-1 font-semibold', card.overdue ? 'text-bad' : 'text-ink')}><CalendarClock className="size-4" />{formatDate(gp.expectedReturn)}</span></Info>
        <Info label="Approved by"><span className="font-semibold text-ink">{approverLabel(gp.approvedBy)}</span></Info>
        <Info label="Went out" className="sm:col-span-2"><span className="num text-ink">{gp.outAt ? formatDateTime(gp.outAt) : '—'}{gp.vehicleNo ? ` · ${gp.vehicleNo}` : ''}</span></Info>
        {gp.purpose && <Info label="Purpose" className="sm:col-span-2"><span className="inline-flex items-start gap-1.5 text-ink"><Wrench className="mt-0.5 size-4 shrink-0 text-faint" />{gp.purpose}</span></Info>}
      </section>

      {gp.status === 'APPROVED' && (
        <Link to={`/gate/out/${gp.id}`} className="brand-gradient mb-5 flex min-h-14 w-full items-center justify-center gap-3 rounded-2xl px-5 text-[16px] font-semibold text-white shadow-[var(--shadow-brand)] active:scale-[0.98]">
          <LogOut className="size-5" /> Mark OUT at the gate
        </Link>
      )}

      <section aria-label="Items" className="card mb-5 overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h2 className="font-display text-[16px] font-bold">Items</h2>
          {canReturn && <Button variant="soft" size="sm" onClick={() => submit(true)} loading={ret.pending}><CheckCheck /> All back</Button>}
        </div>
        <ul className="divide-y divide-line">
          {items.map((it, i) => {
            const left = it.qty - it.returnedQty;
            return (
              <li key={i} data-testid="rt-line" className="flex flex-wrap items-center gap-3 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] font-semibold text-ink">{it.desc}{it.mark && <span className="num ml-2 rounded-md bg-canvas px-1.5 py-0.5 text-[12px] font-medium text-ink-2">{it.mark}</span>}</div>
                  <div className="mt-1 flex items-center gap-2 text-[12.5px] text-muted">
                    <span className="num">Sent {it.qty} · Back {it.returnedQty}</span>
                    <span className="h-1.5 w-24 overflow-hidden rounded-full bg-line"><span className="block h-full rounded-full bg-ok" style={{ width: `${(it.returnedQty / it.qty) * 100}%` }} /></span>
                  </div>
                </div>
                {left <= 0 ? <StatusChip status="CLOSED" label="Back" />
                  : canReturn ? (
                    <div className="w-28">
                      <Input aria-label={`Returned now: ${it.desc}`} type="number" min={0} max={left} inputMode="decimal" inputSize="lg" placeholder={`of ${left}`}
                        value={qty[i] ?? ''} onChange={(e) => setQty((q) => ({ ...q, [i]: e.target.value }))} className="num text-right" />
                    </div>
                  ) : <span className="num text-[13px] font-semibold text-warn">{left} out</span>}
              </li>
            );
          })}
        </ul>
        {ret.error && <p role="alert" className="mx-5 mb-4 rounded-xl bg-bad-soft px-4 py-3 text-[13.5px] font-medium text-bad">{ret.error.message}</p>}
        {canReturn && (
          <div className="border-t border-line bg-canvas/50 p-4">
            <MobileActionButton label="Mark returned" sublabel="Record the items that came back now" icon={<PackageCheck />} tone="success" disabled={ret.pending || entries.length === 0} onClick={() => submit()} />
          </div>
        )}
      </section>

      {data.returns.length > 0 && (
        <section className="card p-5">
          <h2 className="mb-3 inline-flex items-center gap-2 font-display text-[15px] font-bold"><History className="size-4 text-faint" />Returns</h2>
          <ol className="flex flex-col gap-2">
            {data.returns.map((r, i) => (
              <li key={i} className="flex items-center justify-between gap-3 text-[13px]">
                <span className="text-ink"><span className="num font-semibold">{r.qty}</span> × {r.desc}</span>
                <span className="num text-muted">{formatDateTime(r.at)} · {approverLabel(r.by)}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

const v = (n: number) => Number.isFinite(n) && n !== 0;

function Info({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('min-w-0', className)}>
      <div className="eyebrow mb-1">{label}</div>
      <div className="text-[13.5px]">{children}</div>
    </div>
  );
}

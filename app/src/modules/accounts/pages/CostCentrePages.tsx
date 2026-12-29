import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Waypoints } from 'lucide-react';
import { api, useApi, useSession } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { EmptyState, ErrorState } from '@/components/EmptyState';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge, Skeleton } from '@/components/ui/misc';
import { formatDate, formatNumber } from '@/lib/format';
import { notify } from '@/lib/notify';
import { cn } from '@/lib/utils';
import { RangeBar, useReportRange } from '@/modules/reports/components/ReportKit';

const money = (x: number) => formatNumber(x, 2);

/** Story 7: the plant's cost centres. Add, deactivate (history is kept) or reactivate. */
export function CostCentresPage() {
  const session = useSession();
  const canEdit = !!session && ['AC', 'PH'].includes(session.role);
  const list = useApi(() => api.accounts.costCentres({ includeInactive: true }), []);
  const [name, setName] = useState('');
  const [err, setErr] = useState<string>();

  const add = async () => {
    try {
      const c = await api.accounts.createCostCentre({ name });
      notify.success('Cost centre added', c.name);
      setName('');
      setErr(undefined);
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const toggle = async (id: string, active: boolean) => {
    try {
      const c = active ? await api.accounts.deactivateCostCentre(id) : await api.accounts.reactivateCostCentre(id);
      notify.success(active ? 'Cost centre deactivated' : 'Cost centre reactivated', c.name);
    } catch (e) {
      notify.error(e);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Accounts" title="Cost centres" subtitle="Lines and departments a Direct expense can be allocated to."
        actions={<Button variant="secondary" asChild><Link to="/accounts/cost-centres/summary">Cost-centre summary</Link></Button>} />

      {canEdit && (
        <Card className="flex flex-col gap-2 p-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex min-w-[240px] flex-1 flex-col gap-1.5">
              <label htmlFor="cc-name" className="text-[13px] font-medium text-ink">New cost centre</label>
              <Input id="cc-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Baling"
                onKeyDown={(e) => { if (e.key === 'Enter') void add(); }} />
            </div>
            <Button onClick={() => void add()}><Plus /> Add cost centre</Button>
          </div>
          {err && <p role="alert" className="text-[13px] font-medium text-bad">{err}</p>}
        </Card>
      )}

      {list.error && <ErrorState message={list.error.message} onRetry={list.reload} />}
      {!list.data ? (
        <Skeleton className="h-40 rounded-2xl" />
      ) : list.data.length === 0 ? (
        <Card><EmptyState icon={<Waypoints />} message="No cost centres yet" /></Card>
      ) : (
        <Card className="overflow-hidden">
          <table className="w-full border-collapse text-[13.5px]">
            <tbody>
              {list.data.map((c) => (
                <tr key={c.id} data-testid={`cc-row-${c.name}`} className="border-b border-line/70 last:border-0">
                  <td className="px-4 py-2.5 font-medium text-ink">{c.name}</td>
                  <td className="px-4 py-2.5">{!c.active && <Badge tone="bad">Inactive</Badge>}</td>
                  <td className="px-4 py-2.5 text-right">
                    {canEdit && <Button size="sm" variant="ghost" onClick={() => void toggle(c.id, c.active)}>{c.active ? 'Deactivate' : 'Reactivate'}</Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

/** Story 32: what each cost centre spent in a date range (posted Direct expenses), with drill-down to vouchers. */
export function CostCentreSummaryPage() {
  const ctl = useReportRange('30D');
  const { from, to } = ctl.range;
  const sum = useApi(() => api.accounts.costCentreSummary({ from, to }), [from, to]);
  const [open, setOpen] = useState<string>();
  const rows = sum.data?.rows ?? [];
  const keyOf = (id: string | null) => id ?? 'UNALLOCATED';
  const picked = rows.find((r) => keyOf(r.costCentreId) === open);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Accounts" title="Cost-centre summary" subtitle="Posted Direct expenses (taxable value) per cost centre."
        breadcrumbs={[{ label: 'Cost centres', to: '/accounts/cost-centres' }, { label: 'Summary' }]} />
      <Card className="p-4"><RangeBar ctl={ctl} /></Card>

      {sum.error && <ErrorState message={sum.error.message} onRetry={sum.reload} />}
      {!sum.data ? (
        <Skeleton className="h-40 rounded-2xl" />
      ) : (
        <Card className="overflow-hidden">
          <table className="w-full border-collapse text-[13.5px]">
            <thead>
              <tr className="border-b border-line bg-canvas/60 text-[11px] font-semibold uppercase tracking-[0.05em] text-muted">
                <th scope="col" className="px-4 py-2.5 text-left">Cost centre</th>
                <th scope="col" className="px-4 py-2.5 text-right">Vouchers</th>
                <th scope="col" className="px-4 py-2.5 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const k = keyOf(r.costCentreId);
                return (
                  <tr key={k} data-testid={`ccs-row-${r.name}`} className={cn('border-b border-line/70', open === k && 'bg-brand-soft/40')}>
                    <td className="px-4 py-2.5">
                      <button type="button" className="font-medium text-ink hover:text-brand hover:underline" aria-expanded={open === k}
                        onClick={() => setOpen(open === k ? undefined : k)}>{r.name}</button>
                      {!r.active && <Badge tone="bad" className="ml-2">Inactive</Badge>}
                    </td>
                    <td className="num px-4 py-2.5 text-right text-ink-2">{r.vouchers.length}</td>
                    <td data-testid="ccs-total" className="num px-4 py-2.5 text-right">{money(r.total)}</td>
                  </tr>
                );
              })}
              <tr className="bg-canvas/60 font-semibold">
                <td className="px-4 py-2.5">Total</td>
                <td />
                <td data-testid="ccs-grand-total" className="num px-4 py-2.5 text-right">{money(sum.data.total)}</td>
              </tr>
            </tbody>
          </table>
        </Card>
      )}

      {picked && (
        <Card className="overflow-hidden" aria-label={`${picked.name} vouchers`} role="region">
          <div className="border-b border-line bg-canvas/60 px-4 py-2.5"><h2 className="text-[14px] font-semibold text-ink">{picked.name}: vouchers</h2></div>
          {picked.vouchers.length === 0 ? (
            <p className="px-4 py-3 text-[13px] text-muted">No vouchers in this range.</p>
          ) : (
            <table className="w-full border-collapse text-[13.5px]">
              <tbody>
                {picked.vouchers.map((v, i) => (
                  <tr key={`${v.voucherId}-${i}`} className="border-b border-line/70 last:border-0">
                    <td className="num px-4 py-2.5"><Link to={v.href} className="font-medium text-brand hover:underline">{v.no ?? 'Open'}</Link></td>
                    <td className="num px-4 py-2.5 text-ink-2">{formatDate(v.date)}</td>
                    <td className="px-4 py-2.5">{v.party}</td>
                    <td className="num px-4 py-2.5 text-ink-2">{v.billNo}</td>
                    <td className="num px-4 py-2.5 text-right">{money(v.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}
    </div>
  );
}

import { Link } from 'react-router-dom';
import { Repeat } from 'lucide-react';
import { api, useApi } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { EmptyState, ErrorState } from '@/components/EmptyState';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge, Skeleton } from '@/components/ui/misc';
import { formatDate, formatNumber } from '@/lib/format';
import { today as istToday } from '@/lib/time';
import { notify } from '@/lib/notify';
import { addMonths, dueDate, FREQUENCY_STEP, periodLabel, periodsDue } from '../recurring.logic';
import type { RecurringVoucher } from '../recurring.types';

const STATUS_TONE = { ACTIVE: 'ok', PAUSED: 'warn', ENDED: 'neutral' } as const;
const STATUS_LABEL = { ACTIVE: 'Active', PAUSED: 'Paused', ENDED: 'Ended' } as const;

/** Next due date that hasn't been drafted yet. */
function nextDue(r: RecurringVoucher, today: string): string {
  const due = periodsDue(r, today).find((p) => !r.drafts[p.period]);
  if (due) return due.due;
  let p = r.startMonth;
  while (dueDate(p, r.day) <= today || (r.activeFrom && dueDate(p, r.day) < r.activeFrom)) p = addMonths(p, FREQUENCY_STEP[r.frequency]);
  return dueDate(p, r.day);
}

const amount = (r: RecurringVoucher) => r.lines.reduce((s, l) => s + l.billQty * l.rate, 0);

export function RecurringVouchersPage() {
  const list = useApi(() => api.accounts.recurringVouchers(), []);
  const parties = useApi(() => api.parties.list(), []);
  const today = istToday();
  const partyName = (id: string) => parties.data?.find((p) => p.id === id)?.name ?? '';
  const act = async (fn: () => Promise<RecurringVoucher>, what: string) => {
    try {
      const r = await fn();
      notify.success(`${r.name} ${what}`);
    } catch (e) {
      notify.error(e);
    }
  };
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Accounts" title="Recurring vouchers"
        subtitle="Rent, electricity, security contracts: drafted as Open on each due date for you to enter the Bill No and post. Set one up from a Direct expense with Make recurring." />
      {list.error && <ErrorState message={list.error.message} onRetry={list.reload} />}
      {!list.data ? (
        <Skeleton className="h-48 rounded-2xl" />
      ) : list.data.length === 0 ? (
        <Card><EmptyState icon={<Repeat />} title="No recurring vouchers yet" message="Open a Direct expense and choose Make recurring." /></Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="scrollbar-thin overflow-x-auto">
            <table className="w-full border-collapse text-[13.5px]">
              <thead>
                <tr className="border-b border-line bg-canvas/60 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted">
                  <th scope="col" className="px-4 py-2.5 text-left">Name</th>
                  <th scope="col" className="px-4 py-2.5 text-left">Party</th>
                  <th scope="col" className="px-4 py-2.5 text-left">Frequency</th>
                  <th scope="col" className="px-4 py-2.5 text-right">Amount</th>
                  <th scope="col" className="px-4 py-2.5 text-left">Next due</th>
                  <th scope="col" className="px-4 py-2.5 text-left">Drafted</th>
                  <th scope="col" className="px-4 py-2.5 text-left">Status</th>
                  <th scope="col" className="px-4 py-2.5 text-right"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {list.data.map((r) => {
                  const drafted = Object.keys(r.drafts).sort();
                  const last = drafted.at(-1);
                  return (
                    <tr key={r.id} className="border-b border-line/70" data-testid={`recurring-${r.id}`}>
                      <td className="px-4 py-2.5 font-medium text-ink">{r.name}</td>
                      <td className="px-4 py-2.5 text-ink-2">{partyName(r.partyId)}</td>
                      <td className="px-4 py-2.5 text-ink-2">{r.frequency === 'MONTHLY' ? 'Monthly' : 'Quarterly'}, day {r.day}</td>
                      <td className="num px-4 py-2.5 text-right">{formatNumber(amount(r), 2)}</td>
                      <td className="num px-4 py-2.5 text-ink-2">{r.status === 'ENDED' ? '' : formatDate(nextDue(r, today))}</td>
                      <td className="px-4 py-2.5 text-ink-2">
                        {last ? <Link to={`/accounts/vouchers/${r.drafts[last]}`} className="text-brand hover:underline">{periodLabel(last)}</Link> : 'Not yet'}
                        {drafted.length > 1 && <span className="text-muted"> ({drafted.length} in all)</span>}
                      </td>
                      <td className="px-4 py-2.5"><Badge tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Badge></td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        {r.status === 'ACTIVE' && <Button size="sm" variant="ghost" onClick={() => act(() => api.accounts.pauseRecurring(r.id), 'paused')}>Pause</Button>}
                        {r.status === 'PAUSED' && <Button size="sm" variant="ghost" onClick={() => act(() => api.accounts.resumeRecurring(r.id), 'resumed')}>Resume</Button>}
                        {r.status !== 'ENDED' && <Button size="sm" variant="danger-soft" onClick={() => act(() => api.accounts.endRecurring(r.id), 'ended')}>End</Button>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

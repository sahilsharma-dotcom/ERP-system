import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, Inbox, PauseCircle } from 'lucide-react';
import { api, useApi } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { EmptyState } from '@/components/EmptyState';
import { StatusChip } from '@/components/StatusChip';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Badge } from '@/components/ui/misc';
import { Segmented } from '@/components/ui/tabs';
import { formatDate, formatINR, formatNumber } from '@/lib/format';
import { addDays, today } from '@/lib/time';
import { notify } from '@/lib/notify';
import type { PaymentMode } from '@/types';
import type { PaymentRun } from '../paymentRun.types';

const MODES: { value: PaymentMode; label: string }[] = [
  { value: 'NEFT', label: 'NEFT' }, { value: 'CHEQUE', label: 'Cheque' }, { value: 'UPI', label: 'UPI' }, { value: 'CASH', label: 'Cash' },
];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Payment run (stories 68–69): pick a due date, tick unpaid bills by party, draft one Payment voucher per party. */
export function PaymentRunPage() {
  const [dueBy, setDueBy] = useState(addDays(today(), 7));
  const validDue = DATE_RE.test(dueBy);
  const view = useApi(() => (validDue ? api.accounts.paymentRunCandidates(dueBy) : Promise.resolve(undefined)), [dueBy, validDue]);
  const runs = useApi(() => api.accounts.paymentRuns(), []);
  const [date, setDate] = useState(today());
  const [mode, setMode] = useState<PaymentMode>('NEFT');
  const [reference, setReference] = useState('');
  const [ticked, setTicked] = useState<Record<string, boolean>>({});
  const [made, setMade] = useState<PaymentRun>();
  const [err, setErr] = useState<string>();
  const [pending, setPending] = useState(false);

  const parties = useMemo(() => view.data?.parties ?? [], [view.data]);
  const tickable = useMemo(() => new Map(parties.flatMap((g) => g.bills.filter((b) => !b.held && !b.drafted).map((b) => [b.billId, b.outstanding] as const))), [parties]);
  const chosen = [...tickable.keys()].filter((id) => ticked[id]);
  const total = chosen.reduce((s, id) => s + Math.round((tickable.get(id) ?? 0) * 100), 0) / 100;
  const threshold = view.data?.threshold;

  const draft = async () => {
    setPending(true);
    setErr(undefined);
    try {
      const run = await api.accounts.createPaymentRun({ dueBy, date, mode, reference: reference.trim() || undefined, billIds: chosen });
      setMade(run);
      setTicked({});
      notify.success(run.status === 'PENDING_APPROVAL' ? 'Sent for approval' : 'Payment vouchers drafted', run.no);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setPending(false);
    }
  };

  const post = async (run: PaymentRun) => {
    try {
      const r = await api.accounts.postPaymentRun(run.id);
      if (made?.id === r.id) setMade(r);
      notify.success('Payment run posted', r.no);
    } catch (e) {
      notify.error(e, 'Could not post the run');
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Accounts" title="Payment run" subtitle="Pay every due bill in one go: one Payment voucher per party." />

      <Card>
        <CardBody className="flex flex-wrap items-end gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="run-due">Due by</Label>
            <Input id="run-due" type="date" value={dueBy} onChange={(e) => { setDueBy(e.target.value); setTicked({}); }} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="run-date">Pay on</Label>
            <Input id="run-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-ink-2">Mode</span>
            <Segmented value={mode} onChange={setMode} options={MODES} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="run-ref">Reference</Label>
            <Input id="run-ref" value={reference} placeholder="Run no. if blank" onChange={(e) => setReference(e.target.value)} />
          </div>
        </CardBody>
      </Card>

      {parties.length === 0 ? (
        <EmptyState icon={<Inbox />} title="No unpaid bills due" message={validDue ? `Nothing is due by ${formatDate(dueBy)}.` : 'Pick a due date.'} />
      ) : (
        <Card className="overflow-hidden">
          <table className="w-full border-collapse text-[13.5px]">
            <thead>
              <tr className="border-b border-line bg-canvas/60 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted">
                <th scope="col" className="w-10 px-4 py-2.5"><span className="sr-only">Pay</span></th>
                <th scope="col" className="px-2 py-2.5 text-left">Bill</th>
                <th scope="col" className="px-2 py-2.5 text-left">Dealer inv.</th>
                <th scope="col" className="px-2 py-2.5 text-left">Due</th>
                <th scope="col" className="px-4 py-2.5 text-right">Outstanding</th>
              </tr>
            </thead>
            {parties.map((g) => (
              <tbody key={g.partyId} data-testid={`run-party-${g.partyId}`}>
                <tr className="border-b border-line/70 bg-canvas/40">
                  <td className="px-4 py-2" />
                  <td colSpan={3} className="px-2 py-2 font-semibold text-ink">{g.partyName}</td>
                  <td className="num px-4 py-2 text-right font-semibold">{formatNumber(g.payable, 2)}</td>
                </tr>
                {g.bills.map((b) => {
                  const blocked = b.held || b.drafted;
                  return (
                    <tr key={b.billId} className="border-b border-line/70">
                      <td className="px-4 py-2">
                        <input type="checkbox" aria-label={`Pay ${b.no}`} disabled={blocked} checked={!blocked && !!ticked[b.billId]}
                          onChange={(e) => setTicked((t) => ({ ...t, [b.billId]: e.target.checked }))} />
                      </td>
                      <td className="px-2 py-2">
                        <Link to={b.type === 'DE' ? `/accounts/expense/${b.billId}` : `/procurement/bills/${b.billId}`} className="num font-medium text-brand hover:underline">{b.no}</Link>
                        {b.held && <Badge tone="warn" className="ml-2"><PauseCircle className="size-3" /> {b.holdStatus === 'REJECTED' ? 'Difference rejected' : 'On payment hold'}</Badge>}
                        {b.drafted && <Badge tone="info" className="ml-2">In a draft voucher</Badge>}
                      </td>
                      <td className="num px-2 py-2">{b.billRef ?? '—'}</td>
                      <td className="px-2 py-2">{formatDate(b.dueDate)}</td>
                      <td className="num px-4 py-2 text-right">{formatNumber(b.outstanding, 2)}</td>
                    </tr>
                  );
                })}
              </tbody>
            ))}
          </table>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
            <div className="text-[13.5px] text-ink-2">
              {chosen.length} bill{chosen.length === 1 ? '' : 's'} ticked · <span className="num font-semibold text-ink" data-testid="run-total">{formatINR(total)}</span>
              {threshold !== undefined && total > threshold && <span className="ml-2 text-warn">Above {formatINR(threshold)}: needs the Plant Head's approval</span>}
            </div>
            <div className="flex items-center gap-3">
              {err && <span className="text-[13px] text-bad" role="alert">{err}</span>}
              <Button onClick={() => void draft()} disabled={pending || chosen.length === 0}>Draft payment vouchers</Button>
            </div>
          </div>
        </Card>
      )}

      {made && <RunCard run={made} onPost={post} testId="run-result" />}

      <Card>
        <CardHeader title="Recent runs" icon={<CalendarClock />} />
        <CardBody className="flex flex-col gap-3">
          {(runs.data ?? []).length === 0 ? <p className="text-[13px] text-muted">No payment runs yet.</p>
            : (runs.data ?? []).map((r) => <RunCard key={r.id} run={r} onPost={post} />)}
        </CardBody>
      </Card>
    </div>
  );
}

function RunCard({ run, onPost, testId }: { run: PaymentRun; onPost: (r: PaymentRun) => void; testId?: string }) {
  return (
    <div data-testid={testId} className="rounded-xl border border-line px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13.5px]">
        <span className="num font-semibold text-ink">{run.no}</span>
        <StatusChip status={run.status} />
        <span className="text-muted">Due by {formatDate(run.dueBy)} · {run.mode}</span>
        <span className="num font-semibold">{formatINR(run.total)}</span>
        {run.status === 'OPEN' && <Button size="sm" className="ml-auto" onClick={() => onPost(run)}>Post run</Button>}
      </div>
      {run.approval?.reason && <p className="mt-1 text-[12.5px] text-bad">Rejected: {run.approval.reason}</p>}
      <ul className="mt-2 flex flex-col gap-1 text-[13px]">
        {run.parties.map((p) => (
          <li key={p.partyId} className="flex flex-wrap gap-x-3">
            <span className="font-medium text-ink">{p.partyName}</span>
            <span className="text-muted">{p.bills.map((b) => b.no).join(', ')}</span>
            <span className="num">{formatNumber(p.amount, 2)}</span>
            {p.voucherId && <Link to={`/accounts/vouchers/${p.voucherId}`} className="text-brand hover:underline">Voucher</Link>}
          </li>
        ))}
      </ul>
    </div>
  );
}

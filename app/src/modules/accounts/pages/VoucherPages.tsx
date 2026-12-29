import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { FileText, Plus } from 'lucide-react';
import { api, useApi } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { EmptyState, ErrorState } from '@/components/EmptyState';
import { StatusChip } from '@/components/StatusChip';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/misc';
import { formatDate, formatNumber } from '@/lib/format';
import { amt, VOUCHER_TYPE_LABELS } from '../components/bits';
import { SOURCE_LINKS } from '../service';
import { ReceiptDetails } from '../components/ReceiptDetails';
import type { Voucher } from '../types';
import { PaymentAdjustments } from '../components/PaymentAdjustments';
import { ExpenseDetail } from '../components/ExpenseDetail';
import { VoucherActions } from '../components/VoucherActions';
import { RecurringBar } from '../components/RecurringBits';

const total = (v: Voucher) => v.lines.reduce((s, l) => s + l.debit, 0);

export function VouchersPage() {
  const list = useApi(() => api.accounts.vouchers(), []);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Accounts" title="Vouchers" subtitle="Every voucher at this plant, newest first"
        actions={<>
          <Button asChild variant="secondary"><Link to="/accounts/payments/new"><Plus /> Payment voucher</Link></Button>
          <Button asChild variant="secondary"><Link to="/accounts/expense/new"><Plus /> Direct expense</Link></Button>
          <Button asChild><Link to="/accounts/journal/new"><Plus /> Journal voucher</Link></Button>
        </>} />
      {list.error && <ErrorState message={list.error.message} onRetry={list.reload} />}
      {!list.data ? (
        <Skeleton className="h-48 rounded-2xl" />
      ) : list.data.length === 0 ? (
        <Card><EmptyState icon={<FileText />} title="No vouchers yet" message="Post a Journal voucher to start the books." /></Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="scrollbar-thin overflow-x-auto">
            <table className="w-full border-collapse text-[13.5px]">
              <thead>
                <tr className="border-b border-line bg-canvas/60 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted">
                  <th scope="col" className="px-4 py-2.5 text-left">Doc No</th>
                  <th scope="col" className="px-4 py-2.5 text-left">Date</th>
                  <th scope="col" className="px-4 py-2.5 text-left">Type</th>
                  <th scope="col" className="px-4 py-2.5 text-left">Narration</th>
                  <th scope="col" className="px-4 py-2.5 text-right">Amount</th>
                  <th scope="col" className="px-4 py-2.5 text-left">Status</th>
                </tr>
              </thead>
              <tbody>
                {list.data.map((v) => (
                  <tr key={v.id} className="border-b border-line/70 hover:bg-brand-soft/40">
                    <td className="px-4 py-2.5"><Link to={`/accounts/vouchers/${v.id}`} className="num font-medium text-brand hover:underline">{v.no ?? 'Draft'}</Link></td>
                    <td className="num px-4 py-2.5 text-ink-2">{formatDate(v.date)}</td>
                    <td className="px-4 py-2.5 text-ink-2">{VOUCHER_TYPE_LABELS[v.type] ?? v.type}</td>
                    <td className="px-4 py-2.5 text-ink-2">{v.narration ?? ''}</td>
                    <td className="num px-4 py-2.5 text-right">{formatNumber(total(v), 2)}</td>
                    <td className="px-4 py-2.5"><StatusChip status={v.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

export function VoucherViewPage() {
  const { id = '' } = useParams<{ id: string }>();
  const v = useApi(() => api.accounts.voucher(id), [id]);
  const accounts = useApi(() => api.accounts.list({ includeInactive: true }), []);
  const names = useMemo(() => new Map((accounts.data ?? []).map((a) => [a.id, a.name])), [accounts.data]);
  if (v.error) return <ErrorState message={v.error.message} onRetry={v.reload} />;
  if (!v.data) return <Skeleton className="h-64 rounded-2xl" />;
  const x = v.data;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow={`${VOUCHER_TYPE_LABELS[x.type] ?? x.type} voucher`} title={x.no ?? 'Draft voucher'}
        subtitle={<span className="inline-flex items-center gap-2">{formatDate(x.date)} <StatusChip status={x.status} /></span>}
        breadcrumbs={[{ label: 'Vouchers', to: '/accounts/vouchers' }, { label: x.no ?? 'Draft' }]} />
      {x.narration && <Card className="p-4 text-[14px] text-ink-2">{x.narration}</Card>}
      {x.origin && <OriginLine origin={x.origin} />}
      {x.payment && <PaymentAdjustments payment={x.payment} partyName={names.get(`party:${x.payment.partyId}`)} />}
      {x.receipt && <ReceiptDetails receipt={x.receipt} />}
      {x.type === 'DE' && <ExpenseDetail v={x} />}
      <RecurringBar v={x} />
      <Card className="overflow-hidden">
        <table className="w-full border-collapse text-[13.5px]">
          <thead>
            <tr className="border-b border-line bg-canvas/60 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted">
              <th scope="col" className="px-4 py-2.5 text-left">Account</th>
              <th scope="col" className="px-4 py-2.5 text-right">Debit</th>
              <th scope="col" className="px-4 py-2.5 text-right">Credit</th>
            </tr>
          </thead>
          <tbody>
            {x.lines.map((l, i) => (
              <tr key={i} className="border-b border-line/70">
                <td className="px-4 py-2.5">
                  <Link to={`/accounts/statement/${l.accountId}`} className="font-medium text-ink hover:text-brand hover:underline">{names.get(l.accountId) ?? l.accountId}</Link>
                  {l.narration && <p className="text-[12px] text-muted">{l.narration}</p>}
                </td>
                <td className="num px-4 py-2.5 text-right">{amt(l.debit)}</td>
                <td className="num px-4 py-2.5 text-right">{amt(l.credit)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-line-strong bg-canvas/60 font-semibold text-ink">
              <td className="px-4 py-3">Total</td>
              <td className="num px-4 py-3 text-right">{formatNumber(total(x), 2)}</td>
              <td className="num px-4 py-3 text-right">{formatNumber(x.lines.reduce((s, l) => s + l.credit, 0), 2)}</td>
            </tr>
          </tfoot>
        </table>
      </Card>
      <VoucherActions v={x} />
    </div>
  );
}

/** "Against PLX/PB/26-27/0001": the document a voucher was raised from (ticket 06). */
function OriginLine({ origin }: { origin: NonNullable<Voucher['origin']> }) {
  const href = SOURCE_LINKS[origin.type]?.(origin.id);
  const label = origin.no ?? origin.id;
  return (
    <p className="text-[13.5px] text-ink-2" data-testid="voucher-origin">
      Against {href ? <Link to={href} className="num font-medium text-brand hover:underline">{label}</Link> : <span className="num">{label}</span>}
    </p>
  );
}

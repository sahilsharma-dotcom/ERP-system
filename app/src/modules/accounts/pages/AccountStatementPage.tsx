import { useMemo } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BookOpenText, Sigma } from 'lucide-react';
import { api, useApi } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { EmptyState, ErrorState } from '@/components/EmptyState';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { Input, Label } from '@/components/ui/input';
import { Badge, Skeleton } from '@/components/ui/misc';
import { Button } from '@/components/ui/button';
import { downloadCsv } from '@/components/DataTable';
import { formatDate } from '@/lib/format';
import { amt, balanceText, HEAD_LABELS, VOUCHER_TYPE_LABELS } from '../components/bits';

export function AccountStatementPage() {
  const { accountId = '' } = useParams<{ accountId?: string }>();
  const [search, setSearch] = useSearchParams();
  const navigate = useNavigate();
  const from = search.get('from') ?? '';
  const to = search.get('to') ?? '';
  const accounts = useApi(() => api.accounts.list({ includeInactive: true }), []);
  const stmt = useApi(() => (accountId ? api.accounts.statement({ accountId, from: from || undefined, to: to || undefined }) : Promise.resolve(undefined)), [accountId, from, to]);
  const s = stmt.data;

  const options = useMemo(() => (accounts.data ?? []).map((a) => ({ value: a.id, label: `${a.name} · ${HEAD_LABELS[a.head]}${a.active ? '' : ' (inactive)'}` })), [accounts.data]);

  const setParam = (k: 'from' | 'to', v: string) => {
    const next = new URLSearchParams(search);
    if (v) next.set(k, v); else next.delete(k);
    setSearch(next, { replace: true });
  };

  const exportCsv = () => {
    if (!s) return;
    downloadCsv(`statement-${s.account.name}`, ['Date', 'Voucher type', 'Voucher no.', 'Narration', 'Debit', 'Credit', 'Balance'], [
      ['', '', '', 'Opening balance', '', '', balanceText(s.opening)],
      ...s.rows.map((r) => [r.date, VOUCHER_TYPE_LABELS[r.sourceType] ?? r.sourceType, r.voucherNo ?? r.sourceId, r.narration ?? '', amt(r.debit), amt(r.credit), balanceText(r.balance)]),
      ['', '', '', 'Closing balance', amt(s.totalDebit), amt(s.totalCredit), balanceText(s.closing)],
    ]);
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Accounts" title="Account statement"
        subtitle={s ? `${s.account.name} · ${HEAD_LABELS[s.account.head]}` : 'Opening balance, every entry with its voucher, running and closing balance'}
        breadcrumbs={[{ label: 'Chart of accounts', to: '/accounts' }, { label: 'Statement' }]}
        actions={<Button variant="secondary" onClick={exportCsv} disabled={!s?.rows.length}>Export CSV</Button>} />

      <Card className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="flex flex-col gap-1.5 xl:col-span-2">
          <Label htmlFor="stmt-account">Account</Label>
          <Select id="stmt-account" value={accountId} onChange={(e) => navigate(`/accounts/statement/${e.target.value}${search.toString() ? `?${search}` : ''}`)}
            placeholder="Pick an account" options={options} />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5 xl:col-span-2">
          <Label>Date range</Label>
          <div className="flex items-center gap-2">
            <Input type="date" className="min-w-0" aria-label="From date" value={from} onChange={(e) => setParam('from', e.target.value)} />
            <Input type="date" className="min-w-0" aria-label="To date" value={to} onChange={(e) => setParam('to', e.target.value)} />
          </div>
        </div>
      </Card>

      {stmt.error && <ErrorState message={stmt.error.message} onRetry={stmt.reload} />}

      {s ? (
        <Card className="overflow-hidden">
          <div className="scrollbar-thin overflow-x-auto">
            <table className="w-full border-collapse text-[13.5px]">
              <thead>
                <tr className="border-b border-line bg-canvas/60 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted">
                  <th scope="col" className="px-4 py-2.5 text-left">Date</th>
                  <th scope="col" className="px-4 py-2.5 text-left">Voucher</th>
                  <th scope="col" className="px-4 py-2.5 text-left">Narration</th>
                  <th scope="col" className="px-4 py-2.5 text-right">Debit</th>
                  <th scope="col" className="px-4 py-2.5 text-right">Credit</th>
                  <th scope="col" className="px-4 py-2.5 text-right">Balance</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-line/70 bg-canvas/40">
                  <td className="px-4 py-2.5" colSpan={5}>
                    <span className="inline-flex items-center gap-2 font-medium text-ink-2"><Sigma className="size-3.5" /> Opening balance{from ? ` as of ${formatDate(from)}` : ''}</span>
                  </td>
                  <td data-testid="stmt-opening" className="num px-4 py-2.5 text-right font-semibold text-ink">{balanceText(s.opening)}</td>
                </tr>
                {s.rows.map((r) => (
                  <tr key={r.postingId} className="border-b border-line/70 hover:bg-brand-soft/40">
                    <td className="num whitespace-nowrap px-4 py-3 text-ink-2">{formatDate(r.date)}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="brand">{VOUCHER_TYPE_LABELS[r.sourceType] ?? r.sourceType}</Badge>
                        {r.href ? <Link to={r.href} className="num font-medium text-brand hover:underline">{r.voucherNo ?? r.sourceId}</Link> : <span className="num text-ink-2">{r.voucherNo ?? r.sourceId}</span>}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-ink-2">{r.narration ?? ''}</td>
                    <td className="num px-4 py-3 text-right">{amt(r.debit)}</td>
                    <td className="num px-4 py-3 text-right">{amt(r.credit)}</td>
                    <td data-testid="stmt-balance" className="num px-4 py-3 text-right font-semibold text-ink">{balanceText(r.balance)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-line-strong bg-canvas/60 font-semibold text-ink">
                  <td className="px-4 py-3" colSpan={3}>Closing balance{to ? ` as of ${formatDate(to)}` : ''}</td>
                  <td className="num px-4 py-3 text-right">{amt(s.totalDebit)}</td>
                  <td className="num px-4 py-3 text-right">{amt(s.totalCredit)}</td>
                  <td data-testid="stmt-closing" className="num px-4 py-3 text-right">{balanceText(s.closing)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          {s.rows.length === 0 && <EmptyState icon={<BookOpenText />} message="No entries in this period" className="border-0" />}
        </Card>
      ) : stmt.loading ? (
        <Skeleton className="h-64 rounded-2xl" />
      ) : (
        <Card><EmptyState icon={<BookOpenText />} title="Pick an account" message="Choose an account to see its entries and running balance." /></Card>
      )}
    </div>
  );
}

import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FileText, IndianRupee, Plus, Send, Trophy } from 'lucide-react';
import { useApi } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { DataTable, type Column } from '@/components/DataTable';
import { StatusChip } from '@/components/StatusChip';
import { Button } from '@/components/ui/button';
import { formatDate, formatINR, formatINRCompact } from '@/lib/format';
import { daysBetween, today } from '@/lib/time';
import { cn } from '@/lib/utils';
import type { QuoteStatus } from '@/types';
import { salesApi } from './api';
import type { QuoteSummary } from './quotes.service';

const FILTERS: { value: QuoteStatus | 'ALL'; label: string }[] = [
  { value: 'ALL', label: 'All' }, { value: 'DRAFT', label: 'Draft' }, { value: 'SENT', label: 'Sent' }, { value: 'ACCEPTED', label: 'Accepted' }, { value: 'EXPIRED', label: 'Expired' },
];

/** S-71: quotations list with status filter counts. */
export function QuotesPage() {
  const nav = useNavigate();
  const all = useApi(() => salesApi.quoteSummaries(), []);
  const [filter, setFilter] = useState<QuoteStatus | 'ALL'>('ALL');
  const rows = useMemo(() => (all.data ?? []).filter((q) => filter === 'ALL' || q.status === filter), [all.data, filter]);
  const count = (s: QuoteStatus | 'ALL') => (all.data ?? []).filter((q) => s === 'ALL' || q.status === s).length;
  const open = (all.data ?? []).filter((q) => q.status === 'DRAFT' || q.status === 'SENT');
  const won = (all.data ?? []).filter((q) => q.status === 'ACCEPTED');
  const t = today();

  const columns: Column<QuoteSummary>[] = [
    { key: 'no', header: 'Quote no.', accessor: (q) => q.quoteNo, cell: (q) => <span className="num font-semibold text-ink">{q.quoteNo}</span> },
    { key: 'customer', header: 'Customer', accessor: (q) => q.customerName, cell: (q) => (
      <div><div className="font-medium text-ink">{q.customerName}</div><div className="text-[12px] text-muted">{q.lines.length} line{q.lines.length === 1 ? '' : 's'} · {q.interState ? 'IGST' : 'CGST + SGST'}</div></div>
    ) },
    { key: 'date', header: 'Date', accessor: (q) => q.date, cell: (q) => formatDate(q.date) },
    { key: 'valid', header: 'Valid until', accessor: (q) => q.validUntil, cell: (q) => {
      const d = daysBetween(t, q.validUntil);
      return <div><div>{formatDate(q.validUntil)}</div>{(q.status === 'DRAFT' || q.status === 'SENT') && <div className={cn('text-[12px]', d <= 3 ? 'font-semibold text-warn' : 'text-muted')}>{d} day{d === 1 ? '' : 's'} left</div>}</div>;
    } },
    { key: 'total', header: 'Value', align: 'right', accessor: (q) => q.total, cell: (q) => <span className="font-semibold text-ink">{formatINR(q.total, 0)}</span> },
    { key: 'status', header: 'Status', accessor: (q) => q.status, cell: (q) => <StatusChip status={q.status} /> },
    { key: 'so', header: 'SO', accessor: (q) => (q.soId ? 'Yes' : ''), cell: (q) => (q.soId ? <Link to={`/sales/orders/${q.soId}`} onClick={(e) => e.stopPropagation()} className="text-[12.5px] font-semibold text-brand hover:underline">View SO</Link> : <span className="text-faint">—</span>) },
  ];

  return (
    <div data-testid="page-quotes" className="flex flex-col gap-6">
      <PageHeader eyebrow="Sales" title="Quotations" subtitle="Price, send and win — then convert to a sales order in one click."
        actions={<Button asChild><Link to="/sales/quotes/new"><Plus /> New quote</Link></Button>} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Stat icon={<Send />} label="Open quotes" value={String(open.length)} hint={formatINRCompact(open.reduce((s, q) => s + q.total, 0))} tone="info" />
        <Stat icon={<Trophy />} label="Accepted" value={String(won.length)} hint={formatINRCompact(won.reduce((s, q) => s + q.total, 0))} tone="ok" />
        <Stat icon={<IndianRupee />} label="Win rate" value={(all.data?.length ?? 0) ? `${Math.round((won.length / all.data!.length) * 100)}%` : '—'} hint="accepted of all quotes" tone="violet" />
      </div>
      <DataTable data={rows} columns={columns} rowKey={(q) => q.id} loading={all.loading} csvName="quotes" onRowClick={(q) => nav(`/sales/quotes/${q.id}`)}
        emptyMessage="No quotes here yet" emptyIcon={<FileText />} initialSort={{ key: 'no', desc: true }}
        toolbar={
          <div role="radiogroup" aria-label="Status filter" className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-line bg-canvas p-1">
            {FILTERS.map((f) => (
              <button key={f.value} type="button" role="radio" aria-checked={filter === f.value} onClick={() => setFilter(f.value)}
                className={cn('inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium transition-all', filter === f.value ? 'bg-surface text-ink shadow-[var(--shadow-card)]' : 'text-muted hover:text-ink')}>
                {f.label}<span className="num rounded bg-ink/[0.06] px-1 text-[11px] font-semibold">{count(f.value)}</span>
              </button>
            ))}
          </div>
        } />
    </div>
  );
}

function Stat({ icon, label, value, hint, tone }: { icon: React.ReactNode; label: string; value: string; hint: string; tone: 'info' | 'ok' | 'violet' }) {
  const cls = { info: 'bg-info-soft text-info', ok: 'bg-ok-soft text-ok', violet: 'bg-violet-soft text-violet' }[tone];
  return (
    <div className="card flex items-center gap-4 p-4">
      <span className={cn('grid size-11 place-items-center rounded-2xl [&_svg]:size-5', cls)}>{icon}</span>
      <div>
        <div className="text-[12.5px] font-medium text-muted">{label}</div>
        <div className="num font-display text-[22px] font-bold leading-tight text-ink">{value}</div>
        <div className="num text-[12px] text-muted">{hint}</div>
      </div>
    </div>
  );
}

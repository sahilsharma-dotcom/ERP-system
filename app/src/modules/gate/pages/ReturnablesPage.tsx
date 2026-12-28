import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CalendarClock, PackageOpen, Plus, RotateCcw } from 'lucide-react';
import { api, useApi, useSession } from '@/api';
import { canAccess, matchRoute } from '@/app/routes.registry';
import { PageHeader } from '@/components/PageHeader';
import { DataTable, type Column } from '@/components/DataTable';
import { StatusChip } from '@/components/StatusChip';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/tabs';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { ReturnableRow } from '../service';

type View = 'open' | 'overdue' | 'pending' | 'all';

/** S-82: returnable passes, what is outside and what is late. */
export function ReturnablesPage() {
  const nav = useNavigate();
  const session = useSession();
  const [sp] = useSearchParams();
  const [view, setView] = useState<View>(sp.get('overdue') ? 'overdue' : 'open');
  const { data, loading } = useApi(() => api.gate.returnables(), []);
  const rows = useMemo(() => data ?? [], [data]);
  const canCreate = (() => { const r = matchRoute('/gate/returnable/new'); return !!r && canAccess(r, session); })();

  const counts = useMemo(() => ({
    out: rows.filter((r) => r.status === 'OUT' || r.status === 'PARTLY_RETURNED').length,
    overdue: rows.filter((r) => r.overdue).length,
    pending: rows.filter((r) => r.status === 'PENDING_APPROVAL' || r.status === 'APPROVED').length,
  }), [rows]);

  const shown = rows.filter((r) =>
    view === 'all' ? true
      : view === 'overdue' ? r.overdue
        : view === 'pending' ? r.status === 'PENDING_APPROVAL' || r.status === 'APPROVED'
          : r.status === 'OUT' || r.status === 'PARTLY_RETURNED');

  const columns: Column<ReturnableRow>[] = [
    { key: 'passNo', header: 'Pass no.', accessor: (r) => r.passNo, cell: (r) => <span className="num font-semibold text-ink">{r.passNo}</span> },
    { key: 'party', header: 'Party', accessor: (r) => r.partyName, cell: (r) => <span className="font-medium text-ink">{r.partyName}</span> },
    { key: 'items', header: 'Items', accessor: (r) => r.items.map((i) => `${i.desc} ×${i.qty}`).join(', '),
      cell: (r) => <span className="line-clamp-1 max-w-64">{r.items.map((i) => `${i.desc}${i.mark ? ` (${i.mark})` : ''} ×${i.qty}`).join(', ')}</span> },
    { key: 'pending', header: 'Still out', align: 'right', accessor: (r) => (r.status === 'OUT' || r.status === 'PARTLY_RETURNED' ? r.pendingQty : 0) },
    { key: 'outAt', header: 'Went out', accessor: (r) => r.outAt ?? '', cell: (r) => (r.outAt ? formatDate(r.outAt) : '—') },
    { key: 'back', header: 'Back by', accessor: (r) => r.expectedReturn ?? '',
      cell: (r) => <span className={cn('inline-flex items-center gap-1', r.overdue && 'font-semibold text-bad')}>{r.overdue && <AlertTriangle className="size-3.5" />}{formatDate(r.expectedReturn)}{r.overdue && <span className="num text-[12px]">· {r.daysOverdue} d late</span>}</span> },
    { key: 'status', header: 'Status', accessor: (r) => r.status, cell: (r) => <StatusChip status={r.overdue ? 'OVERDUE' : r.status} /> },
  ];

  return (
    <div className="mx-auto w-full max-w-6xl">
      <PageHeader eyebrow="Gate · Returnable" title="Returnable gate passes" subtitle="Dies, rollers and parts sent out for repair — and when they are due back."
        breadcrumbs={[{ label: 'Gate', to: '/gate' }, { label: 'Returnables' }]}
        actions={canCreate && <Button onClick={() => nav('/gate/returnable/new')}><Plus /> New returnable pass</Button>} />

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Stat icon={<RotateCcw />} tone="violet" label="Out for repair" value={counts.out} onClick={() => setView('open')} />
        <Stat icon={<AlertTriangle />} tone="bad" label="Overdue" value={counts.overdue} onClick={() => setView('overdue')} testId="stat-overdue" />
        <Stat icon={<CalendarClock />} tone="warn" label="Awaiting approval / gate" value={counts.pending} onClick={() => setView('pending')} />
      </div>

      <DataTable data={shown} columns={columns} rowKey={(r) => r.id} loading={loading} csvName="returnable-passes" onRowClick={(r) => nav(`/gate/returnable/${r.id}`)}
        rowClassName={(r) => (r.overdue ? 'bg-bad-soft/70 hover:!bg-bad-soft' : undefined)} emptyIcon={<PackageOpen />} initialSort={{ key: 'back' }}
        emptyMessage={view === 'overdue' ? 'Nothing is overdue. Everything sent out is due back later.' : 'No returnable passes here.'}
        toolbar={<Segmented<View> size="sm" value={view} onChange={setView} options={[{ value: 'open', label: 'Out' }, { value: 'overdue', label: 'Overdue' }, { value: 'pending', label: 'Not yet out' }, { value: 'all', label: 'All' }]} />} />

      <p className="mt-4 text-[12.5px] text-muted">Rows in red are past their expected return date. <Link to="/gate/register?type=RETURNABLE" className="font-semibold text-brand hover:underline">Open in the register →</Link></p>
    </div>
  );
}

function Stat({ icon, label, value, tone, onClick, testId }: { icon: JSX.Element; label: string; value: number; tone: 'violet' | 'bad' | 'warn'; onClick: () => void; testId?: string }) {
  const t = { violet: 'bg-violet-soft text-violet', bad: 'bg-bad-soft text-bad', warn: 'bg-warn-soft text-warn' }[tone];
  return (
    <button type="button" onClick={onClick} data-testid={testId} className="card card-hover flex items-center gap-4 p-5 text-left">
      <span className={cn('grid size-11 place-items-center rounded-2xl [&_svg]:size-5', t)}>{icon}</span>
      <span>
        <span className="block text-[12.5px] font-medium text-muted">{label}</span>
        <span className={cn('num block font-display text-[28px] font-bold leading-tight', tone === 'bad' && value > 0 ? 'text-bad' : 'text-ink')}>{value}</span>
      </span>
    </button>
  );
}

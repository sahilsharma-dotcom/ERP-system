import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, ClipboardList, Printer, RotateCcw } from 'lucide-react';
import { api, useApi } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { DataTable, type Column } from '@/components/DataTable';
import { StatusChip } from '@/components/StatusChip';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/misc';
import { formatDate, formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { GatePassStatus, GatePassType } from '@/types';
import { approverLabel, DocLink, TYPE_OPTIONS, TypeBadge } from '../components/bits';
import type { RegisterRow } from '../service';

const STATUSES: GatePassStatus[] = ['INSIDE', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'OUT', 'PARTLY_RETURNED', 'CLOSED', 'CANCELLED'];
const STATUS_LABEL: Record<GatePassStatus, string> = {
  INSIDE: 'Inside', PENDING_APPROVAL: 'Pending approval', APPROVED: 'Approved', REJECTED: 'Rejected', OUT: 'Out (returnable)',
  PARTLY_RETURNED: 'Partly returned', CLOSED: 'Closed', CANCELLED: 'Cancelled',
};

/** S-83: one register of every gate pass, for audit. */
export function GateRegisterPage() {
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const [type, setType] = useState<GatePassType | ''>((sp.get('type') as GatePassType | null) ?? '');
  const [status, setStatus] = useState<GatePassStatus | ''>('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(sp.get('overdue') === '1');
  const { data, loading } = useApi(() => api.gate.register({ type, status, from: from || undefined, to: to || undefined, overdueOnly }), [type, status, from, to, overdueOnly]);
  const rows = data ?? [];
  const filtered = !!(type || status || from || to || overdueOnly);

  const columns: Column<RegisterRow>[] = [
    { key: 'passNo', header: 'Pass no.', accessor: (r) => r.passNo, cell: (r) => <span className="num font-semibold text-ink">{r.passNo}</span> },
    { key: 'type', header: 'Type', accessor: (r) => r.typeLabel, cell: (r) => <TypeBadge type={r.type} /> },
    { key: 'date', header: 'Date', accessor: (r) => r.date, cell: (r) => <span className="num whitespace-nowrap">{formatDate(r.date)}</span>, csv: (r) => formatDate(r.date) },
    { key: 'vehicle', header: 'Vehicle', accessor: (r) => r.vehicleNo ?? '', cell: (r) => (r.vehicleNo ? <span className="num font-mono font-semibold text-ink">{r.vehicleNo}</span> : '—') },
    { key: 'party', header: 'Party', accessor: (r) => r.partyName, cell: (r) => <span className="line-clamp-1 max-w-56">{r.partyName}</span> },
    { key: 'doc', header: 'Linked doc', accessor: (r) => r.doc?.no ?? '', cell: (r) => (r.doc ? <DocLink doc={r.doc} /> : '—') },
    { key: 'in', header: 'In', accessor: (r) => r.inAt ?? '', cell: (r) => <span className="num whitespace-nowrap">{r.inAt ? formatDateTime(r.inAt) : '—'}</span>, csv: (r) => (r.inAt ? formatDateTime(r.inAt) : '') },
    { key: 'out', header: 'Out', accessor: (r) => r.outAt ?? '', cell: (r) => <span className="num whitespace-nowrap">{r.outAt ? formatDateTime(r.outAt) : '—'}</span>, csv: (r) => (r.outAt ? formatDateTime(r.outAt) : '') },
    { key: 'status', header: 'Status', accessor: (r) => (r.overdue ? 'OVERDUE' : r.status), cell: (r) => <StatusChip status={r.overdue ? 'OVERDUE' : r.status} /> },
    { key: 'approvedBy', header: 'Approved by', accessor: (r) => approverLabel(r.approvedBy) },
  ];

  const reset = () => { setType(''); setStatus(''); setFrom(''); setTo(''); setOverdueOnly(false); };

  return (
    <div className="mx-auto w-full max-w-7xl">
      <PageHeader eyebrow="Gate" title="Gate pass register" subtitle="Every inward, outward, returnable and scrap pass through the gate."
        breadcrumbs={[{ label: 'Gate', to: '/gate' }, { label: 'Register' }]}
        actions={<Button variant="secondary" onClick={() => window.print()} className="no-print"><Printer /> Print</Button>} />

      <section aria-label="Filters" className="card no-print mb-5 grid grid-cols-2 items-end gap-4 p-4 md:grid-cols-[repeat(4,minmax(0,1fr))_auto_auto]">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="reg-type">Type</Label>
          <Select id="reg-type" value={type} onChange={(e) => setType(e.target.value as GatePassType | '')} placeholder="All types" options={TYPE_OPTIONS} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="reg-status">Status</Label>
          <Select id="reg-status" value={status} onChange={(e) => setStatus(e.target.value as GatePassStatus | '')} placeholder="All statuses" options={STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="reg-from">From</Label>
          <Input id="reg-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="reg-to">To</Label>
          <Input id="reg-to" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
        </div>
        <div className={cn('flex h-10 items-center rounded-xl px-3', overdueOnly ? 'bg-bad-soft' : 'bg-canvas')}>
          <Switch id="reg-overdue" checked={overdueOnly} onCheckedChange={setOverdueOnly} label={<span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] font-medium"><AlertTriangle className={cn('size-3.5', overdueOnly ? 'text-bad' : 'text-faint')} />Overdue returnable</span>} />
        </div>
        <Button variant="ghost" onClick={reset} disabled={!filtered}><RotateCcw /> Reset</Button>
      </section>

      <DataTable data={rows} columns={columns} rowKey={(r) => r.id} loading={loading} csvName="gate-pass-register" pageSize={25} dense
        searchPlaceholder="Search pass, vehicle, party…" emptyIcon={<ClipboardList />} emptyMessage={filtered ? 'No gate passes match these filters.' : 'No gate passes yet.'}
        rowClassName={(r) => (r.overdue ? 'bg-bad-soft/70' : undefined)}
        onRowClick={(r) => nav(r.type === 'RETURNABLE' ? `/gate/returnable/${r.id}` : `/gate/out/${r.id}`)}
        toolbar={<span className="num text-[12.5px] text-muted">{rows.length} pass{rows.length === 1 ? '' : 'es'}</span>} />
    </div>
  );
}

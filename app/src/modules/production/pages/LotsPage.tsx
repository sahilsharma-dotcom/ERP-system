import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Boxes, Clock, Lock, ShieldCheck, ShieldX } from 'lucide-react';
import { api, useApi, useSession } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { DataTable, type Column } from '@/components/DataTable';
import { StatusChip } from '@/components/StatusChip';
import { KpiTile } from '@/components/KpiTile';
import { Segmented } from '@/components/ui/tabs';
import { formatDate, formatNumber } from '@/lib/format';
import type { QcStatus } from '@/types';
import type { LotRow } from '../service';

type Filter = 'ALL' | QcStatus;

/** S-24: every production lot with its QC status, zone and what remains. */
export function LotsPage() {
  const session = useSession();
  const navigate = useNavigate();
  const [qc, setQc] = useState<Filter>('ALL');
  const { data, loading } = useApi(() => api.production.lots(), [session?.plant]);
  const all = useMemo(() => data ?? [], [data]);
  const rows = useMemo(() => (qc === 'ALL' ? all : all.filter((l) => l.qcStatus === qc)), [all, qc]);
  const count = (s: QcStatus) => all.filter((l) => l.qcStatus === s).length;

  const columns: Column<LotRow>[] = [
    { key: 'lotNo', header: 'Lot no.', accessor: (r) => r.lotNo, cell: (r) => <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-mono text-[12.5px] font-semibold text-ink">{r.blocked && <Lock className="size-3.5 text-warn" aria-label="Blocked" />}{r.lotNo}</span> },
    { key: 'item', header: 'Item', accessor: (r) => r.itemName, cell: (r) => <span className="whitespace-nowrap">{r.itemName}{r.rework && <span className="ml-1.5 rounded bg-violet-soft px-1.5 py-px text-[11px] font-semibold text-violet">Rework</span>}</span> },
    { key: 'grade', header: 'Grade', accessor: (r) => r.gradeName ?? '' },
    { key: 'qty', header: 'Kg', align: 'right', accessor: (r) => r.qty, cell: (r) => `${formatNumber(r.qty)}${r.uom === 'kg' ? '' : ` ${r.uom}`}` },
    { key: 'produced', header: 'Produced', accessor: (r) => r.producedAt, cell: (r) => <span className="num whitespace-nowrap">{formatDate(r.shiftDate ?? r.producedAt)}{r.shift && <span className="text-muted"> · {r.shift}</span>}</span> },
    { key: 'machine', header: 'Machine', accessor: (r) => r.machineName ?? '' },
    { key: 'qc', header: 'QC', accessor: (r) => r.qcStatus, cell: (r) => <StatusChip status={r.qcStatus} /> },
    { key: 'zone', header: 'Zone', accessor: (r) => r.zoneName },
    { key: 'remaining', header: 'Remaining', align: 'right', accessor: (r) => r.remaining, cell: (r) => <span className={r.remaining === 0 ? 'text-faint' : 'font-semibold text-ink'}>{formatNumber(r.remaining)}</span> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Production" title="Lots" subtitle="Production lots, their QC status and where they are now." />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiTile label="QC pending" value={count('PENDING')} decimals={0} icon={<Clock />} band={count('PENDING') ? 'AMBER' : 'GREEN'} onClick={() => setQc('PENDING')} />
        <KpiTile label="On hold" value={count('HOLD')} decimals={0} icon={<Lock />} band={count('HOLD') ? 'RED' : 'GREEN'} onClick={() => setQc('HOLD')} />
        <KpiTile label="Passed" value={count('PASSED')} decimals={0} icon={<ShieldCheck />} onClick={() => setQc('PASSED')} />
        <KpiTile label="Failed" value={count('FAILED')} decimals={0} icon={<ShieldX />} onClick={() => setQc('FAILED')} />
      </div>
      <DataTable data={rows} columns={columns} rowKey={(r) => r.id} loading={loading} pageSize={15} csvName="lots" searchPlaceholder="Search lot, item, machine…"
        onRowClick={(r) => navigate(`/production/lots/${r.id}`)} emptyMessage="No lots yet — they are created when a shift log is submitted" emptyIcon={<Boxes />}
        toolbar={<Segmented<Filter> size="sm" value={qc} onChange={setQc} options={[{ value: 'ALL', label: 'All' }, { value: 'PENDING', label: 'Pending' }, { value: 'HOLD', label: 'Hold' }, { value: 'PASSED', label: 'Passed' }, { value: 'FAILED', label: 'Failed' }]} />} />
    </div>
  );
}

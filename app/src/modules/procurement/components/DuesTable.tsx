import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Wallet } from 'lucide-react';
import { DataTable, type Column } from '@/components/DataTable';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/misc';
import { StatusChip } from '@/components/StatusChip';
import { formatDate, formatINR } from '@/lib/format';
import type { DueRow } from '../service';
import { PaymentDialog } from './PaymentDialog';

export function BucketBadge({ bucket }: { bucket: DueRow['bucket'] }) {
  if (bucket === 'OVERDUE') return <span data-tone="bad-strong" className="inline-flex h-6 items-center gap-1.5 rounded-full bg-[#9f1d22] px-2.5 text-[12px] font-semibold text-white"><span className="size-1.5 rounded-full bg-white" />Overdue</span>;
  if (bucket === 'DUE_TODAY') return <Badge tone="bad" dot>Due today</Badge>;
  return <Badge tone="info" dot>Upcoming</Badge>;
}

export function DuesTable({ rows, loading, showDealer = true }: { rows: DueRow[]; loading?: boolean; showDealer?: boolean }) {
  const [pay, setPay] = useState<DueRow | null>(null);
  const cols: Column<DueRow>[] = [
    { key: 'billNo', header: 'Bill no.', accessor: (r) => r.billNo, cell: (r) => (
      <div className="flex items-center gap-2"><Link to={`/procurement/bills/${r.billId}`} className="font-semibold text-ink hover:text-brand" onClick={(e) => e.stopPropagation()}>{r.billNo}</Link>{r.rcm && <Badge tone="warn">RCM</Badge>}</div>
    ) },
    ...(showDealer ? [{ key: 'dealer', header: 'Dealer', accessor: (r: DueRow) => r.dealerName } as Column<DueRow>] : []),
    { key: 'date', header: 'Bill date', accessor: (r) => r.date, cell: (r) => formatDate(r.date) },
    { key: 'due', header: 'Due', accessor: (r) => r.dueDate, cell: (r) => formatDate(r.dueDate) },
    { key: 'total', header: 'Payable', align: 'right', accessor: (r) => r.total, cell: (r) => formatINR(r.total) },
    { key: 'balance', header: 'Balance', align: 'right', accessor: (r) => r.balance, cell: (r) => <span className="font-semibold text-ink">{formatINR(r.balance)}</span> },
    { key: 'status', header: 'Payment', accessor: (r) => r.paymentStatus, cell: (r) => <StatusChip status={r.paymentStatus} /> },
    { key: 'bucket', header: 'When', accessor: (r) => r.bucket, cell: (r) => (r.paymentStatus === 'PAID' ? <span className="text-muted">—</span> : <BucketBadge bucket={r.bucket} />) },
    { key: 'act', header: '', sortable: false, csv: false, accessor: () => '', cell: (r) => r.paymentStatus !== 'PAID' && (
      <Button size="sm" variant="soft" onClick={(e) => { e.stopPropagation(); setPay(r); }}><Wallet /> Record payment</Button>
    ) },
  ];
  return (
    <>
      <DataTable data={rows} columns={cols} rowKey={(r) => r.billId} loading={loading} csvName="dealer-dues" emptyMessage="No dues — every dealer is paid up." emptyIcon={<Wallet />} />
      {pay && <PaymentDialog open={!!pay} onOpenChange={(o) => !o && setPay(null)} billId={pay.billId} billNo={pay.billNo} balance={pay.balance} dealerName={pay.dealerName} />}
    </>
  );
}

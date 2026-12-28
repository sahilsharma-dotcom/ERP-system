import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlarmClock, ClipboardList, IndianRupee, Scale, Truck, Wallet, X } from 'lucide-react';
import { api, useApi } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { KpiTile } from '@/components/KpiTile';
import { DataTable, type Column } from '@/components/DataTable';
import { StatusChip, statusLabel, statusTone } from '@/components/StatusChip';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { formatDate, formatINR, formatKg } from '@/lib/format';
import { formatDuration } from '@/lib/time';
import { cn } from '@/lib/utils';
import type { ScrapReceiptStatus } from '@/types';
import { StuckIcon } from '../components/bits';
import { DuesTable } from '../components/DuesTable';
import type { ReceiptRow } from '../service';

export const CHIP_STATUSES: ScrapReceiptStatus[] = [
  'AT_GATE', 'WEIGHED_GROSS', 'UNLOADED', 'WEIGHED_TARE', 'SORTED', 'DEDUCTED', 'RATE_PENDING_APPROVAL', 'REJECTED', 'APPROVED', 'BILLED', 'PAID',
];

const DOT: Record<string, string> = { ok: 'bg-ok', warn: 'bg-warn', bad: 'bg-bad', info: 'bg-info', violet: 'bg-violet', brand: 'bg-brand', neutral: 'bg-faint' };

/** S-18: every scrap truck and where it is stuck. S-17 AC3: Dues tab. */
export function ReceiptsPage() {
  const nav = useNavigate();
  const receipts = useApi(() => api.procurement.receipts(), []);
  const summary = useApi(() => api.procurement.summary(), []);
  const dues = useApi(() => api.procurement.dues(), []);
  const dealers = useApi(() => api.procurement.dealers(), []);
  const [status, setStatus] = useState<ScrapReceiptStatus | ''>('');
  const [dealerId, setDealerId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [tab, setTab] = useState('receipts');

  const all = useMemo(() => receipts.data ?? [], [receipts.data]);
  const counts = useMemo(() => Object.fromEntries(CHIP_STATUSES.map((s) => [s, all.filter((r) => r.status === s).length])) as Record<ScrapReceiptStatus, number>, [all]);
  const rows = useMemo(() => all.filter((r) => (!status || r.status === status) && (!dealerId || r.dealerId === dealerId) && (!from || r.date >= from) && (!to || r.date <= to)), [all, status, dealerId, from, to]);
  const dueRows = dues.data ?? [];
  const dueToday = dueRows.filter((d) => d.bucket === 'DUE_TODAY').length;
  const overdue = dueRows.filter((d) => d.bucket === 'OVERDUE').length;
  const s = summary.data;
  const filtered = !!(status || dealerId || from || to);

  const columns: Column<ReceiptRow>[] = [
    { key: 'receiptNo', header: 'Receipt no.', accessor: (r) => r.receiptNo, cell: (r) => <span className="num whitespace-nowrap font-semibold text-ink">{r.receiptNo}</span> },
    { key: 'date', header: 'Date', accessor: (r) => r.inAt, cell: (r) => <span className="whitespace-nowrap">{formatDate(r.date)}</span>, csv: (r) => formatDate(r.date) },
    { key: 'vehicle', header: 'Vehicle', accessor: (r) => r.vehicleNo, cell: (r) => <span className="font-mono font-semibold tracking-wide text-ink">{r.vehicleNo}</span> },
    { key: 'dealer', header: 'Dealer', accessor: (r) => r.dealerName, cell: (r) => <span className="block max-w-48 truncate">{r.dealerName}</span> },
    { key: 'net', header: 'Net kg', align: 'right', accessor: (r) => r.net, cell: (r) => (r.net === undefined ? '—' : formatKg(r.net)), csv: (r) => r.net ?? '' },
    { key: 'accepted', header: 'Accepted kg', align: 'right', accessor: (r) => r.acceptedKg, cell: (r) => (r.acceptedKg === undefined ? '—' : formatKg(r.acceptedKg)), csv: (r) => r.acceptedKg ?? '' },
    { key: 'value', header: 'Value', align: 'right', accessor: (r) => r.value, cell: (r) => (r.value === undefined ? '—' : formatINR(r.value, 0)), csv: (r) => r.value ?? '' },
    { key: 'status', header: 'Status', accessor: (r) => statusLabel(r.status), cell: (r) => (
      <span className="inline-flex items-center gap-1.5"><StatusChip status={r.status} className="whitespace-nowrap" />{r.stuck && <StuckIcon status={r.status} minutes={r.inStatusMinutes} />}</span>
    ) },
    { key: 'age', header: 'Age', align: 'right', accessor: (r) => r.ageMinutes, cell: (r) => <span className={cn(r.stuck && 'font-semibold text-warn')}>{formatDuration(r.ageMinutes)}</span>, csv: (r) => formatDuration(r.ageMinutes) },
  ];

  return (
    <div>
      <PageHeader eyebrow="Procurement" title="Scrap receipts" subtitle="Every truck from the gate to payment — chase whatever is stuck." />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiTile label="In process" value={s?.inProcess} decimals={0} icon={<Truck />} hint={<span className="text-muted">gate → rate approval</span>} />
        <KpiTile label="Stuck > 4 h" value={s?.stuck} decimals={0} icon={<AlarmClock />} band={s && s.stuck > 0 ? 'AMBER' : 'GREEN'} hint={<span className="text-muted">same status too long</span>} />
        <KpiTile label="Approved today" value={s ? s.approvedTodayKg / 1000 : undefined} unit="MT" decimals={2} icon={<Scale />} hint={<span className="text-muted">{s ? formatINR(s.approvedTodayValue, 0) : '—'}</span>} />
        <KpiTile label="Dealer dues" value={s ? s.duesBalance / 100000 : undefined} unit="L" decimals={2} icon={<IndianRupee />} band={overdue ? 'RED' : dueToday ? 'AMBER' : undefined}
          hint={<span className="text-muted">₹ lakh · {overdue} overdue · {dueToday} due today</span>} onClick={() => setTab('dues')} />
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="mb-4">
          <TabsTrigger value="receipts" count={all.length}><ClipboardList className="size-4" /> Receipts</TabsTrigger>
          <TabsTrigger value="dues" count={dueRows.length}><Wallet className="size-4" /> Dues</TabsTrigger>
        </TabsList>

        <TabsContent value="receipts">
          <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Status filter">
            <Chip active={!status} onClick={() => setStatus('')} label="All" count={all.length} />
            {CHIP_STATUSES.map((st) => (
              <Chip key={st} active={status === st} onClick={() => setStatus(status === st ? '' : st)} label={statusLabel(st)} count={counts[st]} dot={DOT[statusTone(st)]} />
            ))}
          </div>
          <DataTable data={rows} columns={columns} rowKey={(r) => r.id} className="[&_td]:whitespace-nowrap" loading={receipts.loading} pageSize={15} csvName="scrap-receipts"
            searchPlaceholder="Search receipt, vehicle, dealer…" onRowClick={(r) => nav(`/procurement/receipts/${r.id}`)}
            rowClassName={(r) => (r.stuck ? 'bg-warn-soft/40' : undefined)} emptyMessage="No receipts match these filters." emptyIcon={<ClipboardList />}
            toolbar={
              <>
                <div className="w-56">
                  <Select aria-label="Dealer filter" value={dealerId} onChange={(e) => setDealerId(e.target.value)} placeholder="All dealers" className="h-9"
                    options={(dealers.data ?? []).map((d) => ({ value: d.id, label: `${d.name}, ${d.town}` }))} />
                </div>
                <div className="flex items-center gap-1.5">
                  <Input type="date" aria-label="From date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9 w-[150px]" />
                  <span className="text-muted">–</span>
                  <Input type="date" aria-label="To date" value={to} onChange={(e) => setTo(e.target.value)} className="h-9 w-[150px]" />
                </div>
                {filtered && <Button variant="ghost" size="sm" onClick={() => { setStatus(''); setDealerId(''); setFrom(''); setTo(''); }}><X /> Clear</Button>}
              </>
            } />
        </TabsContent>

        <TabsContent value="dues">
          <div className="mb-4 flex flex-wrap items-center gap-3 text-[13px]">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#9f1d22] px-3 py-1 font-semibold text-white" data-testid="overdue-count">{overdue} overdue</span>
            <span className="inline-flex items-center gap-2 rounded-full bg-bad-soft px-3 py-1 font-semibold text-bad" data-testid="due-today-count">{dueToday} due today</span>
            <span className="text-muted">Small dealers expect quick payment — clear these first.</span>
          </div>
          <DuesTable rows={dueRows} loading={dues.loading} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Chip({ active, onClick, label, count, dot }: { active: boolean; onClick: () => void; label: string; count: number; dot?: string }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick}
      className={cn('inline-flex h-8 items-center gap-2 rounded-full border px-3 text-[13px] font-medium transition-all',
        active ? 'border-brand bg-brand text-white shadow-[var(--shadow-brand)]' : 'border-line-strong bg-surface text-ink-2 hover:border-brand-line hover:bg-brand-soft/50',
        !active && count === 0 && 'opacity-55')}>
      {dot && <span className={cn('size-2 rounded-full', active ? 'bg-white' : dot)} />}
      {label}
      <span className={cn('num rounded-full px-1.5 text-[11.5px] font-bold', active ? 'bg-white/20' : 'bg-ink/[0.06]')}>{count}</span>
    </button>
  );
}

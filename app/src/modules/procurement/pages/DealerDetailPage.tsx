import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ClipboardList, LineChart as LineIcon, Pencil, User, Wallet } from 'lucide-react';
import { api, useApi } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { DataTable, type Column } from '@/components/DataTable';
import { EmptyState, ErrorState } from '@/components/EmptyState';
import { StatusChip } from '@/components/StatusChip';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/misc';
import { formatDate, formatDateTime, formatINR, formatKg } from '@/lib/format';
import { stateName } from '@/lib/gstin';
import { GstBadge, Stat } from '../components/bits';
import { DealerFormDialog } from '../components/DealerFormDialog';
import { DuesTable } from '../components/DuesTable';
import { GRADE_COLOR } from '../components/grades';
import type { RateSeries, ReceiptRow } from '../service';

/** S-19 AC3: Profile · Receipts · Rate history · Dues. */
export function DealerDetailPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const { data, error } = useApi(() => api.procurement.dealer(id), [id]);
  const [edit, setEdit] = useState(false);
  if (error) return <ErrorState message={error.message} />;
  if (!data) return <Skeleton className="h-96 rounded-2xl" />;
  const { dealer: d, stats, receipts, rateHistory, dues } = data;
  const open = dues.filter((x) => x.paymentStatus !== 'PAID');

  const rcols: Column<ReceiptRow>[] = [
    { key: 'no', header: 'Receipt no.', accessor: (r) => r.receiptNo, cell: (r) => <span className="num font-semibold text-ink">{r.receiptNo}</span> },
    { key: 'date', header: 'Date', accessor: (r) => r.inAt, cell: (r) => formatDate(r.date) },
    { key: 'veh', header: 'Vehicle', accessor: (r) => r.vehicleNo, cell: (r) => <span className="font-mono">{r.vehicleNo}</span> },
    { key: 'net', header: 'Net kg', align: 'right', accessor: (r) => r.net, cell: (r) => (r.net === undefined ? '—' : formatKg(r.net)) },
    { key: 'acc', header: 'Accepted kg', align: 'right', accessor: (r) => r.acceptedKg, cell: (r) => (r.acceptedKg === undefined ? '—' : formatKg(r.acceptedKg)) },
    { key: 'val', header: 'Value', align: 'right', accessor: (r) => r.value, cell: (r) => (r.value === undefined ? '—' : formatINR(r.value, 0)) },
    { key: 'st', header: 'Status', accessor: (r) => r.status, cell: (r) => <StatusChip status={r.status} /> },
  ];

  return (
    <div>
      <PageHeader breadcrumbs={[{ label: 'Scrap dealers', to: '/procurement/dealers' }, { label: d.name }]} eyebrow={d.id}
        title={<span className="flex flex-wrap items-center gap-3">{d.name}<GstBadge registered={d.gstRegistered} /></span>}
        subtitle={`${d.town} · ${stateName(d.stateCode)}${d.mobile ? ` · ${d.mobile}` : ''}`}
        actions={<Button variant="secondary" onClick={() => setEdit(true)}><Pencil /> Edit</Button>} />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[['Trucks · 90 days', String(stats.trucks)], ['Net kg · 90 days', formatKg(stats.netKg)], ['Value · 90 days', formatINR(stats.value, 0)], ['Balance due', formatINR(open.reduce((a, x) => a + x.balance, 0), 0)]].map(([l, v]) => (
          <div key={l} className="card p-4"><div className="text-[12.5px] font-medium text-muted">{l}</div><div className="num mt-1.5 font-display text-[24px] font-bold text-ink">{v}</div></div>
        ))}
      </div>

      <Tabs defaultValue="profile">
        <TabsList className="mb-4">
          <TabsTrigger value="profile"><User className="size-4" /> Profile</TabsTrigger>
          <TabsTrigger value="receipts" count={receipts.length}><ClipboardList className="size-4" /> Receipts</TabsTrigger>
          <TabsTrigger value="rates"><LineIcon className="size-4" /> Rate history</TabsTrigger>
          <TabsTrigger value="dues" count={open.length}><Wallet className="size-4" /> Dues</TabsTrigger>
        </TabsList>
        <TabsContent value="profile">
          <div className="card grid gap-6 p-6 sm:grid-cols-3">
            <Stat label="Name" value={d.name} />
            <Stat label="Contact person" value={d.contactPerson ?? '—'} />
            <Stat label="Mobile" value={d.mobile ?? '—'} />
            <Stat label="Town" value={d.town} hint={stateName(d.stateCode)} />
            <Stat label="GSTIN" value={d.gstin ?? '—'} hint={d.gstRegistered ? 'State derived from GSTIN' : 'Unregistered — self-invoice under RCM'} />
            <Stat label="Last visit" value={stats.lastVisit ? formatDateTime(stats.lastVisit) : '—'} />
          </div>
        </TabsContent>
        <TabsContent value="receipts">
          <DataTable data={receipts} columns={rcols} rowKey={(r) => r.id} pageSize={10} csvName={`receipts-${d.id}`} onRowClick={(r) => nav(`/procurement/receipts/${r.id}`)} emptyMessage="No receipts from this dealer yet." />
        </TabsContent>
        <TabsContent value="rates"><RateHistory series={rateHistory} /></TabsContent>
        <TabsContent value="dues"><DuesTable rows={dues} showDealer={false} /></TabsContent>
      </Tabs>
      <DealerFormDialog open={edit} onOpenChange={setEdit} dealer={d} />
    </div>
  );
}

/** ₹/kg by grade over time — one line per grade supplied, one point per approved receipt. */
function RateHistory({ series }: { series: RateSeries[] }) {
  const data = useMemo(() => {
    const byKey = new Map<string, Record<string, number | string>>();
    for (const s of series) for (const p of s.points) {
      const k = `${p.date}|${p.receiptNo}`;
      const row = byKey.get(k) ?? { key: k, date: p.date, label: formatDate(p.date).slice(0, 6) };
      row[s.gradeId] = p.rate;
      byKey.set(k, row);
    }
    return [...byKey.values()].sort((a, b) => String(a.key).localeCompare(String(b.key)));
  }, [series]);
  if (!series.length) return <EmptyState className="card" icon={<LineIcon />} message="No approved receipts yet — the rate history fills in as trucks are approved." />;
  return (
    <div className="card p-5">
      <div className="mb-4 flex flex-wrap items-center gap-2" aria-label="Rate series">
        {series.map((s) => (
          <span key={s.gradeId} data-testid={`series-${s.gradeId}`} data-points={s.points.length} className="inline-flex items-center gap-2 rounded-full border border-line px-3 py-1 text-[12.5px] font-medium text-ink-2">
            <span className="size-2.5 rounded-full" style={{ background: GRADE_COLOR[s.gradeId] }} />{s.gradeName}
            <span className="num text-muted">{s.points.length} pts · last ₹{s.points[s.points.length - 1].rate.toFixed(2)}</span>
          </span>
        ))}
      </div>
      <div className="h-80">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="#e7eaf0" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#667085' }} tickLine={false} axisLine={{ stroke: '#d6dbe4' }} minTickGap={24} />
            <YAxis tick={{ fontSize: 11, fill: '#667085' }} tickLine={false} axisLine={false} width={44} tickFormatter={(v) => `₹${v}`} domain={['auto', 'auto']} />
            <Tooltip formatter={(v) => `₹${Number(v).toFixed(2)}/kg`} labelFormatter={(_, p) => (p?.[0]?.payload?.date ? formatDate(p[0].payload.date as string) : '')}
              contentStyle={{ borderRadius: 12, border: '1px solid #e7eaf0', fontSize: 12 }} />
            <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
            {series.map((s) => (
              <Line key={s.gradeId} type="monotone" dataKey={s.gradeId} name={s.gradeName} stroke={GRADE_COLOR[s.gradeId]} strokeWidth={2} connectNulls
                dot={{ r: 4, strokeWidth: 2, stroke: '#fff', fill: GRADE_COLOR[s.gradeId] }} activeDot={{ r: 6, strokeWidth: 2, stroke: '#fff' }} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BadgeCheck, Plus, Truck, Users, Wallet } from 'lucide-react';
import { api, useApi } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { KpiTile } from '@/components/KpiTile';
import { DataTable, type Column } from '@/components/DataTable';
import { Button } from '@/components/ui/button';
import { formatINR, formatKg } from '@/lib/format';
import { GstBadge } from '../components/bits';
import { DealerFormDialog } from '../components/DealerFormDialog';
import type { DealerRow } from '../service';

/** S-19 AC1: dealer master with GST status and last-90-day trade. */
export function DealersPage() {
  const nav = useNavigate();
  const { data, loading } = useApi(() => api.procurement.dealers(), []);
  const [open, setOpen] = useState(false);
  const rows = data ?? [];
  const reg = rows.filter((d) => d.gstRegistered).length;

  const cols: Column<DealerRow>[] = [
    { key: 'name', header: 'Dealer', accessor: (d) => d.name, cell: (d) => (
      <div className="flex items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-soft font-display text-[13px] font-bold text-brand">{d.name.split(' ').map((w) => w[0]).slice(0, 2).join('')}</span>
        <div className="min-w-0"><div className="truncate font-semibold text-ink">{d.name}</div>{d.contactPerson && <div className="truncate text-[12px] text-muted">{d.contactPerson}</div>}</div>
      </div>
    ) },
    { key: 'town', header: 'Town', accessor: (d) => d.town },
    { key: 'mobile', header: 'Mobile', accessor: (d) => d.mobile ?? '', cell: (d) => <span className="num">{d.mobile ?? '—'}</span> },
    { key: 'gst', header: 'GST', accessor: (d) => (d.gstRegistered ? 'Registered' : 'Unregistered'), cell: (d) => <GstBadge registered={d.gstRegistered} /> },
    { key: 'gstin', header: 'GSTIN', accessor: (d) => d.gstin ?? '—', cell: (d) => <span className="font-mono text-[12.5px]">{d.gstin ?? '—'}</span> },
    { key: 'trucks', header: 'Trucks (90 d)', align: 'right', accessor: (d) => d.stats.trucks },
    { key: 'kg', header: 'Total kg (90 d)', align: 'right', accessor: (d) => d.stats.netKg, cell: (d) => formatKg(d.stats.netKg) },
    { key: 'dues', header: 'Dues', align: 'right', accessor: (d) => d.dueBalance, cell: (d) => (d.dueBalance ? <span className="font-semibold text-bad">{formatINR(d.dueBalance, 0)}</span> : <span className="text-muted">—</span>) },
  ];

  return (
    <div>
      <PageHeader eyebrow="Procurement · Masters" title="Scrap dealers" subtitle="Aggregators and kabadiwalas — GST status and trade at a glance."
        actions={<Button onClick={() => setOpen(true)}><Plus /> New dealer</Button>} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiTile label="Dealers" value={rows.length} decimals={0} icon={<Users />} />
        <KpiTile label="GST registered" value={rows.length ? (reg / rows.length) * 100 : undefined} unit="%" decimals={0} icon={<BadgeCheck />} hint={<span className="text-muted">{reg} of {rows.length}</span>} />
        <KpiTile label="Trucks · 90 days" value={rows.reduce((a, d) => a + d.stats.trucks, 0)} decimals={0} icon={<Truck />} />
        <KpiTile label="Dues outstanding" value={rows.reduce((a, d) => a + d.dueBalance, 0) / 100000} unit="L" decimals={2} icon={<Wallet />} hint={<span className="text-muted">₹ lakh</span>} />
      </div>
      <DataTable data={rows} columns={cols} rowKey={(d) => d.id} loading={loading} pageSize={15} csvName="scrap-dealers" searchPlaceholder="Search name, town, GSTIN…"
        onRowClick={(d) => nav(`/procurement/dealers/${d.id}`)} emptyIcon={<Users />} emptyMessage="No dealers yet." />
      <DealerFormDialog open={open} onOpenChange={setOpen} onSaved={(p) => nav(`/procurement/dealers/${p.id}`)} />
    </div>
  );
}

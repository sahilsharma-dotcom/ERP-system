import { Link } from 'react-router-dom';
import { Area, AreaChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowUpRight, ClipboardList, Cog, Factory, FlaskConical, Package, ShoppingCart, Truck, Warehouse } from 'lucide-react';
import { api, useApi, useSession } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { KpiTile } from '@/components/KpiTile';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Badge, Skeleton } from '@/components/ui/misc';
import { formatDate, formatKg, formatNumber } from '@/lib/format';
import { StageFlow, STAGE_ICON } from '../components/StageFlow';
import { useWidth } from '../components/bits';

const SERIES: { id: string; label: string; color: string }[] = [
  { id: 'TAPE_EXTRUSION', label: 'Tape', color: '#3b6cf6' },
  { id: 'CIRCULAR_LOOMS', label: 'Fabric (looms)', color: '#0e9f6e' },
  { id: 'PRINTING', label: 'Printing', color: '#7c5cff' },
  { id: 'BALING', label: 'Baled', color: '#d97706' },
];
const short = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleString('en-IN', { day: '2-digit', month: 'short', timeZone: 'UTC' });

/** S-60: Pashupati Laminators landing — stage flow, machines, output, purchasing and order pulse. */
export function PackagingOverviewPage() {
  const s = useSession();
  const { data } = useApi(() => api.packaging.overview(), [s?.plant]);
  const [ref, width] = useWidth<HTMLDivElement>(720);

  if (!data) return <div className="space-y-6"><Skeleton className="h-28 rounded-3xl" /><Skeleton className="h-52 rounded-2xl" /><Skeleton className="h-72 rounded-2xl" /></div>;
  const baled = data.stages.find((x) => x.id === 'BALING');
  const looms = data.stages.find((x) => x.id === 'CIRCULAR_LOOMS');

  return (
    <div data-testid="page-packaging-overview" className="space-y-6">
      <PageHeader eyebrow="Plant B · Packaging" title="Pashupati Laminators"
        subtitle={<>PP / HDPE woven sacks, laminated & printed bags, FIBC · {data.isToday ? 'today' : `last logged day ${formatDate(data.day)}`} · shift {data.shift}</>}
        actions={<>
          <Link to="/packaging/orders" className="inline-flex h-10 items-center gap-2 rounded-xl border border-line-strong bg-surface px-4 text-sm font-medium text-ink-2 shadow-[var(--shadow-card)] hover:text-ink"><ClipboardList className="size-4" /> Production orders</Link>
          <Link to="/purchasing" className="brand-gradient inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-medium text-white shadow-[var(--shadow-brand)]"><ShoppingCart className="size-4" /> Purchasing</Link>
        </>} />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiTile label="Machines running" value={data.running} decimals={0} unit={`/ ${data.machineCount}`} icon={<Cog />}
          hint={data.breakdown ? <Badge tone="bad">{data.breakdown} breakdown</Badge> : <span className="text-muted">All lines healthy</span>} />
        <KpiTile label="Fabric woven" value={looms?.outputKg ?? 0} decimals={0} unit="kg" icon={<Factory />} hint={<span className="text-muted">{looms?.logs ?? 0} loom shifts</span>} />
        <KpiTile label="Bags baled" value={baled?.outputKg ?? 0} decimals={0} unit="kg" icon={<Package />} hint={<span className="num text-muted">FG on hand {formatNumber(data.fgBags)} bags</span>} />
        <KpiTile label="RM Store" value={data.rmStockKg / 1000} decimals={1} unit="MT" icon={<Warehouse />} hint={<span className="num text-muted">WIP {formatKg(data.wipKg)}</span>} />
      </div>

      <Card className="animate-enter overflow-hidden">
        <CardHeader icon={<Factory />} title="Process flow" subtitle="Mixing → Tape Extrusion → Circular Looms → Lamination / Coating (optional) → Printing → Cutting & Stitching → Baling" />
        <CardBody><StageFlow stages={data.stages} /></CardBody>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="animate-enter lg:col-span-2">
          <CardHeader icon={<Factory />} title="Output · last 14 days" subtitle="kg out of each key stage per production day" />
          <CardBody>
            <div className="mb-3 flex flex-wrap gap-3 text-[12px] text-ink-2">
              {SERIES.map((x) => <span key={x.id} className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full" style={{ background: x.color }} />{x.label}</span>)}
            </div>
            <div ref={ref} className="w-full">
              <AreaChart width={Math.max(280, width)} height={240} data={data.trend.map((r) => ({ ...r, label: short(r.date) }))} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                <defs>{SERIES.map((x) => (
                  <linearGradient key={x.id} id={`g-${x.id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={x.color} stopOpacity={0.22} /><stop offset="100%" stopColor={x.color} stopOpacity={0} /></linearGradient>
                ))}</defs>
                <CartesianGrid stroke="#e7eaf0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#667085' }} tickLine={false} axisLine={false} interval={1} />
                <YAxis tick={{ fontSize: 11, fill: '#667085' }} tickLine={false} axisLine={false} width={52} tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)}t` : String(v))} />
                <Tooltip formatter={(v) => formatKg(Number(v))} contentStyle={{ borderRadius: 12, border: '1px solid #e7eaf0', fontSize: 12 }} />
                {SERIES.map((x) => <Area key={x.id} type="monotone" dataKey={x.id} name={x.label} stroke={x.color} strokeWidth={2} fill={`url(#g-${x.id})`} isAnimationActive={false} />)}
              </AreaChart>
            </div>
          </CardBody>
        </Card>

        <Card className="animate-enter">
          <CardHeader icon={<ArrowUpRight />} title="Needs attention" subtitle="Purchasing, QC and orders" />
          <CardBody className="space-y-2.5">
            {[
              { to: '/purchasing', icon: <ShoppingCart />, label: 'Open purchase orders', n: data.openPos },
              { to: '/purchasing/receive', icon: <Truck />, label: 'Trucks in at the gate today', n: data.inwardToday },
              { to: '/quality/rm-checks', icon: <FlaskConical />, label: 'GRNs awaiting RM QC', n: data.pendingRmQc },
              { to: '/packaging/orders', icon: <ClipboardList />, label: 'Production orders open', n: data.openPros },
            ].map((r) => (
              <Link key={r.to + r.label} to={r.to} className="card-hover flex items-center justify-between gap-3 rounded-xl border border-line bg-surface px-3.5 py-3">
                <span className="flex items-center gap-3 text-[13.5px] font-medium text-ink-2"><span className="grid size-8 place-items-center rounded-lg bg-brand-soft text-brand [&_svg]:size-4">{r.icon}</span>{r.label}</span>
                <span className="num font-display text-[18px] font-bold text-ink">{r.n}</span>
              </Link>
            ))}
          </CardBody>
        </Card>
      </div>

      <Card className="animate-enter">
        <CardHeader icon={<Cog />} title="Machines by stage" subtitle={`${data.machineCount} machines across ${data.stages.length} stages`} />
        <CardBody>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
            {data.stages.map((st) => (
              <div key={st.id} className="rounded-2xl border border-line bg-canvas/50 p-3.5">
                <div className="flex items-center gap-2 text-[12.5px] font-semibold text-ink-2"><span className="text-brand [&_svg]:size-4">{STAGE_ICON[st.id]}</span>{st.name}</div>
                <div className="num mt-2 font-display text-[22px] font-extrabold text-ink">{st.machines}</div>
                <div className="mt-2 flex flex-wrap gap-1">
                  {Array.from({ length: Math.min(st.machines, 40) }, (_, k) => (
                    <span key={k} className={`size-2 rounded-[3px] ${k < st.running ? 'bg-ok/80' : 'bg-bad/70'}`} />
                  ))}
                </div>
                <div className="mt-2 text-[11.5px] text-muted">In: {st.inputNames.slice(0, 2).join(', ')}{st.inputNames.length > 2 ? '…' : ''}</div>
              </div>
            ))}
          </div>
        </CardBody>
      </Card>
    </div>
  );
}

/** Dashboard widget for PLM (TC-S60-10): the packaging stage chain with the latest output. */
export function PackagingFlowWidget() {
  const s = useSession();
  const { data } = useApi(() => api.packaging.overview(), [s?.plant]);
  return (
    <Card data-testid="widget-packaging-flow" className="animate-enter">
      <CardHeader icon={<Factory />} title="Laminators · stage flow" subtitle={data ? `Output ${data.isToday ? 'today' : `on ${formatDate(data.day)}`}` : 'Loading…'}
        actions={<Link to="/packaging" className="text-[13px] font-semibold text-brand hover:underline">Open plant view</Link>} />
      <CardBody>{data ? <StageFlow stages={data.stages} compact /> : <Skeleton className="h-36" />}</CardBody>
    </Card>
  );
}

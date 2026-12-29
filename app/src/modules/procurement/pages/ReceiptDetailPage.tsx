import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlarmClock, ArrowUpRight, Camera, DoorOpen, FileText, History, Scale } from 'lucide-react';
import { api, useApi } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { Stepper } from '@/components/Stepper';
import { StatusChip, statusLabel } from '@/components/StatusChip';
import { ErrorState } from '@/components/EmptyState';
import { Button } from '@/components/ui/button';
import { Badge, Skeleton } from '@/components/ui/misc';
import { formatDateTime, formatINR, formatKg, formatTime } from '@/lib/format';
import { formatDuration, minutesBetween } from '@/lib/time';
import { roleName } from '@/app/roles';
import { cn } from '@/lib/utils';
import { RECEIPT_STEPS, currentStep, isLocked } from '../logic.status';
import { DeductionsStep, PanelShell, SortingStep } from '../components/steps';
import { RateStep } from '../components/RateStep';
import { ApprovalStep } from '../components/ApprovalStep';
import { BillStep } from '../components/BillStep';
import { GstBadge, Metric, Stat } from '../components/bits';
import { totalAccepted } from '../logic';
import type { ReceiptDetail } from '../service';
import { WeighSlipCard } from '@/modules/weighbridge/components/WeighSlipCard';

/** S-12 AC1: the receipt detail with its 8-step stepper; each step's panel below. */
export function ReceiptDetailPage() {
  const { id = '' } = useParams();
  const { data, error } = useApi(() => api.procurement.receipt(id), [id]);
  const [view, setView] = useState<number | null>(null);
  const status = data?.receipt.status;
  useEffect(() => setView(null), [status]);

  if (error) return <ErrorState message={error.message} />;
  if (!data) return <div className="flex flex-col gap-6"><Skeleton className="h-20 rounded-2xl" /><Skeleton className="h-24 rounded-2xl" /><Skeleton className="h-96 rounded-2xl" /></div>;

  const { receipt: r, dealer } = data;
  const current = currentStep(r.status);
  const shown = view ?? Math.min(current, 8);
  const inStatus = minutesBetween(r.statusAt, new Date());

  return (
    <div>
      <PageHeader breadcrumbs={[{ label: 'Scrap receipts', to: '/procurement/receipts' }, { label: r.receiptNo }]} eyebrow={r.receiptNo}
        title={<span className="flex flex-wrap items-center gap-3"><span className="font-mono tracking-wide">{r.vehicleNo}</span><StatusChip status={r.status} /></span>}
        subtitle={<span className="inline-flex flex-wrap items-center gap-2"><Link to={`/procurement/dealers/${dealer.id}`} className="font-semibold text-ink-2 hover:text-brand">{dealer.name}, {dealer.town}</Link><GstBadge registered={dealer.gstRegistered} /><span>· IN {formatDateTime(r.inAt)}</span></span>}
        actions={r.weighSlipNo && <Button asChild variant="secondary" size="sm"><Link to={`/gate/weigh-slip/${r.id}`}><Scale /> Weigh slip</Link></Button>} />

      {data.stuck && (
        <div className="mb-4 flex items-center gap-3 rounded-2xl bg-warn-soft px-4 py-3 text-[13.5px] font-medium text-warn ring-1 ring-inset ring-warn/20 animate-enter">
          <AlarmClock className="size-4" /> In {statusLabel(r.status)} for {formatDuration(inStatus)} — this truck is stuck.
        </div>
      )}

      <div className="card mb-6 px-4 pb-4 pt-5">
        <Stepper steps={RECEIPT_STEPS.map((s) => ({ label: s }))} current={current} allDone={current > 8} onStepClick={(n) => setView(n)} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">{renderPanel(shown, data)}</div>
        <aside className="flex flex-col gap-6">
          <Summary d={data} />
          <Documents d={data} />
          <WeighSlipCard docType="SCRAP_RECEIPT" docId={data.receipt.id} />
          <Timeline d={data} />
        </aside>
      </div>
    </div>
  );
}

function renderPanel(step: number, d: ReceiptDetail) {
  const r = d.receipt;
  const locked = isLocked(r.status);
  const rejection = r.status === 'REJECTED' ? d.approvals.filter((a) => a.status === 'REJECTED').pop()?.reason : undefined;
  switch (step) {
    case 1: return <GatePanel d={d} />;
    case 2: return <WeighmentPanel d={d} />;
    case 3: return <SortingStep key={`s-${r.statusAt}`} receipt={r} gradeNames={d.gradeNames} tolerancePct={d.settings.sortingTolerancePct} readOnly={locked || !r.net} />;
    case 4: return r.lines.length ? <DeductionsStep key={`d-${r.statusAt}`} receipt={r} gradeNames={d.gradeNames} readOnly={locked} /> : <Pending title="Deductions" />;
    case 5: return r.lines.some((l) => l.acceptedKg !== undefined) ? <RateStep key={`r-${r.statusAt}`} receipt={r} readOnly={!['DEDUCTED', 'REJECTED'].includes(r.status)} rejection={rejection} /> : <Pending title="Rate" />;
    case 6: return <ApprovalStep approvals={d.approvals} />;
    case 7: return <GrnPanel d={d} />;
    default: return <BillStep receipt={r} bill={d.bill} dealerName={`${d.dealer.name}, ${d.dealer.town}`} />;
  }
}

const Pending = ({ title }: { title: string }) => <PanelShell title={title} icon={<History />}><p className="text-[13.5px] text-muted">Complete the earlier steps first.</p></PanelShell>;

function GatePanel({ d }: { d: ReceiptDetail }) {
  const r = d.receipt;
  return (
    <PanelShell title="Gate" subtitle="Inward gate pass" icon={<DoorOpen />}>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <Stat label="Gate pass" value={d.gatePass?.passNo ?? '—'} hint={d.gatePass && <StatusChip status={d.gatePass.status} />} />
        <Stat label="In time" value={formatDateTime(r.inAt)} hint={d.gatePass?.outAt ? `OUT ${formatDateTime(d.gatePass.outAt)}` : 'Still inside'} />
        <Stat label="Material" value={r.materialType} hint={r.approxQty ? `Approx. ${formatKg(r.approxQty)}` : undefined} />
        <Stat label="Driver" value={r.driverName || '—'} hint={r.driverMobile} />
        <Stat label="Dealer" value={`${d.dealer.name}`} hint={d.dealer.town} />
        <div>
          <div className="text-[12px] font-medium text-muted">Photo</div>
          {r.photoRef ? <div className="mt-1 grid size-16 place-items-center rounded-xl bg-gradient-to-br from-brand-soft to-brand-tint text-brand" title={r.photoRef}><Camera className="size-6" /></div> : <div className="mt-0.5 text-[14px] text-muted">Not attached</div>}
        </div>
      </div>
    </PanelShell>
  );
}

function WeighmentPanel({ d }: { d: ReceiptDetail }) {
  const r = d.receipt;
  return (
    <PanelShell title="Weighment" subtitle="Gross → unload → tare" icon={<Scale />}
      actions={r.status === 'AT_GATE' || r.status === 'WEIGHED_GROSS' || r.status === 'UNLOADED' ? <Button asChild size="sm" variant="soft"><Link to="/gate/weighbridge">Open weighbridge <ArrowUpRight /></Link></Button> : undefined}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Metric label="Gross" value={formatKg(r.gross)} sub={r.grossAt ? formatTime(r.grossAt) : 'Pending'} />
        <Metric label="Tare" value={formatKg(r.tare)} sub={r.tareAt ? formatTime(r.tareAt) : r.unloadedAt ? 'Unloaded — awaiting tare' : 'Pending'} />
        <Metric label="Net" value={formatKg(r.net)} tone={r.net ? 'brand' : 'neutral'} sub={r.weighSlipNo ?? '—'} />
      </div>
    </PanelShell>
  );
}

function GrnPanel({ d }: { d: ReceiptDetail }) {
  return (
    <PanelShell title="GRN" subtitle="Created automatically on approval · stock posted to the Bale Yard" icon={<FileText />}>
      {d.grn ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {d.grn.lines.map((l) => (
            <div key={l.gradeId} className="flex items-center justify-between rounded-xl border border-line px-4 py-2.5 text-[13.5px]">
              <span className="font-semibold text-ink">{d.gradeNames[l.gradeId!]}</span>
              <span className="num text-ink-2">{formatKg(l.qty)} @ ₹{l.rate.toFixed(2)}</span>
            </div>
          ))}
        </div>
      ) : <p className="text-[13.5px] text-muted">The GRN is created when the Plant Head approves the rate.</p>}
    </PanelShell>
  );
}

function Summary({ d }: { d: ReceiptDetail }) {
  const r = d.receipt;
  const acc = totalAccepted(r);
  return (
    <section className="card p-5" aria-label="Summary">
      <div className="eyebrow mb-3">Summary</div>
      <div className="grid grid-cols-2 gap-4">
        <Stat label="Net" value={formatKg(r.net)} />
        <Stat label="Accepted" value={acc === undefined ? '—' : formatKg(acc)} />
        <Stat label="Value" value={r.totalValue === undefined ? '—' : formatINR(r.totalValue, 0)} strong className="col-span-2" />
      </div>
    </section>
  );
}

function Documents({ d }: { d: ReceiptDetail }) {
  const items = [
    d.po && { to: `/procurement/po/${d.po.id}`, label: `PO ${d.po.poNo}`, badge: d.po.postFacto ? <Badge tone="brand">Post-facto</Badge> : null },
    d.grn && { to: `/procurement/grn/${d.grn.id}`, label: `GRN ${d.grn.grnNo}`, badge: <Badge tone="ok">Bale Yard</Badge> },
    d.bill && { to: `/procurement/bills/${d.bill.id}`, label: `${d.bill.kind === 'SELF_INVOICE' ? 'Self-invoice' : 'Bill'} ${d.bill.billNo}`, badge: d.bill.rcm ? <Badge tone="warn">RCM</Badge> : null },
  ].filter(Boolean) as { to: string; label: string; badge: React.ReactNode }[];
  return (
    <section className="card p-5" aria-label="Documents">
      <div className="eyebrow mb-3">Documents</div>
      {items.length === 0 ? <p className="text-[13px] text-muted">PO and GRN are created on approval.</p> : (
        <ul className="flex flex-col gap-2">
          {items.map((i) => (
            <li key={i.to}>
              <Link to={i.to} className="group flex items-center justify-between gap-2 rounded-xl border border-line px-3 py-2.5 text-[13px] font-semibold text-ink transition-colors hover:border-brand-line hover:bg-brand-soft/50">
                <span className="num flex items-center gap-2"><FileText className="size-4 text-brand" />{i.label}</span>
                <span className="flex items-center gap-1.5">{i.badge}<ArrowUpRight className="size-3.5 text-faint group-hover:text-brand" /></span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Timeline({ d }: { d: ReceiptDetail }) {
  const h = [...d.receipt.history].reverse();
  return (
    <section className="card p-5" aria-label="Timeline">
      <div className="eyebrow mb-3">Timeline</div>
      <ol className="relative flex flex-col gap-3 border-l border-line pl-4">
        {h.map((e, i) => (
          <li key={i} className="relative">
            <span className={cn('absolute -left-[21px] top-1 size-2.5 rounded-full ring-4 ring-surface', i === 0 ? 'bg-brand' : 'bg-line-strong')} />
            <div className="text-[13px] font-semibold text-ink">{statusLabel(e.status)}</div>
            <div className="text-[12px] text-muted">{formatDateTime(e.at)} · {roleName(e.by)}</div>
          </li>
        ))}
      </ol>
    </section>
  );
}

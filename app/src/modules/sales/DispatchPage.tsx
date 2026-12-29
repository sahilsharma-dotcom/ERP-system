import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, Boxes, FileText, Receipt, Scale, ShieldCheck, Truck } from 'lucide-react';
import { useApi, useSession } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { ErrorState } from '@/components/EmptyState';
import { StatusChip } from '@/components/StatusChip';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/misc';
import { formatDate, formatDateTime, formatKg, formatNumber } from '@/lib/format';
import { notify } from '@/lib/notify';
import { salesApi } from './api';
import type { DispatchView } from './dispatch.service';
import { mismatchPct } from './fulfil.logic';
import { WeighSlipCard } from '@/modules/weighbridge/components/WeighSlipCard';
import { DispatchWeightCard } from './components/DispatchWeightCard';

/** S-74 AC4 / S-75 AC1: dispatch note with its outward gate pass; "Create invoice". */
export function DispatchPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const session = useSession();
  const v = useApi(() => salesApi.dispatchView(id), [id]);
  const [busy, setBusy] = useState(false);
  if (v.error) return <ErrorState message={v.error.message} onRetry={v.reload} />;
  if (!v.data) return <div className="flex flex-col gap-6"><Skeleton className="h-20 w-1/2" /><Skeleton className="h-80 w-full rounded-2xl" /></div>;
  const { dispatch: d, so, customer, gatePass: gp, invoiceNo, picks, qty, qtyKg } = v.data as DispatchView;
  const canInvoice = !d.invoiceId && (session?.role === 'SD' || session?.role === 'PH');

  const invoice = async () => {
    setBusy(true);
    try {
      const inv = await salesApi.createInvoice(d.id);
      notify.success(`${inv.invoiceNo} created`, 'E-way bill no. added to the outward gate pass.');
      nav(`/sales/invoices/${inv.id}`);
    } catch (e) {
      notify.error(e, 'Could not create the invoice');
    } finally {
      setBusy(false);
    }
  };

  const gateLabel = gp?.status === 'CLOSED' ? 'Exited' : gp?.status === 'INSIDE' ? 'At gate' : undefined;
  return (
    <div data-testid="page-dispatch" className="flex flex-col gap-6">
      <PageHeader eyebrow="Sales · Dispatch note" title={<span className="num">{d.dnNo}</span>}
        subtitle={<>{customer.name} · {formatDate(d.date)} · <Link className="num text-brand hover:underline" to={`/sales/orders/${so.id}`}>{so.soNo}</Link></>}
        breadcrumbs={[{ label: 'Dispatch', to: '/sales/dispatches' }, { label: d.dnNo }]}
        actions={<>
          {d.invoiceId ? <Button variant="secondary" asChild><Link to={`/sales/invoices/${d.invoiceId}`}><FileText /> {invoiceNo}</Link></Button>
            : canInvoice && <Button loading={busy} onClick={() => void invoice()}><Receipt /> Create invoice</Button>}
        </>} />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card>
          <CardHeader title="Picked lots" icon={<Boxes />} subtitle={`${formatNumber(qty)} ${picks[0]?.uom ?? 'kg'} from the FG Godown`} />
          <div className="overflow-x-auto px-2 pb-3">
            <table data-testid="dispatch-picks" className="w-full border-collapse text-[13px]">
              <thead><tr className="border-b border-line text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
                <th className="px-3 py-2 text-left">Item</th><th className="px-3 py-2 text-left">Lot</th><th className="px-3 py-2 text-left">Produced</th><th className="px-3 py-2 text-right">Qty</th>
              </tr></thead>
              <tbody>
                {picks.map((p) => (
                  <tr key={`${p.soLineId}-${p.lotId}`} className="border-b border-line/70 last:border-0">
                    <td className="px-3 py-2.5 font-medium text-ink">{p.label}</td>
                    <td className="num px-3 py-2.5">{p.lotNo}</td>
                    <td className="px-3 py-2.5 text-ink-2">{formatDate(p.producedAt)}</td>
                    <td className="num px-3 py-2.5 text-right font-semibold">{formatNumber(p.qty)} {p.uom}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {d.net !== undefined && (
            <div className="grid grid-cols-3 gap-3 border-t border-line px-5 py-4">
              <Stat icon={<Scale />} label="Tare" value={formatKg(d.tare)} />
              <Stat icon={<Scale />} label="Gross" value={formatKg(d.gross)} />
              <Stat icon={<Scale />} label="Net" value={formatKg(d.net)} tone={d.weightWarning ? 'warn' : undefined}
                hint={d.weightWarning ? <span className="inline-flex items-center gap-1 text-warn"><AlertTriangle className="size-3" />{formatNumber(mismatchPct(qtyKg ?? qty, d.net), 2)}% vs picked</span> : undefined} />
            </div>
          )}
        </Card>

        <div data-testid="gate-pass-card" className="relative overflow-hidden rounded-2xl border border-line bg-gradient-to-br from-ink to-ink-2 p-5 text-white shadow-[var(--shadow-lift)]">
          <div className="absolute -right-8 -top-8 size-32 rounded-full bg-white/5" />
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.1em]"><Truck className="size-3.5" /> Outward gate pass</span>
            {gp && <StatusChip status={gp.status} label={gateLabel} />}
          </div>
          <div className="num mt-4 font-display text-[22px] font-bold tracking-tight">{gp?.passNo}</div>
          <div className="num mt-1 font-mono text-[28px] font-bold tracking-[0.08em] text-accent">{d.vehicleNo}</div>
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-[12.5px]">
            <dt className="text-white/60">Driver</dt><dd className="text-right">{d.driverName}{gp?.driverMobile ? ` · ${gp.driverMobile}` : ''}</dd>
            <dt className="text-white/60">Transporter</dt><dd className="text-right">{d.transporter ?? '—'}</dd>
            <dt className="text-white/60">LR no.</dt><dd className="num text-right">{d.lrNo ?? '—'}</dd>
            <dt className="text-white/60">In</dt><dd className="text-right">{formatDateTime(gp?.inAt)}</dd>
            <dt className="text-white/60">Out</dt><dd className="text-right">{gp?.outAt ? formatDateTime(gp.outAt) : 'Not yet'}</dd>
          </dl>
          <div className="mt-4 flex flex-col gap-1.5 border-t border-white/10 pt-3 text-[12.5px]">
            <Check ok={!!gp?.invoiceId} label={invoiceNo ? `Invoice ${invoiceNo}` : 'Tax invoice'} />
            <Check ok={!!gp?.ewayBillNo} label={gp?.ewayBillNo ? `E-way bill ${gp.ewayBillNo}` : 'E-way bill no.'} />
            <Check ok={!!gp?.sealNo} label={gp?.sealNo ? `Seal ${gp.sealNo}` : 'Seal no. (at the gate)'} />
          </div>
        </div>
      </div>
      <WeighSlipCard docType="DISPATCH" docId={d.id} vehicleNo={d.vehicleNo} />
      <DispatchWeightCard dispatchId={d.id} />
    </div>
  );
}

function Stat({ icon, label, value, tone, hint }: { icon: React.ReactNode; label: string; value: string; tone?: 'warn'; hint?: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-canvas px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-[12px] text-muted [&_svg]:size-3.5">{icon}{label}</div>
      <div className={`num font-display text-[17px] font-bold ${tone === 'warn' ? 'text-warn' : 'text-ink'}`}>{value}</div>
      {hint && <div className="text-[11.5px]">{hint}</div>}
    </div>
  );
}

function Check({ ok, label }: { ok: boolean; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <ShieldCheck className={`size-4 ${ok ? 'text-ok' : 'text-white/30'}`} />
      <span className={ok ? 'text-white' : 'text-white/55'}>{label}</span>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, Boxes, CheckCircle2, Scale, Sparkles, Truck } from 'lucide-react';
import { useApi } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { EmptyState, ErrorState } from '@/components/EmptyState';
import { Field } from '@/components/FormField';
import { StatusChip } from '@/components/StatusChip';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/misc';
import { formatDate, formatKg, formatNumber } from '@/lib/format';
import { notify } from '@/lib/notify';
import { toErrorInfo } from '@/lib/errors';
import { cn } from '@/lib/utils';
import { salesApi } from './api';
import { mismatchPct, pickedKg, suggestFIFO, weightMismatch } from './fulfil.logic';

type Qtys = Record<string, Record<string, string>>; // lineId → lotId → qty text

/** S-74 AC2–4: pick lots (FIFO suggested), vehicle + weighment, save → Dispatch Note + Outward Gate Pass. */
export function DispatchNewPage() {
  const [params, setParams] = useSearchParams();
  const soId = params.get('so') ?? '';
  const plan = useApi(() => salesApi.dispatchPlan(), []);
  if (!soId) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader eyebrow="Sales · Dispatch" title="Create dispatch" breadcrumbs={[{ label: 'Dispatch', to: '/sales/dispatches' }, { label: 'New' }]} />
        <Card className="max-w-xl p-6">
          <Field label="Sales order" htmlFor="pick-so">
            <Select id="pick-so" placeholder="Select an order…" value="" onChange={(e) => setParams({ so: e.target.value })}
              options={(plan.data ?? []).map((r) => ({ value: r.soId, label: `${r.soNo} · ${r.customerName} · ${formatNumber(r.pending)} ${r.uom} pending` }))} />
          </Field>
        </Card>
      </div>
    );
  }
  return <DispatchForm soId={soId} />;
}

function DispatchForm({ soId }: { soId: string }) {
  const nav = useNavigate();
  const pp = useApi(() => salesApi.pickPlan(soId), [soId]);
  const [qtys, setQtys] = useState<Qtys>({});
  const [veh, setVeh] = useState({ vehicleNo: '', driverName: '', driverMobile: '', transporter: '', lrNo: '', tare: '', gross: '' });
  const [accept, setAccept] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<{ message: string; field?: string }>();
  const [inited, setInited] = useState(false);

  useEffect(() => {
    if (!pp.data || inited) return;
    const q: Qtys = {};
    for (const l of pp.data.lines) q[l.lineId] = Object.fromEntries(l.suggestion.map((s) => [s.lotId, String(s.qty)]));
    setQtys(q);
    setInited(true);
  }, [pp.data, inited]);

  const picked = useMemo(() => Object.values(qtys).reduce((s, m) => s + Object.values(m).reduce((a, v) => a + (Number(v) || 0), 0), 0), [qtys]);
  const tare = Number(veh.tare) || 0;
  const gross = Number(veh.gross) || 0;
  const net = tare > 0 && gross > tare ? gross - tare : undefined;
  // Bag lines are compared with the weighbridge in kg (via kgPerUnit); no check when a line can't be converted.
  const pickedKgTotal = useMemo(() => pickedKg((pp.data?.lines ?? []).flatMap((l) => Object.values(qtys[l.lineId] ?? {}).map((v) => ({ qty: Number(v) || 0, uom: l.uom, kgPerUnit: l.kgPerUnit })).filter((r) => r.qty > 0))), [qtys, pp.data]);
  const mismatch = pickedKgTotal !== undefined && weightMismatch(pickedKgTotal, net);

  if (pp.error) return <ErrorState message={pp.error.message} />;
  if (!pp.data) return <div className="flex flex-col gap-6"><Skeleton className="h-20 w-1/2" /><Skeleton className="h-96 w-full rounded-2xl" /></div>;
  const { so, status, customerName, lines } = pp.data;

  const setQty = (lineId: string, lotId: string, v: string) => setQtys((q) => ({ ...q, [lineId]: { ...q[lineId], [lotId]: v } }));
  const applyFifo = (lineId: string) => {
    const l = lines.find((x) => x.lineId === lineId)!;
    setQtys((q) => ({ ...q, [lineId]: Object.fromEntries(suggestFIFO(l.lots, l.pending).map((s) => [s.lotId, String(s.qty)])) }));
  };
  const set = (k: keyof typeof veh) => (e: React.ChangeEvent<HTMLInputElement>) => setVeh((v) => ({ ...v, [k]: e.target.value }));

  const save = async () => {
    setError(undefined);
    setSaving(true);
    try {
      const picks = Object.entries(qtys).flatMap(([soLineId, m]) => Object.entries(m).filter(([, v]) => Number(v) > 0).map(([lotId, v]) => ({ soLineId, lotId, qty: Number(v) })));
      const d = await salesApi.createDispatch({
        soId, picks, vehicleNo: veh.vehicleNo, driverName: veh.driverName, driverMobile: veh.driverMobile || undefined, transporter: veh.transporter, lrNo: veh.lrNo,
        tare: veh.tare ? Number(veh.tare) : undefined, gross: veh.gross ? Number(veh.gross) : undefined, acceptWeightMismatch: accept,
      });
      notify.success(`${d.dnNo} saved`, 'Outward gate pass created. The truck is ready at the gate.');
      nav(`/sales/dispatches/${d.id}`, { replace: true });
    } catch (e) {
      const info = toErrorInfo(e);
      setError({ message: info.message, field: ((e as { details?: { field?: string } }).details)?.field });
      notify.error(e, 'Could not save the dispatch');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div data-testid="page-dispatch-new" className="flex flex-col gap-6">
      <PageHeader eyebrow="Sales · Dispatch" title={<>Dispatch for <span className="num">{so.soNo}</span></>}
        subtitle={<>{customerName} · due {formatDate(so.dueDate)}</>}
        breadcrumbs={[{ label: 'Dispatch', to: '/sales/dispatches' }, { label: so.soNo, to: `/sales/orders/${so.id}` }, { label: 'New dispatch' }]}
        actions={<StatusChip status={status} />} />

      {lines.length === 0 ? <Card><EmptyState icon={<CheckCircle2 />} title="Fully dispatched" message="Every line of this order has been dispatched." /></Card> : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
          <div className="flex flex-col gap-6">
            {lines.map((l) => {
              const lineQty = Object.values(qtys[l.lineId] ?? {}).reduce((a, v) => a + (Number(v) || 0), 0);
              const over = lineQty > l.pending + 1e-6;
              return (
                <Card key={l.lineId} data-testid="pick-line">
                  <CardHeader title={l.label} icon={<Boxes />}
                    subtitle={<>Pending <span className="num font-semibold text-ink">{formatNumber(l.pending)} {l.uom}</span> of {formatNumber(l.ordered)} · {formatNumber(l.available)} {l.uom} pickable in the FG Godown</>}
                    actions={<Button variant="secondary" size="sm" onClick={() => applyFifo(l.lineId)}><Sparkles /> Suggest FIFO</Button>} />
                  {l.lots.length === 0 ? <EmptyState icon={<Boxes />} message="No QC-passed, unheld lots in the FG Godown for this line." /> : (
                    <div className="overflow-x-auto px-2 pb-2">
                      <table className="w-full border-collapse text-[13px]">
                        <thead>
                          <tr className="border-b border-line text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
                            <th className="px-3 py-2 text-left">Lot</th><th className="px-3 py-2 text-left">Produced</th><th className="px-3 py-2 text-right">Age</th>
                            <th className="px-3 py-2 text-left">QC</th><th className="px-3 py-2 text-right">Available</th><th className="w-36 px-3 py-2 text-right">Pick</th>
                          </tr>
                        </thead>
                        <tbody>
                          {l.lots.map((lot, i) => {
                            const v = qtys[l.lineId]?.[lot.lotId] ?? '';
                            return (
                              <tr key={lot.lotId} data-testid="pick-lot" className={cn('border-b border-line/70 last:border-0', Number(v) > 0 && 'bg-brand-soft/40')}>
                                <td className="px-3 py-2.5"><span className="num font-semibold text-ink">{lot.lotNo}</span>{i === 0 && <span className="ml-2 rounded bg-info-soft px-1.5 py-px text-[10.5px] font-semibold text-info">Oldest</span>}{lot.reservedFor && <span className="ml-2 rounded bg-violet-soft px-1.5 py-px text-[10.5px] font-semibold text-violet">Reserved</span>}</td>
                                <td className="px-3 py-2.5 text-ink-2">{formatDate(lot.producedAt)}</td>
                                <td className="num px-3 py-2.5 text-right text-muted">{lot.ageDays} d</td>
                                <td className="px-3 py-2.5"><StatusChip status={lot.qcStatus} /></td>
                                <td className="num px-3 py-2.5 text-right">{formatNumber(lot.qty)}</td>
                                <td className="px-3 py-2 text-right">
                                  <Input aria-label={`Pick ${lot.lotNo}`} inputMode="decimal" value={v} placeholder="0" onChange={(e) => setQty(l.lineId, lot.lotId, e.target.value)}
                                    className="num h-9 text-right" aria-invalid={Number(v) > lot.qty || undefined} />
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                  <div className={cn('flex items-center justify-between border-t border-line px-5 py-3 text-[13px]', over ? 'text-bad' : 'text-ink-2')}>
                    <span>{over ? 'More than the pending quantity' : 'Picked for this line'}</span>
                    <span className="num font-display text-[16px] font-bold">{formatNumber(lineQty)} / {formatNumber(l.pending)} {l.uom}</span>
                  </div>
                </Card>
              );
            })}
          </div>

          <div className="flex flex-col gap-6">
            <Card>
              <CardHeader title="Vehicle" icon={<Truck />} subtitle="Details for the outward gate pass" />
              <div className="grid grid-cols-2 gap-4 px-5 pb-5">
                <Field label="Vehicle no." htmlFor="dn-veh" required className="col-span-2" error={error?.field === 'vehicleNo' ? error.message : undefined}>
                  <Input id="dn-veh" value={veh.vehicleNo} onChange={set('vehicleNo')} placeholder="UK06AB1234" className="num font-mono uppercase" />
                </Field>
                <Field label="Driver name" htmlFor="dn-driver" required error={error?.field === 'driverName' ? error.message : undefined}><Input id="dn-driver" value={veh.driverName} onChange={set('driverName')} /></Field>
                <Field label="Driver mobile" htmlFor="dn-mobile"><Input id="dn-mobile" value={veh.driverMobile} onChange={set('driverMobile')} inputMode="tel" /></Field>
                <Field label="Transporter" htmlFor="dn-trans"><Input id="dn-trans" value={veh.transporter} onChange={set('transporter')} /></Field>
                <Field label="LR no." htmlFor="dn-lr"><Input id="dn-lr" value={veh.lrNo} onChange={set('lrNo')} /></Field>
              </div>
            </Card>

            <Card>
              <CardHeader title="Weighment" icon={<Scale />} subtitle="Tare (empty) and gross (loaded) from the weighbridge" />
              <div className="grid grid-cols-2 gap-4 px-5 pb-4">
                <Field label="Tare (kg)" htmlFor="dn-tare"><Input id="dn-tare" inputMode="decimal" value={veh.tare} onChange={set('tare')} className="num text-right" /></Field>
                <Field label="Gross (kg)" htmlFor="dn-gross"><Input id="dn-gross" inputMode="decimal" value={veh.gross} onChange={set('gross')} className="num text-right" /></Field>
              </div>
              <div className="mx-5 mb-5 grid grid-cols-2 gap-3 rounded-xl bg-canvas p-4">
                <div><div className="text-[12px] text-muted">Picked</div><div data-testid="picked-total" className="num font-display text-[20px] font-bold text-ink">{pickedKgTotal !== undefined ? formatKg(pickedKgTotal) : formatNumber(picked)}</div></div>
                <div><div className="text-[12px] text-muted">Net weight</div><div data-testid="net-weight" className="num font-display text-[20px] font-bold text-ink">{net !== undefined ? formatKg(net) : '—'}</div></div>
              </div>
              {mismatch && net !== undefined && (
                <div role="alert" data-testid="weight-warning" className="mx-5 mb-5 flex flex-col gap-2 rounded-xl border border-warn/30 bg-warn-soft/70 p-4 text-[13px] animate-enter">
                  <div className="flex items-center gap-2 font-semibold text-warn"><AlertTriangle className="size-4" /> Net differs from picked by {formatNumber(mismatchPct(pickedKgTotal ?? picked, net), 2)}% (more than 1%)</div>
                  <label className="flex items-center gap-2 text-ink-2">
                    <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} className="size-4 accent-[var(--color-brand)]" />
                    I have re-checked the load and want to save anyway
                  </label>
                </div>
              )}
            </Card>

            {error && !['vehicleNo', 'driverName'].includes(error.field ?? '') && <div role="alert" className="rounded-xl border border-bad/25 bg-bad-soft/70 px-4 py-3 text-[13px] font-medium text-bad">{error.message}</div>}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" asChild><Link to="/sales/dispatches">Cancel</Link></Button>
              <Button size="lg" loading={saving} disabled={picked <= 0 || (mismatch && !accept)} onClick={() => void save()}><Truck /> Save dispatch</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

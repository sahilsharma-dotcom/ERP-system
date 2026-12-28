import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClipboardCheck, PackageCheck, PackageOpen, Truck } from 'lucide-react';
import { api, useAction, useApi, useSession } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { DataTable, type Column } from '@/components/DataTable';
import { EmptyState } from '@/components/EmptyState';
import { StatusChip } from '@/components/StatusChip';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/misc';
import { formatDate, formatINR, formatNumber, formatQty, formatTime } from '@/lib/format';
import { notify } from '@/lib/notify';
import { OVER_RECEIPT_PCT } from '../logic';
import type { GrnRow, PORow } from '../purchasing.service';
import { Meter } from '../components/bits';

/** S-62 AC2–3: the store keeper receives a delivery against its PO → GRN into the RM Store (QC pending). */
export function ReceiveGoodsPage() {
  const s = useSession();
  const nav = useNavigate();
  const trucks = useApi(() => api.purchasing.trucksInside(), [s?.plant]);
  const open = useApi(() => api.purchasing.openForGate(), [s?.plant]);
  const grns = useApi(() => api.purchasing.grns(), [s?.plant]);
  const [target, setTarget] = useState<{ po: PORow; gatePassId?: string; vehicleNo?: string } | null>(null);
  const waiting = (trucks.data ?? []).filter((t) => !t.grnDone);

  const cols: Column<GrnRow>[] = [
    { key: 'grnNo', header: 'GRN no.', accessor: (r) => r.grnNo, cell: (r) => <span className="num font-semibold text-ink">{r.grnNo}</span> },
    { key: 'date', header: 'Date', accessor: (r) => r.date, cell: (r) => formatDate(r.date) },
    { key: 'po', header: 'PO', accessor: (r) => r.poNo, cell: (r) => <span className="num">{r.poNo}</span> },
    { key: 'sup', header: 'Supplier', accessor: (r) => r.supplierName },
    { key: 'item', header: 'Item', accessor: (r) => r.itemSummary },
    { key: 'qty', header: 'Qty', align: 'right', accessor: (r) => r.qty, cell: (r) => <span className="num">{formatNumber(r.qty)}</span> },
    { key: 'value', header: 'Value', align: 'right', accessor: (r) => r.value, cell: (r) => <span className="num">{formatINR(r.value, 0)}</span> },
    { key: 'qc', header: 'QC', accessor: (r) => r.qcStatus ?? 'OK', cell: (r) => (r.qcStatus ? <StatusChip status={r.qcStatus} label={r.qcStatus === 'PENDING' ? 'QC pending' : undefined} /> : <Badge tone="ok">No QC</Badge>) },
  ];

  return (
    <div data-testid="page-receive-goods" className="space-y-6">
      <PageHeader eyebrow="Stores · Inward" title="Receive goods" subtitle={`GRN against a PO — less than ordered is fine; more than +${OVER_RECEIPT_PCT}% is blocked`}
        actions={<Button variant="secondary" onClick={() => nav('/purchasing/gate-in')}><Truck /> Gate in</Button>} />

      <Card className="animate-enter">
        <CardHeader icon={<Truck />} title="Trucks waiting to unload" subtitle="Gated in against a PO, no GRN yet" />
        <CardBody>
          {waiting.length === 0 ? <EmptyState icon={<Truck />} title="No trucks waiting" message="Trucks gated in against a PO show up here." /> : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {waiting.map((t) => (
                <div key={t.gatePass.id} data-testid="waiting-truck" className="card card-hover flex items-center gap-4 p-4">
                  <span className="brand-gradient grid size-11 shrink-0 place-items-center rounded-xl text-white [&_svg]:size-5"><Truck /></span>
                  <div className="min-w-0 flex-1">
                    <div className="num font-display text-[16px] font-bold tracking-wide text-ink">{t.gatePass.vehicleNo}</div>
                    <div className="truncate text-[13px] text-ink-2">{t.po.poNo} · {t.po.supplierName}</div>
                    <div className="text-[12px] text-muted">{t.po.itemSummary} · in at {formatTime(t.gatePass.inAt)} · {t.gatePass.passNo}</div>
                  </div>
                  <Button onClick={() => setTarget({ po: t.po, gatePassId: t.gatePass.id, vehicleNo: t.gatePass.vehicleNo })}><PackageCheck /> Receive</Button>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="animate-enter lg:col-span-1">
          <CardHeader icon={<PackageOpen />} title="Open POs" subtitle="Receive without a gate pass (hand delivery)" />
          <CardBody className="space-y-2">
            {(open.data ?? []).map((p) => (
              <button key={p.id} type="button" onClick={() => setTarget({ po: p })} className="card-hover flex w-full items-center gap-3 rounded-xl border border-line bg-surface p-3 text-left">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2"><span className="num text-[13px] font-semibold text-ink">{p.poNo}</span><StatusChip status={p.status} /></div>
                  <div className="truncate text-[12.5px] text-muted">{p.itemSummary} · {p.supplierName}</div>
                  <Meter pct={p.receivedPct} className="mt-1.5" />
                </div>
              </button>
            ))}
            {open.data?.length === 0 && <EmptyState icon={<ClipboardCheck />} message="No open POs" />}
          </CardBody>
        </Card>
        <Card className="animate-enter p-4 lg:col-span-2">
          <h3 className="mb-3 px-1 text-[15px] font-semibold">Recent GRNs</h3>
          <DataTable data={grns.data ?? []} columns={cols} rowKey={(r) => r.id} pageSize={8} csvName="grns" loading={grns.loading} emptyMessage="No GRNs yet" emptyIcon={<PackageCheck />} />
        </Card>
      </div>

      <GrnDialog target={target} onClose={() => setTarget(null)} />
    </div>
  );
}

function GrnDialog({ target, onClose }: { target: { po: PORow; gatePassId?: string; vehicleNo?: string } | null; onClose: () => void }) {
  const view = useApi(() => (target ? api.purchasing.order(target.po.id) : Promise.resolve(null)), [target?.po.id]);
  const [qty, setQty] = useState<Record<string, string>>({});
  const act = useAction(api.purchasing.createGrn);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setQty({}); act.clearError(); }, [target?.po.id]);
  const lines = view.data && target && view.data.po.id === target.po.id ? view.data.lines : [];
  const submit = async () => {
    if (!target) return;
    const grn = await act.run({ poId: target.po.id, gatePassId: target.gatePassId, lines: lines.map((l) => ({ itemId: l.itemId, qty: Number(qty[l.itemId] || 0) })) });
    if (grn) {
      notify.success(`${grn.grnNo} posted`, grn.qcStatus === 'PENDING' ? 'Stock is in the RM Store on QC hold' : 'Stock is in Stores');
      onClose();
    }
  };
  return (
    <Dialog open={!!target} onOpenChange={(v) => !v && onClose()}>
      <DialogContent size="lg" title={`Receive against ${target?.po.poNo ?? ''}`} description={target ? `${target.po.supplierName}${target.vehicleNo ? ` · ${target.vehicleNo}` : ''}` : undefined}
        footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={submit} loading={act.pending} disabled={!Object.values(qty).some((v) => Number(v) > 0)}><PackageCheck /> Post GRN</Button></>}>
        <div className="space-y-3">
          {lines.map((l) => {
            const max = l.qty * (1 + OVER_RECEIPT_PCT / 100) - l.receivedQty;
            const v = Number(qty[l.itemId] || 0);
            const over = v > max + 1e-9;
            return (
              <div key={l.itemId} className="rounded-2xl border border-line p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="font-semibold text-ink">{l.itemName} <span className="text-[12px] font-normal text-faint">{l.itemCode}</span></div>
                  <div className="num text-[12.5px] text-muted">Ordered {formatQty(l.qty, l.uom)} · received {formatNumber(l.receivedQty)} · balance <b className="text-ink">{formatNumber(l.balance)}</b></div>
                </div>
                <div className="mt-3 flex items-center gap-3">
                  <label htmlFor={`grn-${l.itemId}`} className="text-[13px] font-medium text-ink-2">Received qty</label>
                  <Input id={`grn-${l.itemId}`} inputMode="decimal" className="num w-44" aria-invalid={over || undefined} trailing={l.uom}
                    value={qty[l.itemId] ?? ''} onChange={(e) => setQty((q) => ({ ...q, [l.itemId]: e.target.value.replace(/[^\d.]/g, '') }))} />
                  <Button size="sm" variant="ghost" onClick={() => setQty((q) => ({ ...q, [l.itemId]: String(l.balance) }))}>Fill balance</Button>
                </div>
                <p className={`mt-2 text-[12.5px] ${over ? 'font-semibold text-bad' : 'text-muted'}`}>
                  {over ? `More than +${OVER_RECEIPT_PCT}% — at most ${formatNumber(max, 2)} ${l.uom} can be received` : `Up to ${formatNumber(max, 2)} ${l.uom} allowed (+${OVER_RECEIPT_PCT}%)`}
                </p>
              </div>
            );
          })}
          {act.error && <p role="alert" className="text-[13px] font-medium text-bad">{act.error.message}</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}

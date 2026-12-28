import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Hourglass, IndianRupee, Plus, Recycle, Scale, Trash2, Truck } from 'lucide-react';
import { useApi } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { DataTable, type Column } from '@/components/DataTable';
import { Field } from '@/components/FormField';
import { KpiTile } from '@/components/KpiTile';
import { StatusChip } from '@/components/StatusChip';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { formatDate, formatINR, formatKg, formatNumber } from '@/lib/format';
import { round2 } from '@/lib/gst';
import { notify } from '@/lib/notify';
import { toErrorInfo } from '@/lib/errors';
import { cn } from '@/lib/utils';
import { salesApi } from './api';
import type { ScrapSaleRow, ScrapStockRow } from './scrapSale.service';

/** S-76: Scrap Yard stock, "Sell scrap" and the scrap sales register. `?sell=1` opens the form (link from the Scrap Yard). */
export function ScrapSalesPage() {
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const stock = useApi(() => salesApi.scrapYardStock(), []);
  const sales = useApi(() => salesApi.scrapSales(), []);
  const mtd = useApi(() => salesApi.scrapRevenueMTD(), []);
  const [open, setOpen] = useState(params.get('sell') === '1');
  const rows = sales.data ?? [];
  const yard = stock.data ?? [];
  const pending = rows.filter((r) => r.status === 'PENDING_APPROVAL').length;

  const columns: Column<ScrapSaleRow>[] = [
    { key: 'inv', header: 'Scrap invoice', accessor: (r) => r.invoiceNo, cell: (r) => <span className="num font-semibold text-ink">{r.invoiceNo}</span> },
    { key: 'date', header: 'Date', accessor: (r) => r.createdAt, cell: (r) => formatDate(r.createdAt) },
    { key: 'buyer', header: 'Buyer', accessor: (r) => r.buyerName, cell: (r) => <div><div className="font-medium text-ink">{r.buyerName}</div><div className="text-[12px] text-muted">{r.items}</div></div> },
    { key: 'kg', header: 'Kg', align: 'right', accessor: (r) => r.kg, cell: (r) => formatNumber(r.kg) },
    { key: 'taxable', header: 'Taxable', align: 'right', accessor: (r) => r.taxable, cell: (r) => formatINR(r.taxable) },
    { key: 'total', header: 'Total', align: 'right', accessor: (r) => r.total, cell: (r) => <span className="num font-semibold text-ink">{formatINR(r.total)}</span> },
    { key: 'gp', header: 'Gate pass', accessor: (r) => r.passNo, cell: (r) => <span className="num text-[12.5px]">{r.passNo}</span> },
    { key: 'status', header: 'Status', accessor: (r) => r.status, cell: (r) => <StatusChip status={r.status} label={r.status === 'CLOSED' ? 'Gone out' : r.status === 'APPROVED' ? 'Approved · at gate' : undefined} /> },
  ];

  const close = (o: boolean) => {
    setOpen(o);
    if (!o && params.get('sell')) setParams({}, { replace: true });
  };

  return (
    <div data-testid="page-scrap-sales" className="flex flex-col gap-6">
      <PageHeader eyebrow="Inventory · Scrap Yard" title="Scrap sales" subtitle="Sell labels, caps and process waste by weight. Material leaves only after Plant Head approval and gate OUT."
        actions={<Button onClick={() => setOpen(true)}><Recycle /> Sell scrap</Button>} />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiTile label="Scrap revenue MTD" value={mtd.data !== undefined ? mtd.data / 1000 : undefined} unit="k ₹" decimals={1} icon={<IndianRupee />} hint={<span className="text-muted">taxable, gone out</span>} />
        <KpiTile label="In Scrap Yard" value={yard.reduce((s, r) => s + r.onHand, 0)} unit="kg" decimals={0} icon={<Recycle />} />
        <KpiTile label="Committed on passes" value={yard.reduce((s, r) => s + r.committed, 0)} unit="kg" decimals={0} icon={<Truck />} />
        <KpiTile label="Awaiting approval" value={pending} decimals={0} icon={<Hourglass />} band={pending ? 'AMBER' : undefined} />
      </div>

      <div data-testid="scrap-yard" className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {yard.map((r) => <YardCard key={r.itemId} r={r} />)}
      </div>

      <DataTable data={rows} columns={columns} rowKey={(r) => r.id} loading={sales.loading} csvName="scrap-sales" onRowClick={(r) => nav(`/sales/scrap-sales/${r.id}`)}
        emptyMessage="No scrap sold yet" emptyIcon={<Recycle />} />

      <SellScrapDialog open={open} onOpenChange={close} stock={yard} onDone={(id) => nav(`/sales/scrap-sales/${id}`)} />
    </div>
  );
}

function YardCard({ r }: { r: ScrapStockRow }) {
  const pct = r.onHand > 0 ? (r.committed / r.onHand) * 100 : 0;
  return (
    <Card className="relative overflow-hidden p-5">
      <div className="absolute -right-6 -top-6 size-24 rounded-full bg-warn-soft/70" />
      <div className="relative flex items-start justify-between gap-2">
        <div>
          <div className="num text-[11.5px] font-semibold text-muted">{r.code} · HSN {r.hsn}</div>
          <div className="font-display text-[15px] font-bold text-ink">{r.name}</div>
        </div>
        <span className="grid size-9 place-items-center rounded-xl bg-warn-soft text-warn"><Recycle className="size-4" /></span>
      </div>
      <div className="relative mt-3 flex items-baseline gap-1"><span className="num font-display text-[26px] font-bold text-ink">{formatNumber(r.available)}</span><span className="text-muted">kg free</span></div>
      <div className="relative mt-2 h-1.5 overflow-hidden rounded-full bg-ink/[0.06]"><div className="h-full rounded-full bg-warn" style={{ width: `${pct}%` }} /></div>
      <div className="relative mt-1.5 flex justify-between text-[11.5px] text-muted">
        <span>{formatKg(r.onHand)} on hand · {formatKg(r.committed)} on passes</span>
        {r.lastRate && <span>last ₹{formatNumber(r.lastRate, 2)}/kg</span>}
      </div>
    </Card>
  );
}

interface LineState { itemId: string; kg: string; rate: string }

export function SellScrapDialog({ open, onOpenChange, stock, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; stock: ScrapStockRow[]; onDone: (id: string) => void }) {
  const buyers = useApi(() => salesApi.scrapBuyers(), []);
  const [buyerId, setBuyerId] = useState('');
  const [lines, setLines] = useState<LineState[]>([{ itemId: '', kg: '', rate: '' }]);
  const [veh, setVeh] = useState({ vehicleNo: '', driverName: '', tare: '', gross: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  useEffect(() => {
    if (!open) return;
    setError(undefined);
  }, [open]);

  const net = Number(veh.gross) > Number(veh.tare) && Number(veh.tare) > 0 ? Number(veh.gross) - Number(veh.tare) : undefined;
  const amount = (l: LineState) => round2((Number(l.kg) || 0) * (Number(l.rate) || 0));
  const taxable = round2(lines.reduce((s, l) => s + amount(l), 0));
  const gst = round2(lines.reduce((s, l) => s + amount(l) * ((stock.find((x) => x.itemId === l.itemId)?.gstRate ?? 18) / 100), 0));
  const setLine = (i: number, p: Partial<LineState>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...p } : l)));

  const save = async () => {
    setSaving(true);
    setError(undefined);
    try {
      const r = await salesApi.createScrapSale({
        buyerId, lines: lines.filter((l) => l.itemId).map((l) => ({ itemId: l.itemId, kg: Number(l.kg), rate: Number(l.rate) })),
        vehicleNo: veh.vehicleNo || undefined, driverName: veh.driverName || undefined,
        tare: veh.tare ? Number(veh.tare) : undefined, gross: veh.gross ? Number(veh.gross) : undefined,
      });
      notify.success(`${r.invoice.invoiceNo} raised`, `Gate pass ${r.gatePass.passNo} sent to the Plant Head for approval.`);
      onOpenChange(false);
      setBuyerId('');
      setLines([{ itemId: '', kg: '', rate: '' }]);
      setVeh({ vehicleNo: '', driverName: '', tare: '', gross: '' });
      onDone(r.sale.id);
    } catch (e) {
      setError(toErrorInfo(e).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg" title="Sell scrap" description="Raises a scrap invoice and a non-returnable gate pass for Plant Head approval."
        footer={<>
          <span className="mr-auto text-[13px] text-muted">Taxable <span className="num font-semibold text-ink">{formatINR(taxable)}</span> + GST <span className="num">{formatINR(gst)}</span></span>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button loading={saving} disabled={!buyerId} onClick={() => void save()}><Recycle /> Raise invoice &amp; gate pass</Button>
        </>}>
        <div data-testid="sell-scrap-form" className="flex flex-col gap-5">
          <Field label="Scrap buyer" htmlFor="ss-buyer" required>
            <Select id="ss-buyer" placeholder="Select a scrap buyer…" value={buyerId} onChange={(e) => setBuyerId(e.target.value)}
              options={(buyers.data ?? []).map((b) => ({ value: b.id, label: `${b.name} · ${b.town}` }))} />
          </Field>

          <div className="flex flex-col gap-2">
            <div className="eyebrow">Items</div>
            {lines.map((l, i) => {
              const s = stock.find((x) => x.itemId === l.itemId);
              const over = s && Number(l.kg) > s.available;
              return (
                <div key={i} className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2 rounded-xl border border-line bg-canvas/50 p-3">
                  <Field label={`Item ${i + 1}`} htmlFor={`ss-item-${i}`}>
                    <Select id={`ss-item-${i}`} placeholder="Scrap item…" value={l.itemId} onChange={(e) => setLine(i, { itemId: e.target.value, rate: l.rate || String(stock.find((x) => x.itemId === e.target.value)?.lastRate ?? '') })}
                      options={stock.map((x) => ({ value: x.itemId, label: `${x.name} (${formatNumber(x.available)} kg)`, disabled: x.available <= 0 }))} />
                  </Field>
                  <Field label={`Kg ${i + 1}`} htmlFor={`ss-kg-${i}`} error={over ? `Only ${formatNumber(s!.available)} kg` : undefined}>
                    <Input id={`ss-kg-${i}`} inputMode="decimal" value={l.kg} onChange={(e) => setLine(i, { kg: e.target.value })} className="num text-right" aria-invalid={over || undefined} />
                  </Field>
                  <Field label={`₹/kg ${i + 1}`} htmlFor={`ss-rate-${i}`}>
                    <Input id={`ss-rate-${i}`} inputMode="decimal" value={l.rate} onChange={(e) => setLine(i, { rate: e.target.value })} className="num text-right" />
                  </Field>
                  <Button variant="ghost" size="icon" aria-label={`Remove item ${i + 1}`} disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}><Trash2 /></Button>
                </div>
              );
            })}
            <Button variant="secondary" size="sm" className="self-start" onClick={() => setLines((ls) => [...ls, { itemId: '', kg: '', rate: '' }])}><Plus /> Add item</Button>
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Field label="Vehicle no." htmlFor="ss-veh"><Input id="ss-veh" value={veh.vehicleNo} onChange={(e) => setVeh({ ...veh, vehicleNo: e.target.value })} className="num font-mono uppercase" placeholder="UK06AB1234" /></Field>
            <Field label="Driver" htmlFor="ss-driver"><Input id="ss-driver" value={veh.driverName} onChange={(e) => setVeh({ ...veh, driverName: e.target.value })} /></Field>
            <Field label="Tare (kg)" htmlFor="ss-tare"><Input id="ss-tare" inputMode="decimal" value={veh.tare} onChange={(e) => setVeh({ ...veh, tare: e.target.value })} className="num text-right" /></Field>
            <Field label="Gross (kg)" htmlFor="ss-gross"><Input id="ss-gross" inputMode="decimal" value={veh.gross} onChange={(e) => setVeh({ ...veh, gross: e.target.value })} className="num text-right" /></Field>
          </div>
          {net !== undefined && (
            <div className="flex items-center justify-between rounded-xl bg-canvas px-4 py-3 text-[13px]">
              <span className="flex items-center gap-2 text-muted"><Scale className="size-4" /> Net from weighment <span className="num font-semibold text-ink">{formatKg(net)}</span></span>
              <Button variant="link" onClick={() => setLine(0, { kg: String(net) })}>Use for item 1</Button>
            </div>
          )}
          {error && <div role="alert" className={cn('rounded-xl border border-bad/25 bg-bad-soft/70 px-4 py-3 text-[13px] font-medium text-bad')}>{error}</div>}
        </div>
      </DialogContent>
    </Dialog>
  );
}

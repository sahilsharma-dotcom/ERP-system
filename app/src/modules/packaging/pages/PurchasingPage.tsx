import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRightLeft, ClipboardList, FileText, PackagePlus, Plus, ShoppingCart, Truck } from 'lucide-react';
import { api, useAction, useApi, useSession } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { DataTable, type Column } from '@/components/DataTable';
import { StatusChip } from '@/components/StatusChip';
import { KpiTile } from '@/components/KpiTile';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Input, Textarea } from '@/components/ui/input';
import { Field } from '@/components/FormField';
import { Select } from '@/components/ui/select';
import { Segmented, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatDate, formatINR, formatINRCompact, formatNumber, formatQty } from '@/lib/format';
import { notify } from '@/lib/notify';
import { addDays, today } from '@/lib/time';
import type { PurchaseOrderStatus } from '@/types';
import type { PORow, PRRow } from '../purchasing.service';
import { Meter, PoKindBadge } from '../components/bits';

type PoFilter = 'ALL' | PurchaseOrderStatus;

/** S-61: purchase requests → pre-facto POs, PO list with Open / Partly received / Closed. */
export function PurchasingPage() {
  const s = useSession();
  const nav = useNavigate();
  const [tab, setTab] = useState('orders');
  const [filter, setFilter] = useState<PoFilter>('ALL');
  const [newPr, setNewPr] = useState(false);
  const [convert, setConvert] = useState<PRRow | null>(null);
  const pos = useApi(() => api.purchasing.orders(), [s?.plant]);
  const prs = useApi(() => api.purchasing.requests(), [s?.plant]);
  const canConvert = s?.role === 'PO' || s?.role === 'PH';

  const rows = useMemo(() => (pos.data ?? []).filter((p) => filter === 'ALL' || p.status === filter), [pos.data, filter]);
  const openPrs = (prs.data ?? []).filter((p) => p.status === 'OPEN');
  const live = (pos.data ?? []).filter((p) => !p.postFacto && p.status !== 'CLOSED');

  const poCols: Column<PORow>[] = [
    { key: 'poNo', header: 'PO no.', accessor: (r) => r.poNo, cell: (r) => <span className="num font-semibold text-ink">{r.poNo}</span> },
    { key: 'date', header: 'Date', accessor: (r) => r.date, cell: (r) => formatDate(r.date) },
    { key: 'supplier', header: 'Supplier', accessor: (r) => r.supplierName, cell: (r) => <span className="font-medium text-ink">{r.supplierName}</span> },
    { key: 'item', header: 'Item', accessor: (r) => r.itemSummary },
    { key: 'kind', header: 'Type', accessor: (r) => (r.postFacto ? 'Post-facto' : 'Pre-facto'), cell: (r) => <PoKindBadge postFacto={r.postFacto} /> },
    { key: 'qty', header: 'Ordered', align: 'right', accessor: (r) => r.orderedQty, cell: (r) => <span className="num">{formatQty(r.orderedQty, r.uom)}</span> },
    { key: 'recv', header: 'Received', accessor: (r) => r.receivedPct, cell: (r) => (
      <div className="w-28"><div className="num mb-1 text-[12px] text-muted">{formatNumber(r.receivedQtyTotal)} · {r.receivedPct}%</div><Meter pct={r.receivedPct} tone={r.status === 'CLOSED' ? 'ok' : 'brand'} /></div>
    ) },
    { key: 'value', header: 'Value (incl. GST)', align: 'right', accessor: (r) => r.value, cell: (r) => <span className="num">{formatINR(r.value, 0)}</span> },
    { key: 'delivery', header: 'Delivery', accessor: (r) => r.deliveryDate ?? '', cell: (r) => (r.deliveryDate ? formatDate(r.deliveryDate) : '—') },
    { key: 'status', header: 'Status', accessor: (r) => r.status, cell: (r) => <StatusChip status={r.status} /> },
  ];
  const prCols: Column<PRRow>[] = [
    { key: 'prNo', header: 'PR no.', accessor: (r) => r.prNo, cell: (r) => <span className="num font-semibold text-ink">{r.prNo}</span> },
    { key: 'item', header: 'Item', accessor: (r) => r.itemName, cell: (r) => <span><span className="font-medium text-ink">{r.itemName}</span> <span className="text-faint">· {r.itemCode}</span></span> },
    { key: 'qty', header: 'Qty', align: 'right', accessor: (r) => r.qty, cell: (r) => <span className="num">{formatQty(r.qty, r.uom)}</span> },
    { key: 'req', header: 'Required by', accessor: (r) => r.requiredBy, cell: (r) => <span className={r.overdue ? 'font-semibold text-bad' : ''}>{formatDate(r.requiredBy)}</span> },
    { key: 'by', header: 'Requested by', accessor: (r) => r.requestedBy },
    { key: 'status', header: 'Status', accessor: (r) => r.status, cell: (r) => <StatusChip status={r.status} label={r.status === 'CONVERTED' ? `PO ${r.poNo ?? ''}`.trim() : undefined} /> },
    { key: 'act', header: '', csv: false, sortable: false, accessor: () => '', align: 'right', cell: (r) => (r.status === 'OPEN' && canConvert ? (
      <Button size="sm" variant="soft" onClick={(e) => { e.stopPropagation(); setConvert(r); }}><ArrowRightLeft /> Convert to PO</Button>
    ) : r.poId ? <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); nav(`/purchasing/po/${r.poId}`); }}><FileText /> View PO</Button> : null) },
  ];

  return (
    <div data-testid="page-purchasing" className="space-y-6">
      <PageHeader eyebrow="Laminators · Procurement" title="Purchasing" subtitle="Granules, filler, masterbatch, film and consumables — raised before the material arrives"
        actions={<>
          <Button variant="secondary" onClick={() => nav('/purchasing/receive')}><Truck /> Receive goods</Button>
          <Button onClick={() => setNewPr(true)}><Plus /> New purchase request</Button>
        </>} />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiTile label="Open POs" value={live.length} decimals={0} icon={<ShoppingCart />} hint={<span className="text-muted">{live.filter((p) => p.status === 'PARTLY_RECEIVED').length} partly received</span>} />
        <KpiTile label="Balance on order (₹ lakh)" value={live.reduce((a, p) => a + p.value * (1 - p.receivedPct / 100), 0) / 1e5} decimals={1} unit="L" icon={<FileText />}
          hint={<span className="num text-muted">{formatINRCompact(live.reduce((a, p) => a + p.value, 0))} ordered</span>} />
        <KpiTile label="Requests to convert" value={openPrs.length} decimals={0} icon={<ClipboardList />} band={openPrs.length ? 'AMBER' : undefined} />
        <KpiTile label="Due this week" value={live.filter((p) => p.deliveryDate && p.deliveryDate <= addDays(today(), 7)).length} decimals={0} icon={<Truck />} />
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="orders" count={pos.data?.length}>Purchase orders</TabsTrigger>
          <TabsTrigger value="requests" count={openPrs.length}>Purchase requests</TabsTrigger>
        </TabsList>
        <TabsContent value="orders" className="mt-4">
          <Card className="p-4">
            <DataTable data={rows} columns={poCols} rowKey={(r) => r.id} csvName="purchase-orders" loading={pos.loading} initialSort={{ key: 'poNo', desc: true }}
              onRowClick={(r) => nav(r.postFacto ? `/procurement/po/${r.id}` : `/purchasing/po/${r.id}`)} emptyMessage="No purchase orders yet" emptyIcon={<ShoppingCart />}
              toolbar={<Segmented<PoFilter> size="sm" value={filter} onChange={setFilter} options={[
                { value: 'ALL', label: 'All' }, { value: 'OPEN', label: 'Open' }, { value: 'PARTLY_RECEIVED', label: 'Partly received' }, { value: 'CLOSED', label: 'Closed' },
              ]} />} />
          </Card>
        </TabsContent>
        <TabsContent value="requests" className="mt-4">
          <Card className="p-4">
            <DataTable data={prs.data ?? []} columns={prCols} rowKey={(r) => r.id} csvName="purchase-requests" loading={prs.loading}
              emptyMessage="No purchase requests" emptyIcon={<ClipboardList />} />
          </Card>
        </TabsContent>
      </Tabs>

      <NewPrDialog open={newPr} onOpenChange={setNewPr} onCreated={() => setTab('requests')} />
      <ConvertDialog pr={convert} onClose={() => setConvert(null)} onDone={(id) => nav(`/purchasing/po/${id}`)} />
    </div>
  );
}

function NewPrDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (v: boolean) => void; onCreated: () => void }) {
  const items = useApi(() => api.purchasing.items(), []);
  const [itemId, setItemId] = useState('');
  const [qty, setQty] = useState('');
  const [requiredBy, setRequiredBy] = useState(addDays(today(), 7));
  const create = useAction(api.purchasing.createPR);
  const item = items.data?.find((i) => i.id === itemId);
  const submit = async () => {
    const pr = await create.run({ itemId, qty: Number(qty), requiredBy });
    if (pr) {
      notify.success(`${pr.prNo} raised`, `${formatQty(pr.qty, item?.uom ?? 'kg')} · required by ${formatDate(pr.requiredBy)}`);
      setItemId(''); setQty('');
      onOpenChange(false);
      onCreated();
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="New purchase request" description="Item, quantity and when it is needed — the purchase officer converts it to a PO."
        footer={<><Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button><Button onClick={submit} loading={create.pending} disabled={!itemId || !qty}><PackagePlus /> Raise request</Button></>}>
        <div className="grid gap-4">
          <Field label="Item" htmlFor="pr-item" required>
            <Select id="pr-item" value={itemId} onChange={(e) => setItemId(e.target.value)} placeholder="Pick an item…"
              options={(items.data ?? []).map((i) => ({ value: i.id, label: `${i.name} · ${i.code}` }))} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Qty" htmlFor="pr-qty" required error={create.error?.message.match(/qty/i) ? create.error.message : undefined}>
              <Input id="pr-qty" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value.replace(/[^\d.]/g, ''))} trailing={item?.uom ?? 'kg'} className="num" />
            </Field>
            <Field label="Required by" htmlFor="pr-date" required>
              <Input id="pr-date" type="date" min={today()} value={requiredBy} onChange={(e) => setRequiredBy(e.target.value)} />
            </Field>
          </div>
          {create.error && !create.error.message.match(/qty/i) && <p role="alert" className="text-[13px] font-medium text-bad">{create.error.message}</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ConvertDialog({ pr, onClose, onDone }: { pr: PRRow | null; onClose: () => void; onDone: (poId: string) => void }) {
  const sups = useApi(() => api.purchasing.suppliers(), []);
  const items = useApi(() => api.purchasing.items(), []);
  const [supplierId, setSupplierId] = useState('');
  const [rate, setRate] = useState('');
  const [gst, setGst] = useState('');
  const [delivery, setDelivery] = useState('');
  const [terms, setTerms] = useState('');
  const act = useAction(api.purchasing.convert);
  const item = items.data?.find((i) => i.id === pr?.itemId);
  const gstRate = gst === '' ? item?.gstRate ?? 18 : Number(gst);
  const taxable = (pr?.qty ?? 0) * (Number(rate) || 0);
  const submit = async () => {
    if (!pr) return;
    const po = await act.run(pr.id, { supplierId, rate: Number(rate), gstRate, deliveryDate: delivery || pr.requiredBy, terms: terms || undefined });
    if (po) {
      notify.success(`${po.poNo} created`, `From ${pr.prNo}`);
      onClose();
      onDone(po.id);
    }
  };
  return (
    <Dialog open={!!pr} onOpenChange={(v) => !v && onClose()}>
      <DialogContent size="lg" title={`Convert ${pr?.prNo ?? ''} to a PO`} description={pr ? `${pr.itemName} · ${formatQty(pr.qty, pr.uom)} · required by ${formatDate(pr.requiredBy)}` : undefined}
        footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={submit} loading={act.pending} disabled={!supplierId || !rate}><ArrowRightLeft /> Create PO</Button></>}>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label="Supplier" htmlFor="cv-sup" required className="md:col-span-2">
            <Select id="cv-sup" value={supplierId} onChange={(e) => setSupplierId(e.target.value)} placeholder="Pick a supplier…"
              options={(sups.data ?? []).map((p) => ({ value: p.id, label: `${p.name}, ${p.town}` }))} />
          </Field>
          <Field label="Rate" htmlFor="cv-rate" required>
            <Input id="cv-rate" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value.replace(/[^\d.]/g, ''))} leading={<span>₹</span>} trailing={`/${pr?.uom ?? 'kg'}`} className="num" />
          </Field>
          <Field label="GST %" htmlFor="cv-gst">
            <Input id="cv-gst" inputMode="decimal" value={gst === '' ? String(item?.gstRate ?? 18) : gst} onChange={(e) => setGst(e.target.value.replace(/[^\d.]/g, ''))} trailing="%" className="num" />
          </Field>
          <Field label="Delivery date" htmlFor="cv-del">
            <Input id="cv-del" type="date" min={today()} value={delivery || pr?.requiredBy || ''} onChange={(e) => setDelivery(e.target.value)} />
          </Field>
          <div className="rounded-xl border border-line bg-canvas/60 p-3 text-[13px]">
            <div className="flex justify-between"><span className="text-muted">Taxable</span><span className="num font-semibold">{formatINR(taxable)}</span></div>
            <div className="flex justify-between"><span className="text-muted">GST {gstRate}%</span><span className="num">{formatINR((taxable * gstRate) / 100)}</span></div>
            <div className="mt-1 flex justify-between border-t border-line pt-1"><span className="font-semibold">PO total</span><span className="num font-display font-bold">{formatINR(taxable * (1 + gstRate / 100))}</span></div>
          </div>
          <Field label="Terms" htmlFor="cv-terms" className="md:col-span-2" hint="Leave blank for the standard terms">
            <Textarea id="cv-terms" value={terms} onChange={(e) => setTerms(e.target.value)} placeholder="Delivery at our Kashipur works, freight included…" />
          </Field>
          {act.error && <p role="alert" className="text-[13px] font-medium text-bad md:col-span-2">{act.error.message}</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}

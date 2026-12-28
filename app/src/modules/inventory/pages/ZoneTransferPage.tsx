import { useMemo, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { ArrowLeftRight, ArrowRight, Lock, MoveRight } from 'lucide-react';
import { api, useAction, useApi } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { DataTable, type Column } from '@/components/DataTable';
import { Field } from '@/components/FormField';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { formatDate, formatNumber, formatTime } from '@/lib/format';
import { notify } from '@/lib/notify';
import { cn } from '@/lib/utils';
import { AvailableMeter } from '../components/AvailableMeter';

type TransferRow = Awaited<ReturnType<typeof api.inventory.transfers>>[number];

export function ZoneTransferPage() {
  const { id: highlightId } = useParams<{ id?: string }>();
  const items = useApi(() => api.masters.items(), []);
  const zones = useApi(() => api.masters.zones(), []);
  const transfers = useApi(() => api.inventory.transfers(), []);

  const [itemId, setItemId] = useState('');
  const [gradeId, setGradeId] = useState('');
  const [fromZoneId, setFrom] = useState('');
  const [toZoneId, setTo] = useState('');
  const [lotId, setLotId] = useState('');
  const [qty, setQty] = useState('');
  const [remark, setRemark] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const item = items.data?.find((i) => i.id === itemId);
  const grades = useApi(() => (itemId ? api.masters.grades(itemId) : Promise.resolve([])), [itemId]);
  const lots = useApi(() => (itemId && fromZoneId ? api.inventory.lotsInZone({ itemId, gradeId, zoneId: fromZoneId }) : Promise.resolve([])), [itemId, gradeId, fromZoneId]);
  const needsGrade = !!grades.data?.length;
  const ready = !!(itemId && fromZoneId && (!needsGrade || gradeId || lotId));
  const avail = useApi(() => (ready ? api.inventory.available({ itemId, gradeId, lotId, zoneId: fromZoneId }) : Promise.resolve(undefined)), [ready, itemId, gradeId, lotId, fromZoneId]);

  const submit = useAction(api.inventory.transfer);
  const zoneName = (id: string) => zones.data?.find((z) => z.id === id)?.name;

  const pickItem = (id: string) => {
    setItemId(id);
    setGradeId('');
    setLotId('');
    const it = items.data?.find((i) => i.id === id);
    const z = zones.data?.find((x) => x.code === it?.defaultZone);
    if (z && !fromZoneId) setFrom(z.id);
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!itemId) errs.item = 'Pick an item';
    if (needsGrade && !gradeId && !lotId) errs.grade = 'Pick a grade';
    if (!fromZoneId) errs.from = 'Pick the from zone';
    if (!toZoneId) errs.to = 'Pick the to zone';
    if (fromZoneId && toZoneId && fromZoneId === toZoneId) errs.to = 'From and To zones must be different';
    const q = Number(qty);
    if (!qty || !(q > 0)) errs.qty = 'Enter a quantity above zero';
    else if (avail.data && q > avail.data.available) errs.qty = `Only ${formatNumber(avail.data.available)} ${avail.data.uom} available`;
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const zt = await submit.run({ itemId, gradeId: gradeId || undefined, lotId: lotId || undefined, fromZoneId, toZoneId, qty: q, remark });
    if (zt) {
      notify.success(`Transfer ${zt.ztNo} posted`, `${formatNumber(q)} ${item?.uom ?? ''} ${zoneName(fromZoneId)} → ${zoneName(toZoneId)}`);
      setQty('');
      setRemark('');
      setLotId('');
    }
  };

  const zoneOptions = (zones.data ?? []).map((z) => ({ value: z.id, label: z.name }));

  const columns = useMemo<Column<TransferRow>[]>(() => [
    { key: 'no', header: 'Transfer no.', accessor: (r) => r.ztNo, cell: (r) => <span className="num font-medium text-ink">{r.ztNo}</span> },
    { key: 'date', header: 'Date', accessor: (r) => r.createdAt, cell: (r) => <span className="num">{formatDate(r.createdAt)} <span className="text-faint">{formatTime(r.createdAt)}</span></span> },
    { key: 'item', header: 'Item', accessor: (r) => `${r.itemName} ${r.gradeName ?? ''}`, cell: (r) => (
      <div><p className="font-medium text-ink">{r.itemName}</p><p className="text-[11.5px] text-faint">{[r.gradeName, r.lotNo].filter(Boolean).join(' · ') || '—'}</p></div>
    ) },
    { key: 'route', header: 'From → To', accessor: (r) => `${r.fromZoneName} ${r.toZoneName}`, cell: (r) => (
      <span className="inline-flex items-center gap-1.5 text-ink-2">{r.fromZoneName}<MoveRight className="size-3.5 text-brand" />{r.toZoneName}</span>
    ) },
    { key: 'qty', header: 'Qty', align: 'right', accessor: (r) => r.qty, cell: (r) => <span className="num font-semibold text-ink">{formatNumber(r.qty)} <span className="text-[11.5px] font-normal text-faint">{r.uom}</span></span> },
    { key: 'remark', header: 'Remark', accessor: (r) => r.remark ?? '', cell: (r) => <span className="text-muted">{r.remark ?? '—'}</span> },
  ], []);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Inventory" title="Zone transfer" subtitle="Move material between zones so the system matches the floor"
        breadcrumbs={[{ label: 'Stock by zone', to: '/inventory' }, { label: 'Zone transfer' }]} />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        <Card className="h-fit">
          <CardHeader title="New transfer" subtitle="Posts one out and one in movement under a ZT document" icon={<ArrowLeftRight />} />
          <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4 px-5 pb-5">
            <Field label="Item" htmlFor="zt-item" error={errors.item} required>
              <Select id="zt-item" aria-label="Item" value={itemId} onChange={(e) => pickItem(e.target.value)} placeholder="Select item"
                options={(items.data ?? []).map((i) => ({ value: i.id, label: `${i.name} · ${i.code}` }))} />
            </Field>
            {needsGrade && (
              <Field label="Grade" htmlFor="zt-grade" error={errors.grade} required>
                <Select id="zt-grade" aria-label="Grade" value={gradeId} onChange={(e) => { setGradeId(e.target.value); setLotId(''); }} placeholder="Select grade"
                  options={(grades.data ?? []).map((g) => ({ value: g.id, label: g.name }))} />
              </Field>
            )}
            <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
              <Field label="From zone" htmlFor="zt-from" error={errors.from} required>
                <Select id="zt-from" aria-label="From zone" value={fromZoneId} onChange={(e) => { setFrom(e.target.value); setLotId(''); }} placeholder="From" options={zoneOptions} />
              </Field>
              <div className="mb-2 grid size-7 place-items-center rounded-full bg-brand-soft text-brand"><ArrowRight className="size-4" /></div>
              <Field label="To zone" htmlFor="zt-to" error={errors.to} required>
                <Select id="zt-to" aria-label="To zone" value={toZoneId} onChange={(e) => setTo(e.target.value)} placeholder="To" options={zoneOptions} />
              </Field>
            </div>
            {!!lots.data?.length && (
              <Field label="Lot (optional)" htmlFor="zt-lot" hint="Leave blank to move oldest stock first">
                <Select id="zt-lot" aria-label="Lot" value={lotId} onChange={(e) => setLotId(e.target.value)} placeholder="Any lot (FIFO)"
                  options={lots.data.map((l) => ({ value: l.lotId, label: `${l.lotNo} · ${formatNumber(l.qty)} ${item?.uom ?? ''}${l.blocked ? ' · on hold' : ''}`, disabled: l.blocked }))} />
              </Field>
            )}

            <AvailableMeter data={avail.data} ready={ready} requested={Number(qty) || 0} />

            <Field label="Quantity" htmlFor="zt-qty" error={errors.qty} required>
              <Input id="zt-qty" aria-label="Quantity" inputMode="decimal" type="number" min={0} step="any" value={qty} onChange={(e) => setQty(e.target.value)}
                trailing={item?.uom ?? 'kg'} aria-invalid={!!errors.qty || undefined} />
            </Field>
            <Field label="Remark" htmlFor="zt-remark">
              <Textarea id="zt-remark" aria-label="Remark" value={remark} onChange={(e) => setRemark(e.target.value)} placeholder="e.g. Reusable fines back to the line" />
            </Field>
            {submit.error && (
              <div role="alert" className="flex items-start gap-2 rounded-xl border border-bad/20 bg-bad-soft/70 px-3 py-2.5 text-[13px] text-bad">
                {submit.error.code === 'LOT_BLOCKED' && <Lock className="mt-0.5 size-4 shrink-0" />}
                <span>{submit.error.message}</span>
              </div>
            )}
            <Button type="submit" size="lg" loading={submit.pending}><ArrowLeftRight /> Post transfer</Button>
          </form>
        </Card>

        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[16px] font-semibold">Recent transfers</h2>
            <span className="num text-[12.5px] text-muted">{transfers.data?.length ?? 0} documents</span>
          </div>
          <DataTable data={transfers.data ?? []} loading={transfers.loading && !transfers.data} columns={columns} rowKey={(r) => r.id} csvName="zone-transfers"
            emptyIcon={<ArrowLeftRight />} emptyMessage="No transfers yet. Post one from the form."
            rowClassName={(r) => cn(r.id === highlightId && 'bg-brand-soft/70 ring-1 ring-inset ring-brand/30')} />
        </div>
      </div>
    </div>
  );
}

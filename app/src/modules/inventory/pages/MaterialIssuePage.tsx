import { useMemo, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { Cog, PackageMinus, Wrench } from 'lucide-react';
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
import { rolePerson } from '@/app/roles';
import { AvailableMeter } from '../components/AvailableMeter';

type IssueRow = Awaited<ReturnType<typeof api.inventory.issues>>[number];

export function MaterialIssuePage() {
  const { id: highlightId } = useParams<{ id?: string }>();
  const items = useApi(() => api.inventory.issueItems(), []);
  const machines = useApi(() => api.inventory.machines(), []);
  const issues = useApi(() => api.inventory.issues(), []);
  const [itemId, setItemId] = useState('');
  const [qty, setQty] = useState('');
  const [machineId, setMachineId] = useState('');
  const [requestedBy, setRequestedBy] = useState('');
  const [remark, setRemark] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const submit = useAction(api.inventory.issue);

  const item = items.data?.find((i) => i.itemId === itemId);
  const machineGroups = useMemo(() => {
    const m = machines.data ?? [];
    return m.map((x) => ({ value: x.id, label: `${x.name} · ${x.code} (${x.stage})` }));
  }, [machines.data]);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    const q = Number(qty);
    if (!itemId) errs.item = 'Pick an item';
    if (!qty || !(q > 0)) errs.qty = 'Enter a quantity above zero';
    else if (item && q > item.stock) errs.qty = `Only ${formatNumber(item.stock)} ${item.uom} in Stores`;
    if (!machineId) errs.machine = 'Pick the machine the material is issued to';
    if (!requestedBy.trim()) errs.requestedBy = 'Who asked for it?';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const mi = await submit.run({ itemId, qty: q, machineId, requestedBy, remark });
    if (mi) {
      notify.success(`Issue ${mi.miNo} posted`, `${formatNumber(q)} ${item?.uom ?? ''} ${item?.name ?? ''}`);
      setQty('');
      setRemark('');
    }
  };

  const columns = useMemo<Column<IssueRow>[]>(() => [
    { key: 'no', header: 'Issue no.', accessor: (r) => r.miNo, cell: (r) => <span className="num font-medium text-ink">{r.miNo}</span> },
    { key: 'date', header: 'Date', accessor: (r) => r.createdAt, cell: (r) => <span className="num">{formatDate(r.createdAt)} <span className="text-faint">{formatTime(r.createdAt)}</span></span> },
    { key: 'item', header: 'Item', accessor: (r) => r.itemName, cell: (r) => <span className="font-medium text-ink">{r.itemName}</span> },
    { key: 'qty', header: 'Qty', align: 'right', accessor: (r) => r.qty, cell: (r) => <span className="num font-semibold text-ink">{formatNumber(r.qty, Number.isInteger(r.qty) ? 0 : 2)} <span className="text-[11.5px] font-normal text-faint">{r.uom}</span></span> },
    { key: 'machine', header: 'Machine', accessor: (r) => r.machineName, cell: (r) => (
      <span className="inline-flex items-center gap-1.5 text-ink-2"><Cog className="size-3.5 text-faint" />{r.machineName} <span className="num text-[11.5px] text-faint">{r.machineCode}</span></span>
    ) },
    { key: 'by', header: 'Requested by', accessor: (r) => r.requestedBy },
    { key: 'remark', header: 'Remark', accessor: (r) => r.remark ?? '', cell: (r) => <span className="text-muted">{r.remark ?? '—'}</span> },
  ], []);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Inventory" title="Material issue" subtitle="Issue consumables and spares from Stores to a machine, so consumption is tracked against the line"
        breadcrumbs={[{ label: 'Stock by zone', to: '/inventory' }, { label: 'Material issue' }]} />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        <Card className="h-fit">
          <CardHeader title="Issue from Stores" subtitle="Posts an out movement with an MI document" icon={<PackageMinus />} />
          <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4 px-5 pb-5">
            <Field label="Item (consumables & spares)" htmlFor="mi-item" error={errors.item} required>
              <Select id="mi-item" aria-label="Item" value={itemId} onChange={(e) => setItemId(e.target.value)} placeholder="Select item"
                options={(items.data ?? []).map((i) => ({ value: i.itemId, label: `${i.name} · ${formatNumber(i.stock)} ${i.uom} in stock` }))} />
            </Field>
            <AvailableMeter ready={!!item} data={item ? { available: item.stock, onHand: item.stock, held: 0, uom: item.uom } : undefined} requested={Number(qty) || 0} label="In Stores" />
            <Field label="Quantity" htmlFor="mi-qty" error={errors.qty} required>
              <Input id="mi-qty" aria-label="Quantity" type="number" inputMode="decimal" min={0} step="any" value={qty} onChange={(e) => setQty(e.target.value)} trailing={item?.uom ?? 'nos'} aria-invalid={!!errors.qty || undefined} />
            </Field>
            <Field label="Machine" htmlFor="mi-machine" error={errors.machine} required>
              <Select id="mi-machine" aria-label="Machine" value={machineId} onChange={(e) => setMachineId(e.target.value)} placeholder="Select machine" options={machineGroups} />
            </Field>
            <Field label="Requested by" htmlFor="mi-by" error={errors.requestedBy} required>
              <Input id="mi-by" aria-label="Requested by" value={requestedBy} onChange={(e) => setRequestedBy(e.target.value)} placeholder={`e.g. ${rolePerson('SS')}`} aria-invalid={!!errors.requestedBy || undefined} />
            </Field>
            <Field label="Remark" htmlFor="mi-remark">
              <Textarea id="mi-remark" aria-label="Remark" value={remark} onChange={(e) => setRemark(e.target.value)} placeholder="e.g. Blade change after screen choke" />
            </Field>
            {submit.error && <div role="alert" className="rounded-xl border border-bad/20 bg-bad-soft/70 px-3 py-2.5 text-[13px] text-bad">{submit.error.message}</div>}
            <Button type="submit" size="lg" loading={submit.pending}><Wrench /> Issue material</Button>
          </form>
        </Card>
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[16px] font-semibold">Recent issues</h2>
            <span className="num text-[12.5px] text-muted">{issues.data?.length ?? 0} documents</span>
          </div>
          <DataTable data={issues.data ?? []} loading={issues.loading && !issues.data} columns={columns} rowKey={(r) => r.id} csvName="material-issues"
            emptyIcon={<PackageMinus />} emptyMessage="Nothing issued yet."
            rowClassName={(r) => cn(r.id === highlightId && 'bg-brand-soft/70 ring-1 ring-inset ring-brand/30')} />
        </div>
      </div>
    </div>
  );
}

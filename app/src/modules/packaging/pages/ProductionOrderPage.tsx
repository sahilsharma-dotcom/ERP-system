import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, ClipboardList, Factory, ImageIcon, Layers, Palette, PenLine, Ruler, Scale } from 'lucide-react';
import { api, useAction, useApi, useSession } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { StatusChip } from '@/components/StatusChip';
import { ErrorState, EmptyState } from '@/components/EmptyState';
import { Field } from '@/components/FormField';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge, Skeleton } from '@/components/ui/misc';
import { formatDate, formatKg, formatNumber } from '@/lib/format';
import { notify } from '@/lib/notify';
import { shiftFor } from '@/lib/time';
import type { ShiftCode } from '@/types';
import { PRO_STAGE_FOR } from '../logic';
import type { ProView } from '../pro.service';
import { Stat, StageProgress } from '../components/bits';

/** S-63 AC2–6: one production order — bag spec, material check, stage progress, logged shifts. */
export function ProductionOrderPage() {
  const { id = '' } = useParams();
  const s = useSession();
  const { data, error } = useApi(() => api.packaging.productionOrder(id), [id]);
  const [logOpen, setLogOpen] = useState(false);
  if (error) return <ErrorState message={error.message} />;
  if (!data) return <div className="space-y-6"><Skeleton className="h-24 rounded-2xl" /><Skeleton className="h-64 rounded-2xl" /></div>;
  const { pro } = data;
  const rest = data;
  const spec = pro.bagSpec;
  const canLog = s?.role === 'SS' || s?.role === 'PH';

  return (
    <div data-testid="page-production-order" className="space-y-6">
      <PageHeader breadcrumbs={[{ label: 'Production orders', to: '/packaging/orders' }, { label: pro.proNo }]}
        eyebrow={<span className="flex items-center gap-2">Made to order · {pro.soNo}</span>}
        title={<span className="flex flex-wrap items-center gap-3"><span className="num">{pro.proNo}</span><StatusChip status={pro.status} /></span>}
        subtitle={<>{pro.itemName} for <b className="text-ink-2">{pro.customerName}</b>{pro.dueDate ? <> · due {formatDate(pro.dueDate)}</> : null}</>}
        actions={canLog && pro.status !== 'COMPLETED' ? <Button onClick={() => setLogOpen(true)}><PenLine /> Log stage output</Button> : undefined} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="animate-enter lg:col-span-2">
          <CardHeader icon={<Ruler />} title="Bag specification" subtitle="From the sales order line" />
          <CardBody>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-[180px_1fr]">
              <div data-testid="artwork" className="grid aspect-[4/5] place-items-center rounded-2xl border border-dashed border-brand-line bg-gradient-to-br from-brand-soft to-surface text-center">
                <div>
                  <ImageIcon className="mx-auto size-8 text-brand/70" />
                  <div className="mt-2 text-[12px] font-semibold text-ink-2">Artwork</div>
                  <div className="num text-[12px] text-muted">{spec.artworkRef}</div>
                </div>
              </div>
              <div className="grid grid-cols-1 content-start gap-3 sm:grid-cols-2 xl:grid-cols-3" data-testid="bag-spec">
                <Stat label="Size" value={`${spec.widthMm}×${spec.lengthMm} mm`} />
                <Stat label="Fabric" value={`${spec.gsm} GSM`} />
                <Stat label="Colour" value={<span className="flex items-center gap-1.5"><Palette className="size-4 text-brand" />{spec.colour}</span>} />
                <Stat label="Laminated" value={spec.laminated ? 'Yes' : 'No'} />
                <Stat label="Print colours" value={`${spec.printColours} colour${spec.printColours === 1 ? '' : 's'}`} />
                <Stat label="Artwork ref" value={spec.artworkRef} />
                <Stat className="sm:col-span-2 xl:col-span-3 brand-gradient !border-transparent [&_*]:!text-white" label="Order quantity"
                  value={<span data-testid="pro-qty">{formatNumber(pro.qtyBags)} bags = {rest.bales.bales} bales{rest.bales.loose ? ` + ${formatNumber(rest.bales.loose)} loose` : ''}</span>}
                  hint={`${rest.perBale} bags per bale · ${formatNumber(rest.fabricPerBagKg, 4)} kg fabric per bag`} />
              </div>
            </div>
          </CardBody>
        </Card>
        <MaterialCheckCard v={data} />
      </div>

      <Card className="animate-enter">
        <CardHeader icon={<Layers />} title="Stage progress" subtitle={`Fabric → ${spec.laminated ? 'Lamination → ' : ''}Printing → Stitching → Baled`}
          actions={rest.reservedFg > 0 ? <Badge tone="violet">{formatNumber(rest.reservedFg)} bags reserved in FG</Badge> : undefined} />
        <CardBody><StageProgress stages={rest.stages} /></CardBody>
      </Card>

      <Card className="animate-enter">
        <CardHeader icon={<ClipboardList />} title="Shifts logged against this order" subtitle="Each shift log advances the progress bar" />
        <CardBody>
          {rest.logs.length === 0 ? <EmptyState icon={<Factory />} title="Nothing logged yet" message="Log Printing, Stitching or Baling shifts against this order." /> : (
            <div className="divide-y divide-line rounded-xl border border-line">
              {rest.logs.map((l) => (
                <Link key={l.id} to={`/production/shift-logs/${l.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px] hover:bg-canvas">
                  <span className="flex items-center gap-3"><Badge tone="brand">{l.stageLabel}</Badge><span className="font-medium text-ink">{l.machineName}</span><span className="text-muted">{formatDate(l.date)} · shift {l.shift} · {l.supervisor}</span></span>
                  <span className="num font-semibold text-ink">{l.stage === 'FABRIC' ? formatKg(l.outputKg) : `${formatNumber(l.bags)} bags`}</span>
                </Link>
              ))}
            </div>
          )}
        </CardBody>
      </Card>
      <LogDialog open={logOpen} onOpenChange={setLogOpen} v={data} />
    </div>
  );
}

function MaterialCheckCard({ v }: { v: ProView }) {
  const m = v.material;
  return (
    <Card data-testid="material-check" data-state={m.ok ? 'ok' : 'short'} className={`animate-enter ring-1 ${m.ok ? 'ring-ok/20' : 'ring-bad/25'}`}>
      <CardHeader icon={<Scale />} title="Material check" subtitle="Fabric required vs plain fabric in WIP" />
      <CardBody className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Stat label="Required" value={formatKg(m.required, 1)} />
          <Stat label="In stock" value={formatKg(m.available, 1)} />
        </div>
        {m.ok ? (
          <div className="flex items-center gap-3 rounded-xl bg-ok-soft px-4 py-3 text-ok">
            <CheckCircle2 className="size-5" /><div><div className="font-semibold">OK — enough fabric</div><div className="num text-[12.5px] opacity-80">{formatKg(m.available - m.required, 1)} to spare</div></div>
          </div>
        ) : (
          <div data-testid="shortfall" className="flex items-center gap-3 rounded-xl bg-bad-soft px-4 py-3 text-bad">
            <AlertTriangle className="size-5" /><div><div className="num font-semibold">Shortfall {formatKg(m.shortfall, 1)}</div><div className="text-[12.5px]">Plan on looms</div></div>
          </div>
        )}
      </CardBody>
    </Card>
  );
}

const num = (x: string) => Number(String(x).replace(/,/g, '')) || 0;

function LogDialog({ open, onOpenChange, v }: { open: boolean; onOpenChange: (b: boolean) => void; v: ProView }) {
  const machines = useApi(() => api.machines.list(), []);
  const now = shiftFor(new Date());
  const [machineId, setMachineId] = useState('');
  const [date, setDate] = useState(now.shiftDate);
  const [shift, setShift] = useState<ShiftCode>(now.shift);
  const [inKey, setInKey] = useState('');
  const [outKey, setOutKey] = useState('');
  const [inKg, setInKg] = useState('');
  const [outKg, setOutKg] = useState('');
  const [bags, setBags] = useState('');
  const opts = useApi(() => (machineId ? api.production.formOptions(machineId) : Promise.resolve(null)), [machineId]);
  const act = useAction(api.production.submit);
  const o = opts.data && opts.data.machine.id === machineId ? opts.data : null;
  const eligible = useMemo(() => (machines.data ?? []).filter((m) => {
    const st = PRO_STAGE_FOR[m.stage];
    return st && v.stages.some((x) => x.stage === st);
  }), [machines.data, v.stages]);
  useEffect(() => {
    if (!o) return;
    const outs = o.outputs.filter((x) => o.stage.id !== 'BALING' || x.itemId === v.pro.itemId);
    setInKey(o.inputs.find((x) => (x.available ?? 0) > 0)?.key ?? o.inputs[0]?.key ?? '');
    setOutKey(outs[0]?.key ?? '');
  }, [o, v.pro.itemId]);
  const split = (k: string) => { const [itemId, gradeId] = k.split('|'); return { itemId, gradeId: gradeId || undefined }; };
  const inOpt = o?.inputs.find((x) => x.key === inKey);
  const isFabric = o ? PRO_STAGE_FOR[o.stage.id] === 'FABRIC' : false;
  const submit = async () => {
    if (!o) return;
    const diff = Math.round((num(inKg) - num(outKg)) * 1000) / 1000;
    const sell = o.waste.sellable[0]?.id;
    const log = await act.run({
      date, shift, machineId, input: { ...split(inKey), kg: num(inKg) }, output: { ...split(outKey), kg: num(outKg), ...(num(bags) > 0 && { pieces: num(bags) }) },
      waste: diff > 0 ? [sell ? { type: 'SELLABLE' as const, itemId: sell, kg: diff } : { type: 'DISPOSAL' as const, kg: diff }] : [], downtime: [],
      productionOrderId: v.pro.id,
    });
    if (log) {
      notify.success('Shift logged against the order', `${o.machine.name} · shift ${shift}`);
      setInKg(''); setOutKg(''); setBags('');
      onOpenChange(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg" title={`Log output · ${v.pro.proNo}`} description="A shift log (S-21) against this production order — stock posts as usual"
        footer={<><Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button><Button onClick={submit} loading={act.pending} disabled={!o || !num(inKg) || !num(outKg)}>Submit shift log</Button></>}>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label="Machine" htmlFor="pl-machine" className="md:col-span-2">
            <Select id="pl-machine" value={machineId} onChange={(e) => setMachineId(e.target.value)} placeholder="Pick a machine…" options={eligible.map((m) => ({ value: m.id, label: `${m.name} · ${m.stageName}` }))} />
          </Field>
          <Field label="Date" htmlFor="pl-date"><Input id="pl-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Shift" htmlFor="pl-shift"><Select id="pl-shift" value={shift} onChange={(e) => setShift(e.target.value as ShiftCode)} options={['A', 'B', 'C'].map((x) => ({ value: x, label: `Shift ${x}` }))} /></Field>
          {o && <>
            <Field label="Input material" htmlFor="pl-in" hint={inOpt ? `${formatKg(inOpt.available ?? 0)} available in ${inOpt.zoneName}` : undefined}>
              <Select id="pl-in" value={inKey} onChange={(e) => setInKey(e.target.value)} options={o.inputs.map((x) => ({ value: x.key, label: x.label }))} />
            </Field>
            <Field label="Output material" htmlFor="pl-out">
              <Select id="pl-out" value={outKey} onChange={(e) => setOutKey(e.target.value)} options={o.outputs.filter((x) => o.stage.id !== 'BALING' || x.itemId === v.pro.itemId).map((x) => ({ value: x.key, label: x.label }))} />
            </Field>
            <Field label="Input kg" htmlFor="pl-inkg"><Input id="pl-inkg" inputMode="decimal" className="num" value={inKg} onChange={(e) => setInKg(e.target.value.replace(/[^\d.]/g, ''))} trailing="kg" /></Field>
            <Field label="Output kg" htmlFor="pl-outkg" hint="The difference is booked as sellable cutting waste"><Input id="pl-outkg" inputMode="decimal" className="num" value={outKg} onChange={(e) => setOutKg(e.target.value.replace(/[^\d.]/g, ''))} trailing="kg" /></Field>
            {!isFabric && <Field label="Bags" htmlFor="pl-bags" className="md:col-span-2" hint="Counted bags; blank = from kg ÷ fabric per bag">
              <Input id="pl-bags" inputMode="numeric" className="num" value={bags} onChange={(e) => setBags(e.target.value.replace(/\D/g, ''))} trailing="bags" />
            </Field>}
          </>}
          {act.error && <p role="alert" className="text-[13px] font-medium text-bad md:col-span-2">{act.error.message}</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}

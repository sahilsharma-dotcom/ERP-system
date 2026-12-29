// S-01 AC5 / TC-S01-32: /dev/kit renders every kit component. Plant Head only; not in nav.
import { useState } from 'react';
import { Gauge, Package, Plus, Search, Truck } from 'lucide-react';
import { registerRoute } from '@/app/routes.registry';
import { PageHeader } from '@/components/PageHeader';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Label, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Combobox } from '@/components/ui/combobox';
import { Tabs, TabsContent, TabsList, TabsTrigger, Segmented } from '@/components/ui/tabs';
import { Badge, Switch, Skeleton, Spinner, Tooltip } from '@/components/ui/misc';
import { DataTable, type Column } from '@/components/DataTable';
import { EmptyState } from '@/components/EmptyState';
import { StatusChip } from '@/components/StatusChip';
import { KpiTile } from '@/components/KpiTile';
import { Stepper } from '@/components/Stepper';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { MobileActionButton } from '@/components/MobileActionButton';
import { Letterhead } from '@/components/print/Letterhead';
import { formatKg } from '@/lib/format';
import { notify } from '@/lib/notify';
import { api } from '@/api';

interface Row { id: string; grade: string; kg: number; status: string }
const ROWS: Row[] = ['Clear', 'Green', 'Brown', 'Mixed', 'Rejects'].flatMap((g, i) =>
  Array.from({ length: 3 }, (_, j) => ({ id: `${g}-${j}`, grade: g, kg: 1200 * (i + 1) + j * 310, status: ['PASSED', 'ON_HOLD', 'PENDING'][j] })));
const COLS: Column<Row>[] = [
  { key: 'grade', header: 'Grade', accessor: (r) => r.grade, sortable: true },
  { key: 'kg', header: 'Weight', accessor: (r) => r.kg, cell: (r) => formatKg(r.kg), align: 'right', sortable: true },
  { key: 'status', header: 'Status', accessor: (r) => r.status, cell: (r) => <StatusChip status={r.status} /> },
];

function DevKitPage() {
  const [seg, setSeg] = useState<'day' | 'week'>('day');
  const [on, setOn] = useState(true);
  const [combo, setCombo] = useState<string>();
  const [confirm, setConfirm] = useState(false);
  return (
    <div data-testid="page-devkit" className="space-y-6">
      <PageHeader eyebrow="S-01" title="UI kit" subtitle="Every shared component, for visual QA."
        actions={<Button variant="secondary" onClick={() => { void api.automations.run().then((r) => notify.success('Automations ran', `${r.fired} action(s) taken`)); }}>Run automations now</Button>} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiTile label="Overall yield" value={86.4} unit="%" target={85} delta={1.2} deltaUnit=" pts" icon={<Gauge />} />
        <KpiTile label="Wash line 2" value={83.1} unit="%" target={85} delta={-0.8} deltaUnit=" pts" />
        <KpiTile label="Process loss" value={9.8} unit="%" target={8} higherIsBetter={false} />
        <KpiTile label="Trucks inside" value={4} decimals={0} icon={<Truck />} />
      </div>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="DataTable" subtitle="Sort, search, paginate, CSV" icon={<Package />} />
          <CardBody><DataTable data={ROWS} columns={COLS} rowKey={(r) => r.id} pageSize={5} searchable csvName="kit" /></CardBody>
        </Card>
        <Card>
          <CardHeader title="Inputs" />
          <CardBody className="space-y-3">
            <div><Label htmlFor="k-in">Vehicle no.</Label><Input id="k-in" placeholder="UK06AB1234" leading={<Search className="size-4" />} /></div>
            <div><Label htmlFor="k-sel">Grade</Label><Select id="k-sel" placeholder="Choose…" options={[{ value: 'c', label: 'Clear' }, { value: 'g', label: 'Green' }]} /></div>
            <Combobox aria-label="Dealer" value={combo} onChange={setCombo} options={[{ value: 'd1', label: 'Gupta Traders', hint: 'Rudrapur' }, { value: 'd2', label: 'Sharma Plastics', hint: 'Kashipur' }]} />
            <Textarea placeholder="Remarks" rows={2} />
            <Switch checked={on} onCheckedChange={setOn} label="Notify plant head" />
          </CardBody>
        </Card>
      </div>
      <Card>
        <CardHeader title="Buttons, badges, status" />
        <CardBody className="flex flex-wrap items-center gap-2">
          {(['primary', 'secondary', 'soft', 'ghost', 'success', 'warning', 'danger', 'danger-soft', 'link'] as const).map((v) => <Button key={v} variant={v}>{v}</Button>)}
          <Button loading>Saving</Button>
          <Tooltip content="Adds a row"><Button size="icon" aria-label="Add"><Plus /></Button></Tooltip>
          {(['ok', 'warn', 'bad', 'info', 'brand', 'violet', 'neutral'] as const).map((t) => <Badge key={t} tone={t} dot>{t}</Badge>)}
          {['INSIDE', 'RATE_PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'CLOSED'].map((s) => <StatusChip key={s} status={s} />)}
          <Spinner /><Skeleton className="h-6 w-24" />
          <Button variant="secondary" onClick={() => notify.success('Saved')}>Toast</Button>
          <Button variant="danger-soft" onClick={() => setConfirm(true)}>Confirm dialog</Button>
        </CardBody>
      </Card>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Stepper & tabs" />
          <CardBody className="space-y-5">
            <Stepper current={3} steps={[{ label: 'Gate in' }, { label: 'Weighment' }, { label: 'Sorting' }, { label: 'Rates' }, { label: 'GRN' }]} />
            <Segmented value={seg} onChange={setSeg} options={[{ value: 'day', label: 'Today' }, { value: 'week', label: 'This week' }]} />
            <Tabs defaultValue="a">
              <TabsList><TabsTrigger value="a" count={3}>Pending</TabsTrigger><TabsTrigger value="b">Done</TabsTrigger></TabsList>
              <TabsContent value="a" className="pt-3 text-[14px] text-muted">Three pending items.</TabsContent>
              <TabsContent value="b"><EmptyState message="Nothing here yet." /></TabsContent>
            </Tabs>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Mobile action & letterhead" />
          <CardBody className="space-y-4">
            <MobileActionButton label="Mark truck IN" sublabel="Gate 1" icon={<Truck />} />
            <div className="rounded-xl border border-line p-4"><Letterhead plant="PLX" title="Purchase Order" docNo="PLX/PO/26-27/0001" date="2026-12-23" /></div>
          </CardBody>
        </Card>
      </div>
      <ConfirmDialog open={confirm} onOpenChange={setConfirm} title="Discard changes?" confirmLabel="Discard" tone="danger" onConfirm={() => setConfirm(false)} />
    </div>
  );
}

registerRoute({ id: 'devkit', path: '/dev/kit', element: DevKitPage, roles: ['PH'], title: 'UI kit' });

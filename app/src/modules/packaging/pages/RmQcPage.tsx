import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, FlaskConical, ShieldCheck, Truck, XCircle } from 'lucide-react';
import { api, useAction, useApi, useSession } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { EmptyState } from '@/components/EmptyState';
import { StatusChip } from '@/components/StatusChip';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Textarea } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatDate, formatDateTime, formatINR, formatNumber } from '@/lib/format';
import { notify } from '@/lib/notify';
import type { RmQcRow } from '../rmQc.service';

/** S-31: QC queue with a "Raw material" tab — pass / fail purchased granules, filler, masterbatch against their GRN. */
export function RmQcPage() {
  const s = useSession();
  const [tab, setTab] = useState('rm');
  const rm = useApi(() => api.packaging.rmQcQueue(), [s?.plant]);
  const lots = useApi(() => api.quality.queue(), [s?.plant]);
  const recent = useApi(() => api.packaging.rmQcRecent(8), [s?.plant]);
  return (
    <div data-testid="page-rm-qc" className="space-y-6">
      <PageHeader eyebrow="Quality" title="QC queue" subtitle="Production lots and incoming raw material awaiting a decision" />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="lots" count={lots.data?.length}>Lots</TabsTrigger>
          <TabsTrigger value="rm" count={rm.data?.length}>Raw material</TabsTrigger>
        </TabsList>
        <TabsContent value="lots" className="mt-4">
          <Card data-testid="tab-lots"><CardBody className="pt-5">
            <EmptyState icon={<ShieldCheck />} title={`${lots.data?.length ?? 0} production lot${lots.data?.length === 1 ? '' : 's'} pending`}
              message="Production lots are decided on the lot QC queue." action={<Link to="/quality/queue" className="text-[13px] font-semibold text-brand hover:underline">Open the lot queue</Link>} />
          </CardBody></Card>
        </TabsContent>
        <TabsContent value="rm" className="mt-4 space-y-6">
          <div data-testid="tab-rm" className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {(rm.data ?? []).map((g) => <RmCard key={g.id} g={g} />)}
            {rm.data?.length === 0 && <Card className="lg:col-span-2"><EmptyState icon={<FlaskConical />} title="Nothing to check" message="GRNs of purchased raw material appear here with QC pending." /></Card>}
          </div>
          {!!recent.data?.length && (
            <Card>
              <CardHeader icon={<ShieldCheck />} title="Recent decisions" />
              <CardBody className="divide-y divide-line">
                {recent.data.map((g) => (
                  <div key={g.id} className="flex items-center justify-between gap-3 py-2 text-[13px]">
                    <span><b className="num">{g.grnNo}</b> · {g.items.map((i) => i.itemName).join(', ')} · {g.supplierName}</span>
                    <span className="flex items-center gap-2 text-muted">{g.lastDecision && formatDateTime(g.lastDecision.at)}<StatusChip status={g.qcStatus === 'FAILED' ? 'REJECTED_RETURN' : 'PASSED'} /></span>
                  </div>
                ))}
              </CardBody>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function RmCard({ g }: { g: RmQcRow }) {
  const [remarks, setRemarks] = useState('');
  const act = useAction(api.packaging.decideRmQc);
  const decide = async (d: 'PASS' | 'FAIL') => {
    const r = await act.run(g.id, d, remarks);
    if (r) notify.success(d === 'PASS' ? `${g.grnNo} passed — stock released` : `${g.grnNo} rejected — return to supplier`);
  };
  return (
    <Card data-testid="rm-qc-card" className="animate-enter">
      <CardHeader icon={<FlaskConical />} title={<span className="num">{g.grnNo}</span>} subtitle={`${g.supplierName} · PO ${g.poNo} · ${formatDate(g.date)}`} actions={<StatusChip status="PENDING" label="QC pending" />} />
      <CardBody className="space-y-3">
        {g.items.map((i) => (
          <div key={i.itemId} className="flex items-center justify-between rounded-xl border border-line bg-canvas/50 px-3.5 py-2.5">
            <div><div className="font-semibold text-ink">{i.itemName}</div><div className="num text-[12px] text-muted">{i.itemCode}{i.lotNo ? ` · lot ${i.lotNo}` : ''}</div></div>
            <div className="num text-right"><div className="font-display text-[17px] font-bold">{formatNumber(i.qty)} {i.uom}</div><div className="text-[11.5px] text-muted">RM Store · on hold</div></div>
          </div>
        ))}
        <div className="flex items-center gap-3 text-[12.5px] text-muted">{g.vehicleNo && <span className="inline-flex items-center gap-1"><Truck className="size-3.5" />{g.vehicleNo}</span>}<span className="num">Value {formatINR(g.value, 0)}</span></div>
        <Textarea aria-label={`Remarks for ${g.grnNo}`} placeholder="Remarks (required to fail) — MFI, moisture, colour…" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
        {act.error && <p role="alert" className="text-[13px] font-medium text-bad">{act.error.message}</p>}
        <div className="grid grid-cols-2 gap-3">
          <Button variant="danger-soft" size="lg" loading={act.pending} onClick={() => decide('FAIL')}><XCircle /> Fail</Button>
          <Button variant="success" size="lg" loading={act.pending} onClick={() => decide('PASS')}><CheckCircle2 /> Pass</Button>
        </div>
      </CardBody>
    </Card>
  );
}

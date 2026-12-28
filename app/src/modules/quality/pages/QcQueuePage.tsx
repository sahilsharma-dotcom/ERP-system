import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CircleCheck, CircleSlash, Clock, FlaskConical, Hammer, PauseCircle, ShieldCheck, Trash2 } from 'lucide-react';
import { api, useAction, useApi, useSession } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { EmptyState } from '@/components/EmptyState';
import { StatusChip } from '@/components/StatusChip';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Label, Textarea } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/misc';
import { cn } from '@/lib/utils';
import { formatDate, formatDateTime, formatNumber, formatPct } from '@/lib/format';
import { formatDuration, minutesBetween } from '@/lib/time';
import { notify } from '@/lib/notify';
import type { QcDecision } from '@/types';
import type { FailAction, QcLotRow } from '../service';

const VERB: Record<QcDecision, string> = { PASS: 'pass', FAIL: 'fail', HOLD: 'hold' };

function DecisionDialog({ lot, decision, onClose }: { lot: QcLotRow; decision: Exclude<QcDecision, 'PASS'>; onClose: () => void }) {
  const [remarks, setRemarks] = useState('');
  const [action, setAction] = useState<FailAction>('REWORK');
  const decide = useAction(api.quality.decide);
  const confirm = async () => {
    const r = await decide.run(lot.id, decision, remarks, decision === 'FAIL' ? action : undefined);
    if (r) {
      notify.success(`Lot ${decision === 'FAIL' ? 'failed' : 'on hold'}`, `${lot.lotNo}${decision === 'FAIL' ? ` · ${action === 'REWORK' ? 'back to WIP for rework' : 'moved to Scrap Yard'}` : ' · blocked from issue and dispatch'}`);
      onClose();
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={`${decision === 'FAIL' ? 'Fail' : 'Hold'} ${lot.lotNo}`} description={`${lot.itemName}${lot.gradeName ? ` — ${lot.gradeName}` : ''} · ${formatNumber(lot.qty)} ${lot.uom}`}
        footer={<>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant={decision === 'FAIL' ? 'danger' : 'warning'} disabled={!remarks.trim()} loading={decide.pending} onClick={confirm}>Confirm {VERB[decision]}</Button>
        </>}>
        <div className="grid gap-4">
          {decision === 'FAIL' && (
            <div className="grid gap-2">
              <span className="text-[13px] font-medium text-ink-2">What happens to the material?</span>
              <div role="radiogroup" className="grid grid-cols-2 gap-3">
                {([['REWORK', 'Rework', 'Stays in WIP, flagged for rework', Hammer], ['SCRAP', 'Scrap', 'Moves to the Scrap Yard', Trash2]] as const).map(([v, l, d, Icon]) => (
                  <button key={v} type="button" role="radio" aria-checked={action === v} onClick={() => setAction(v)}
                    className={cn('flex min-h-20 flex-col items-start gap-1 rounded-2xl border p-3 text-left transition-all', action === v ? 'border-bad bg-bad-soft/60 ring-2 ring-bad/15' : 'border-line-strong hover:bg-canvas')}>
                    <span className="inline-flex items-center gap-2 font-semibold text-ink"><Icon className="size-4" />{l}</span>
                    <span className="text-[12px] text-muted">{d}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="grid gap-1.5">
            <Label htmlFor="qc-remarks">Remarks <span className="text-bad">*</span></Label>
            <Textarea id="qc-remarks" value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder={decision === 'HOLD' ? 'e.g. Moisture above spec — re-test after 12 h' : 'e.g. Black specks above limit'} className="min-h-24 text-[15px]" />
          </div>
          {decide.error && <p role="alert" className="text-[13px] font-medium text-bad">{decide.error.message}</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function LotCard({ lot, onDecide, onPass, busy }: { lot: QcLotRow; onDecide: (d: 'FAIL' | 'HOLD') => void; onPass: () => void; busy: boolean }) {
  const age = minutesBetween(lot.producedAt);
  const isFg = lot.category === 'FG';
  const yBand = lot.yieldPct !== undefined && lot.targetYield !== undefined ? (lot.yieldPct >= lot.targetYield ? 'text-ok' : lot.targetYield - lot.yieldPct <= 3 ? 'text-warn' : 'text-bad') : 'text-muted';
  return (
    <article data-testid="qc-lot" className="card animate-enter flex flex-col p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link to={`/production/lots/${lot.id}`} data-testid="lot-no" className="font-mono text-[14px] font-semibold text-ink hover:text-brand">{lot.lotNo}</Link>
          <div className="mt-0.5 truncate text-[14px] font-medium text-ink-2">{lot.itemName}{lot.gradeName && <span className="text-muted"> — {lot.gradeName}</span>}</div>
        </div>
        <StatusChip status={lot.qcStatus} />
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-3 text-[12.5px]">
        <div><dt className="eyebrow">Qty</dt><dd className="num mt-0.5 font-display text-[18px] font-bold text-ink">{formatNumber(lot.qty)}<span className="ml-0.5 text-[12px] font-medium text-muted">{lot.uom}</span></dd></div>
        <div><dt className="eyebrow">Yield</dt><dd className={cn('num mt-0.5 font-display text-[18px] font-bold', yBand)}>{lot.yieldPct !== undefined ? formatPct(lot.yieldPct) : '—'}</dd></div>
        <div><dt className="eyebrow">Waiting</dt><dd className={cn('num mt-0.5 font-display text-[18px] font-bold', age > 8 * 60 ? 'text-warn' : 'text-ink')}>{formatDuration(age)}</dd></div>
      </dl>
      <p className="mt-3 text-[12.5px] text-muted">{lot.machineName} · {lot.shiftDate ? formatDate(lot.shiftDate) : ''} {lot.shift && `· Shift ${lot.shift}`} · {lot.zoneName}{isFg && <span className="ml-1.5 rounded bg-info-soft px-1.5 py-px text-[11px] font-semibold text-info">FG → FG Godown on pass</span>}</p>
      {lot.qcStatus === 'HOLD' && lot.qcHistory.length > 0 && (
        <p className="mt-2 rounded-lg bg-warn-soft px-3 py-2 text-[12.5px] text-warn">On hold: {lot.qcHistory[lot.qcHistory.length - 1].remarks}</p>
      )}
      <div className="mt-4 grid grid-cols-3 gap-2 pt-1">
        <Button variant="success" size="xl" className="px-2" onClick={onPass} disabled={busy} aria-label={`Pass ${lot.lotNo}`}><CircleCheck />Pass</Button>
        <Button variant="danger-soft" size="xl" className="px-2" onClick={() => onDecide('FAIL')} disabled={busy} aria-label={`Fail ${lot.lotNo}`}><CircleSlash />Fail</Button>
        {lot.qcStatus !== 'HOLD' ? (
          <Button variant="secondary" size="xl" className="px-2 text-warn" onClick={() => onDecide('HOLD')} disabled={busy} aria-label={`Hold ${lot.lotNo}`}><PauseCircle />Hold</Button>
        ) : <span />}
      </div>
    </article>
  );
}

function Queue({ status }: { status: 'PENDING' | 'HOLD' }) {
  const session = useSession();
  const { data, loading } = useApi(() => api.quality.queue([status]), [status, session?.plant]);
  const [dialog, setDialog] = useState<{ lot: QcLotRow; decision: 'FAIL' | 'HOLD' } | null>(null);
  const pass = useAction(api.quality.decide);
  const doPass = async (lot: QcLotRow) => {
    const r = await pass.run(lot.id, 'PASS', '');
    if (r) notify.success('Lot passed', `${lot.lotNo}${lot.category === 'FG' ? ' · moved to FG Godown' : ' · available for the next stage'}`);
  };
  if (loading) return <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-56 rounded-2xl" />)}</div>;
  const rows = data ?? [];
  if (rows.length === 0) {
    return (
      <div className="card">
        <EmptyState icon={status === 'PENDING' ? <ShieldCheck /> : <PauseCircle />} title={status === 'PENDING' ? 'All caught up' : 'Nothing on hold'}
          message={status === 'PENDING' ? 'New lots appear here as soon as a supervisor submits a shift log.' : 'Held lots stay blocked from issue and dispatch until you pass or fail them.'} />
      </div>
    );
  }
  return (
    <>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {rows.map((l) => <LotCard key={l.id} lot={l} busy={pass.pending} onPass={() => doPass(l)} onDecide={(d) => setDialog({ lot: l, decision: d })} />)}
      </div>
      {pass.error && <p role="alert" className="text-[13px] font-medium text-bad">{pass.error.message}</p>}
      {dialog && <DecisionDialog lot={dialog.lot} decision={dialog.decision} onClose={() => setDialog(null)} />}
    </>
  );
}


function Recent() {
  const session = useSession();
  const { data } = useApi(() => api.quality.recent(30), [session?.plant]);
  const rows = data ?? [];
  if (!rows.length) return <div className="card"><EmptyState icon={<FlaskConical />} message="No QC decisions yet" /></div>;
  return (
    <div className="card overflow-hidden">
      <table className="w-full text-[13.5px]">
        <thead><tr className="border-b border-line bg-canvas/60 text-[11.5px] uppercase tracking-[0.06em] text-muted">
          <th className="px-4 py-2.5 text-left font-semibold">Lot</th><th className="px-4 py-2.5 text-left font-semibold">Item</th>
          <th className="px-4 py-2.5 text-left font-semibold">Decision</th><th className="px-4 py-2.5 text-left font-semibold">Remarks</th>
          <th className="px-4 py-2.5 text-left font-semibold">Inspector</th><th className="px-4 py-2.5 text-left font-semibold">When</th>
        </tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b border-line/70 last:border-0">
              <td className="px-4 py-2.5"><Link to={`/production/lots/${r.id}`} className="font-mono text-[12.5px] font-semibold text-ink hover:text-brand">{r.lotNo}</Link></td>
              <td className="px-4 py-2.5 text-ink-2">{r.itemName}{r.gradeName && <span className="text-muted"> — {r.gradeName}</span>}</td>
              <td className="px-4 py-2.5"><StatusChip status={r.qcStatus} />{r.last.failAction && <span className="ml-1.5 text-[12px] text-muted">{r.last.failAction === 'REWORK' ? 'Rework' : 'Scrap'}</span>}</td>
              <td className="max-w-64 truncate px-4 py-2.5 text-ink-2">{r.last.remarks || <span className="text-faint">—</span>}</td>
              <td className="px-4 py-2.5 text-ink-2">{r.last.inspector}</td>
              <td className="num whitespace-nowrap px-4 py-2.5 text-muted">{formatDateTime(r.last.at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** S-30: QC Pending queue (oldest first) with Pass / Fail / Hold. Tablet-friendly. */
export function QcQueuePage() {
  const session = useSession();
  const { data: pending } = useApi(() => api.quality.queue(['PENDING']), [session?.plant]);
  const { data: held } = useApi(() => api.quality.queue(['HOLD']), [session?.plant]);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Quality" title="QC queue" subtitle="Pass, fail or hold new production lots. Only passed lots move forward or reach customers."
        actions={<span className="inline-flex items-center gap-1.5 rounded-full bg-warn-soft px-3 py-1 text-[12.5px] font-semibold text-warn"><Clock className="size-3.5" />{pending?.length ?? 0} waiting</span>} />
      <Tabs defaultValue="pending" className="space-y-5">
        <TabsList>
          <TabsTrigger value="pending" count={pending?.length}>QC pending</TabsTrigger>
          <TabsTrigger value="hold" count={held?.length}>On hold</TabsTrigger>
          <TabsTrigger value="recent">Recent decisions</TabsTrigger>
        </TabsList>
        <TabsContent value="pending"><Queue status="PENDING" /></TabsContent>
        <TabsContent value="hold"><Queue status="HOLD" /></TabsContent>
        <TabsContent value="recent"><Recent /></TabsContent>
      </Tabs>
    </div>
  );
}

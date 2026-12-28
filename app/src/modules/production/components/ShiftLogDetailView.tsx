import { Link } from 'react-router-dom';
import { ArrowRight, Boxes, Clock3, Lock, Pencil, User } from 'lucide-react';
import { api, useApi, useSession } from '@/api';
import { StatusChip } from '@/components/StatusChip';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/misc';
import { ErrorState } from '@/components/EmptyState';
import { cn } from '@/lib/utils';
import { formatDate, formatDateTime, formatKg, formatNumber } from '@/lib/format';
import { BAND_LABEL, BAND_TEXT, YieldGauge } from './yield';

const WASTE_LABEL = { SELLABLE: 'Sellable scrap', REUSABLE: 'Reusable', DISPOSAL: 'Disposal' } as const;

/** Read-only shift log with linked stock movements and lot (S-23 AC3). */
export function ShiftLogDetailView({ id, compact }: { id: string; compact?: boolean }) {
  const session = useSession();
  const { data, error, loading } = useApi(() => api.production.detail(id), [id]);
  if (error) return <ErrorState message={error.message} />;
  if (loading || !data) return <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16" />)}</div>;
  const { log, movements, lot } = data;
  const canEdit = data.editable && (session?.role === 'SS' || session?.role === 'PH');

  return (
    <div data-testid="shift-log-detail" data-log={log.id} className="space-y-5">
      <div className={cn('grid gap-5', compact ? '' : 'md:grid-cols-[260px_minmax(0,1fr)]')}>
        <div className="card flex flex-col items-center p-4">
          <YieldGauge value={log.yieldPct} target={log.targetYield} band={log.band} size={200} />
          <span className={cn('mt-2 text-[12.5px] font-semibold', BAND_TEXT[log.band])}>{BAND_LABEL[log.band]}</span>
        </div>
        <div className="card p-4">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-[13.5px]">
            <Info label="Machine" value={`${log.machineName} (${log.machineCode})`} />
            <Info label="Stage" value={log.stageName} />
            <Info label="Date · shift" value={`${formatDate(log.date)} · Shift ${log.shift}`} />
            <Info label="Supervisor" value={<span className="inline-flex items-center gap-1.5"><User className="size-3.5 text-faint" />{log.supervisor}</span>} />
            <Info label="Input" value={<><span className="num font-semibold">{formatKg(log.input.kg)}</span><span className="block text-[12px] text-muted">{data.inputLabel}</span></>} />
            <Info label="Output" value={<><span className="num font-semibold">{formatKg(log.output.kg)}</span>{log.output.pieces ? <span className="num text-muted"> · {formatNumber(log.output.pieces)} nos</span> : null}<span className="block text-[12px] text-muted">{data.outputLabel}</span></>} />
            <Info label="Waste" value={<span className="num">{formatKg(log.wasteKg)}</span>} />
            <Info label="Unaccounted" value={<span className="num">{formatKg(log.unaccountedKg)}</span>} />
          </dl>
          {log.remark && <p className="mt-3 rounded-xl bg-canvas px-3 py-2 text-[13px] text-ink-2">“{log.remark}”</p>}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div className="card p-4">
          <h3 className="mb-2 text-[14px] font-semibold">Waste lines</h3>
          {log.waste.length === 0 ? <p className="text-[13px] text-muted">None</p> : (
            <ul className="divide-y divide-line text-[13px]">
              {log.waste.map((w, i) => (
                <li key={i} className="flex items-center justify-between py-1.5">
                  <span><span className="font-medium text-ink">{WASTE_LABEL[w.type]}</span> <span className="text-muted">· {data.wasteLabels[i]}</span></span>
                  <span className="num font-semibold">{formatKg(w.kg)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="card p-4">
          <h3 className="mb-2 flex items-center gap-1.5 text-[14px] font-semibold"><Clock3 className="size-4 text-muted" />Downtime <span className="num ml-auto text-[13px] font-semibold">{log.downtimeMin} min</span></h3>
          {log.downtime.length === 0 ? <p className="text-[13px] text-muted">No stops logged</p> : (
            <ul className="divide-y divide-line text-[13px]">
              {log.downtime.map((d, i) => (
                <li key={i} className="flex items-center justify-between py-1.5">
                  <span><span className="font-medium text-ink">{d.reason}</span>{d.remark && <span className="text-muted"> · {d.remark}</span>}</span>
                  <span className="num font-semibold">{d.minutes} min</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="card p-4">
        <div className="mb-2 flex items-center justify-between gap-3">
          <h3 className="flex items-center gap-1.5 text-[14px] font-semibold"><Boxes className="size-4 text-muted" />Lot</h3>
          {lot && <StatusChip status={lot.qcStatus} />}
        </div>
        {lot ? (
          <Link to={`/production/lots/${lot.id}`} className="group flex items-center justify-between rounded-xl border border-line px-3 py-2.5 hover:border-brand-line hover:bg-brand-soft/50">
            <span className="font-mono text-[13.5px] font-semibold text-ink">{lot.lotNo}</span>
            <ArrowRight className="size-4 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-brand" />
          </Link>
        ) : <p className="text-[13px] text-muted">No lot (historical log)</p>}
      </div>

      <div className="card overflow-hidden">
        <h3 className="border-b border-line px-4 py-3 text-[14px] font-semibold">Stock movements</h3>
        {movements.length === 0 ? (
          <p className="px-4 py-5 text-[13px] text-muted">{log.seeded ? 'Historical log — imported without stock postings.' : 'No movements.'}</p>
        ) : (
          <table className="w-full text-[13px]">
            <thead><tr className="bg-canvas/60 text-[11px] uppercase tracking-[0.06em] text-muted">
              <th className="px-4 py-2 text-left font-semibold">Item</th><th className="px-4 py-2 text-left font-semibold">Zone</th>
              <th className="px-4 py-2 text-left font-semibold">Lot</th><th className="px-4 py-2 text-right font-semibold">Qty</th>
            </tr></thead>
            <tbody>
              {movements.map((m) => (
                <tr key={m.id} className="border-t border-line/70">
                  <td className="px-4 py-2 text-ink-2">{m.itemName}{m.gradeName && <span className="text-muted"> — {m.gradeName}</span>}</td>
                  <td className="px-4 py-2 text-ink-2">{m.zoneName}</td>
                  <td className="px-4 py-2 font-mono text-[12px] text-muted">{m.lotNo ?? '—'}</td>
                  <td className={cn('num px-4 py-2 text-right font-semibold', m.qty < 0 ? 'text-bad' : 'text-ok')}>{m.qty > 0 ? '+' : '−'}{formatNumber(Math.abs(m.qty))} {m.uom}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 text-[12.5px] text-muted">
        <span>Logged {formatDateTime(log.createdAt)}</span>
        {canEdit ? (
          <Button variant="secondary" asChild><Link to={`/production/shift-logs/${log.id}/edit`}><Pencil />Edit log</Link></Button>
        ) : lot && lot.qcStatus !== 'PENDING' ? <span className="inline-flex items-center gap-1"><Lock className="size-3.5" />Locked — QC has acted on the lot</span> : null}
      </div>
    </div>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="eyebrow mb-0.5">{label}</dt>
      <dd className="text-ink">{value}</dd>
    </div>
  );
}

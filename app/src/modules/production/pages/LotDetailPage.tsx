import { Link, useParams } from 'react-router-dom';
import { ArrowRight, Boxes, CircleCheck, CircleSlash, History, Lock, PauseCircle } from 'lucide-react';
import { api, useApi } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { StatusChip } from '@/components/StatusChip';
import { KpiTile } from '@/components/KpiTile';
import { EmptyState, ErrorState } from '@/components/EmptyState';
import { Skeleton } from '@/components/ui/misc';
import { cn } from '@/lib/utils';
import { formatDate, formatDateTime, formatNumber, formatPct } from '@/lib/format';
import type { QcDecision } from '@/types';
import { YieldPill } from '../components/yield';

const DECISION: Record<QcDecision, { label: string; icon: typeof CircleCheck; cls: string }> = {
  PASS: { label: 'Pass', icon: CircleCheck, cls: 'bg-ok-soft text-ok' },
  FAIL: { label: 'Fail', icon: CircleSlash, cls: 'bg-bad-soft text-bad' },
  HOLD: { label: 'Hold', icon: PauseCircle, cls: 'bg-warn-soft text-warn' },
};

const REF_LABEL: Record<string, string> = { SHIFT_LOG: 'Shift log', QC: 'QC', DISPATCH: 'Dispatch', ZT: 'Zone transfer', MI: 'Material issue', ADJUSTMENT: 'Adjustment', OPENING: 'Opening' };

/** S-24 AC2: lot origin, QC history (newest first) and movements. */
export function LotDetailPage() {
  const { id = '' } = useParams();
  const { data, error, loading } = useApi(() => api.production.lotDetail(id), [id]);
  if (error) return <ErrorState message={error.message} />;
  if (loading || !data) return <div className="space-y-4"><Skeleton className="h-12 w-72" /><Skeleton className="h-40" /></div>;
  const { lot, log, movements, history } = data;
  const unit = lot.uom === 'kg' ? 'kg' : lot.uom;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader eyebrow="Production · Lot" title={<span className="font-mono">{lot.lotNo}</span>}
        subtitle={`${lot.itemName}${lot.gradeName ? ` — ${lot.gradeName}` : ''}`}
        breadcrumbs={[{ label: 'Lots', to: '/production/lots' }, { label: lot.lotNo }]}
        actions={<div className="flex items-center gap-2">{lot.blocked && <span className="inline-flex items-center gap-1 text-[13px] font-medium text-warn"><Lock className="size-4" />Blocked</span>}{lot.rework && <span className="rounded-full bg-violet-soft px-2.5 py-0.5 text-[12px] font-semibold text-violet">Rework</span>}<StatusChip status={lot.qcStatus} /></div>} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiTile label="Produced" value={lot.qty} unit={unit} decimals={0} icon={<Boxes />} />
        <KpiTile label="Remaining" value={lot.remaining} unit={unit} decimals={0} icon={<Boxes />} hint={<span className="text-muted">{lot.qty ? formatPct((lot.remaining / lot.qty) * 100, 0) : '—'} of produced</span>} />
        <div className="card p-4">
          <p className="text-[12.5px] font-medium text-muted">Current zone</p>
          <p className="mt-2 font-display text-[24px] font-bold leading-none text-ink">{lot.zoneName}</p>
          <p className="mt-2.5 text-[12px] text-muted">{lot.blocked ? 'Blocked from issue and dispatch' : lot.qcStatus === 'PASSED' ? 'Available' : 'Awaiting QC release'}</p>
        </div>
        <KpiTile label="Origin yield" value={log?.yieldPct ?? null} unit="%" target={log?.targetYield ?? null} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <section className="card p-5">
            <h2 className="mb-3 font-display text-[16px] font-semibold">Origin</h2>
            {log ? (
              <Link to={`/production/shift-logs/${log.id}`} className="group flex flex-wrap items-center gap-4 rounded-2xl border border-line p-4 hover:border-brand-line hover:bg-brand-soft/40">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-ink">{log.machineName}</div>
                  <div className="text-[13px] text-muted">{formatDate(log.date)} · Shift {log.shift} · {log.supervisor}</div>
                </div>
                <YieldPill value={log.yieldPct} band={log.band} />
                <ArrowRight className="size-4 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-brand" />
              </Link>
            ) : <p className="text-[13px] text-muted">{lot.source === 'GRN' ? 'Received on a GRN' : 'Unknown origin'}</p>}
          </section>

          <section className="card overflow-hidden">
            <h2 className="border-b border-line px-5 py-3.5 font-display text-[16px] font-semibold">Movements</h2>
            {movements.length === 0 ? <EmptyState message="No stock movements on this lot" /> : (
              <div className="scrollbar-thin overflow-x-auto">
                <table data-testid="lot-movements" className="w-full text-[13px]">
                  <thead><tr className="bg-canvas/60 text-[11px] uppercase tracking-[0.06em] text-muted">
                    <th className="px-5 py-2 text-left font-semibold">When</th><th className="px-4 py-2 text-left font-semibold">Document</th>
                    <th className="px-4 py-2 text-left font-semibold">Zone</th><th className="px-4 py-2 text-right font-semibold">Qty</th>
                  </tr></thead>
                  <tbody>
                    {movements.map((m) => (
                      <tr key={m.id} className="border-t border-line/70">
                        <td className="num whitespace-nowrap px-5 py-2 text-ink-2">{formatDateTime(m.at)}</td>
                        <td className="px-4 py-2 text-ink-2">{REF_LABEL[m.refType] ?? m.refType}{m.refNo && <span className="text-muted"> · {m.refNo}</span>}</td>
                        <td className="px-4 py-2 text-ink-2">{m.zoneName}</td>
                        <td className={cn('num px-4 py-2 text-right font-semibold', m.qty < 0 ? 'text-bad' : 'text-ok')}>{m.qty > 0 ? '+' : '−'}{formatNumber(Math.abs(m.qty))} {m.uom}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        <section className="card h-fit p-5">
          <h2 className="mb-4 flex items-center gap-2 font-display text-[16px] font-semibold"><History className="size-4 text-muted" />QC history</h2>
          {history.length === 0 ? <p className="text-[13px] text-muted">Awaiting QC — no decisions yet.</p> : (
            <ol data-testid="qc-history" className="relative space-y-4 before:absolute before:bottom-2 before:left-[15px] before:top-2 before:w-px before:bg-line">
              {history.map((h, i) => {
                const d = DECISION[h.decision];
                return (
                  <li key={i} className="relative flex gap-3">
                    <span className={cn('relative z-10 grid size-8 shrink-0 place-items-center rounded-full ring-4 ring-surface', d.cls)}><d.icon className="size-4" /></span>
                    <div className="min-w-0 pt-0.5">
                      <div className="text-[13.5px] font-semibold text-ink">{d.label}{h.failAction && <span className="font-normal text-muted"> · {h.failAction === 'REWORK' ? 'Rework' : 'Scrap'}</span>}</div>
                      <div className="text-[12px] text-muted">{h.inspector} · {formatDateTime(h.at)}</div>
                      {h.remarks && <p className="mt-1 rounded-lg bg-canvas px-2.5 py-1.5 text-[12.5px] text-ink-2">{h.remarks}</p>}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}

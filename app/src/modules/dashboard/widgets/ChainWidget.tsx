import { useNavigate } from 'react-router-dom';
import { ArrowRight, Workflow, TriangleAlert } from 'lucide-react';
import { api, useApi, useSession } from '@/api';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Badge, Skeleton } from '@/components/ui/misc';
import { EmptyState } from '@/components/EmptyState';
import { formatDeltaPts, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { Period } from '../logic';
import type { ChainNodeView } from '../service';
import { periodText, PeriodToggle } from './KpiWidget';
import { usePeriodChoice } from './period';

/** `/production/shift-logs?stage=…` with the dashboard period applied (TC-S51-05). */
export function shiftLogsHref(stage: string, p: Period): string {
  const q = new URLSearchParams({ stage, from: p.from, to: p.to });
  if (p.kind === 'SHIFT' && p.shift) q.set('shift', p.shift);
  return `/production/shift-logs?${q.toString()}`;
}

function gapTone(gap: number | null): 'ok' | 'warn' | 'bad' | 'neutral' {
  if (gap === null) return 'neutral';
  if (gap >= 0) return 'ok';
  return gap >= -3 ? 'warn' : 'bad';
}

/** S-51: material flowing stage by stage with the loss at each step. */
export function ChainWidget() {
  const s = useSession();
  const nav = useNavigate();
  const [choice] = usePeriodChoice();
  const { data } = useApi(() => api.dashboard.chain(choice), [choice, s?.plant]);
  const max = Math.max(1, ...(data?.nodes ?? []).map((n) => (n.outputMt ?? 0) + Math.max(0, n.lossMt ?? 0)));
  const anyData = data?.nodes.some((n) => n.hasData);

  return (
    <Card data-testid="widget-chain" className="animate-enter overflow-hidden">
      <CardHeader icon={<Workflow />} title="Where material is lost"
        subtitle={data ? `Stage output, yield and loss · ${periodText(data.period)}` : 'Stage output, yield and loss'}
        actions={<PeriodToggle resolved={data?.period.kind} />} />
      <CardBody>
        {!data ? (
          <div className="space-y-3">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-9" />)}</div>
        ) : !anyData ? (
          <EmptyState icon={<Workflow />} title="No production in this period" message="Stage flow appears as soon as the first shift log is posted." />
        ) : (
          <>
            <div className="mb-3 flex flex-wrap items-center gap-4 text-[12px] text-muted">
              <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] bg-brand" /> Output</span>
              <span className="inline-flex items-center gap-1.5"><span className="loss-hatch size-2.5 rounded-[3px]" /> Loss at the stage</span>
              <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] bg-bad" /> Biggest gap to target</span>
            </div>
            <ol className="space-y-1.5" aria-label="Yield chain">
              {data.nodes.map((n) => (
                <ChainRow key={n.key} node={n} max={max} worst={n.key === data.worst && (n.gap ?? 0) < 0}
                  onOpen={n.key === 'INPUT' ? undefined : () => nav(shiftLogsHref(n.stageIds[0], data.period))} />
              ))}
            </ol>
            <style>{`.loss-hatch{background-color:rgb(245 158 11 / .22);background-image:repeating-linear-gradient(135deg, rgb(245 158 11 / .85) 0 1.5px, transparent 1.5px 5px)}`}</style>
          </>
        )}
      </CardBody>
    </Card>
  );
}

function ChainRow({ node: n, max, worst, onOpen }: { node: ChainNodeView; max: number; worst: boolean; onOpen?: () => void }) {
  const outW = n.outputMt ? (n.outputMt / max) * 100 : 0;
  const lossW = n.lossMt && n.lossMt > 0 ? (n.lossMt / max) * 100 : 0;
  const isInput = n.key === 'INPUT';
  const Tag = onOpen ? 'button' : 'div';
  return (
    <li>
      <Tag type={onOpen ? 'button' : undefined} onClick={onOpen} data-testid="chain-stage" data-stage={n.key} data-worst={worst || undefined}
        aria-label={`${n.name}: ${n.hasData ? `${formatNumber(n.outputMt, 2)} MT` : 'No data'}`}
        className={cn('group grid w-full grid-cols-[minmax(0,9.5rem)_1fr_auto] items-center gap-3 rounded-xl px-2.5 py-2 text-left transition sm:grid-cols-[minmax(0,11rem)_1fr_auto]',
          onOpen && 'cursor-pointer hover:bg-canvas', worst && 'bg-bad-soft/50 ring-1 ring-bad/25 hover:bg-bad-soft/70')}>
        <span className="min-w-0">
          <span className={cn('block truncate text-[13px] font-semibold', isInput ? 'text-muted' : 'text-ink')}>{n.name}</span>
          {worst && <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-bad"><TriangleAlert className="size-3" /> Biggest gap</span>}
        </span>
        <span className="relative flex h-7 items-center overflow-hidden rounded-lg bg-ink/[0.035]">
          {n.hasData ? (
            <>
              <span className={cn('h-full rounded-l-lg transition-[width] duration-700', lossW ? '' : 'rounded-r-lg', isInput ? 'bg-brand/35' : worst ? 'bg-bad' : 'bg-brand')}
                style={{ width: `${outW}%` }} />
              {lossW > 0 && <span className="loss-hatch ml-[2px] h-full rounded-r-lg" style={{ width: `${lossW}%` }} title={`Loss ${formatNumber(n.lossMt, 2)} MT`} />}
              <span className={cn('num absolute left-2.5 text-[12px] font-semibold', isInput ? 'text-brand-strong' : 'text-white')}>
                {outW > 18 ? `${formatNumber(n.outputMt, 2)} MT` : ''}
              </span>
            </>
          ) : (
            <span className="px-2.5 text-[12px] font-medium text-faint">No data</span>
          )}
        </span>
        <span className="flex min-w-[9.5rem] items-center justify-end gap-2">
          {isInput ? (
            <span className="num text-[13px] font-semibold text-ink">{n.hasData ? `${formatNumber(n.outputMt, 2)} MT` : '—'}</span>
          ) : n.hasData ? (
            <>
              <span className="text-right">
                <span className="num block text-[13px] font-semibold text-ink">{n.yieldPct === null ? '—' : `${n.yieldPct.toFixed(1)}%`}</span>
                <span className="num block text-[11px] text-muted">−{formatNumber(Math.max(0, n.lossMt ?? 0), 2)} MT</span>
              </span>
              <Badge tone={gapTone(n.gap)} className="num w-[5.5rem] justify-center">{n.gap === null ? '—' : formatDeltaPts(n.gap)}</Badge>
              {onOpen && <ArrowRight className="size-3.5 text-faint transition group-hover:translate-x-0.5 group-hover:text-brand" />}
            </>
          ) : (
            <span className="text-[12px] text-faint">—</span>
          )}
        </span>
      </Tag>
    </li>
  );
}

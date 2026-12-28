import { Factory, Gauge, PackageCheck, Recycle, TrendingDown, Info } from 'lucide-react';
import { api, useApi, useSession } from '@/api';
import { KpiTile } from '@/components/KpiTile';
import { Segmented } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/misc';
import { formatDate } from '@/lib/format';
import type { Period, PeriodKind } from '../logic';
import { usePeriodChoice } from './period';

const OPTIONS: { value: PeriodKind; label: string }[] = [
  { value: 'SHIFT', label: 'Current shift' },
  { value: 'TODAY', label: 'Today' },
  { value: 'MTD', label: 'Month to date' },
];

const MONTH = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleString('en-IN', { month: 'short', timeZone: 'UTC' });

export function periodText(p: Period): string {
  if (p.kind === 'SHIFT') return `Shift ${p.shift} · ${formatDate(p.shiftDate!)}`;
  if (p.kind === 'TODAY') return formatDate(p.from);
  return `${formatDate(p.from)} – ${formatDate(p.to)}`;
}

export function previousLabel(p: Period): string {
  if (p.kind === 'SHIFT') return `vs shift ${p.shift}`;
  if (p.kind === 'TODAY') return 'vs yesterday';
  return `vs ${MONTH(p.from)}`;
}

/** The S-50/S-51 period toggle (shared state). */
export function PeriodToggle({ resolved }: { resolved?: PeriodKind }) {
  const [choice, setChoice] = usePeriodChoice();
  const value = choice === 'AUTO' ? resolved ?? 'TODAY' : choice;
  return <Segmented<PeriodKind> value={value} onChange={setChoice} options={OPTIONS} size="sm" />;
}

/** S-50: five headline KPI tiles with targets and change vs the previous period. */
export function KpiWidget() {
  const s = useSession();
  const [choice] = usePeriodChoice();
  const { data, error } = useApi(() => api.dashboard.kpis(choice), [choice, s?.plant]);

  return (
    <section data-testid="widget-kpis" aria-label="Production KPIs" className="animate-enter sm:col-span-2 xl:col-span-4">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="eyebrow">Production pulse</div>
          <h2 className="font-display text-[19px] font-bold tracking-tight text-ink">
            {data ? periodText(data.period) : '\u00a0'}
          </h2>
          {data && (
            <p className="mt-0.5 text-[12.5px] text-muted">
              {data.firstStage ? `${data.firstStage} input` : 'First stage'} → {data.finalStages.join(' + ') || 'final stage'} output
            </p>
          )}
        </div>
        <PeriodToggle resolved={data?.period.kind} />
      </div>
      {data?.fellBack && (
        <p data-testid="kpi-fallback" className="mb-3 inline-flex items-center gap-1.5 rounded-lg bg-info-soft px-2.5 py-1 text-[12px] font-medium text-info">
          <Info className="size-3.5" /> No shift logs yet today — showing month to date.
        </p>
      )}
      {error && <p role="alert" className="text-[13px] text-bad">{error.message}</p>}
      {!data && !error ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 5 }, (_, i) => <div key={i} className="card space-y-3 p-4"><Skeleton className="w-24" /><Skeleton className="h-7 w-28" /><Skeleton className="w-20" /></div>)}
        </div>
      ) : data ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <KpiTile label="Input processed" value={data.current.inputMt} unit="MT" decimals={2} delta={data.deltas.inputMt} deltaUnit="MT"
            deltaLabel={previousLabel(data.previous)} icon={<Factory />} />
          <KpiTile label="Output" value={data.current.outputMt} unit="MT" decimals={2} delta={data.deltas.outputMt} deltaUnit="MT"
            deltaLabel={previousLabel(data.previous)} icon={<PackageCheck />} />
          <KpiTile label="Overall yield" value={data.current.yieldPct} unit="%" target={data.targets.yieldPct} delta={data.deltas.yieldPct}
            deltaUnit="pts" deltaLabel={previousLabel(data.previous)} icon={<Gauge />} />
          <KpiTile label="Process loss" value={data.current.processLossPct} unit="%" target={data.targets.processLossPct} higherIsBetter={false}
            delta={data.deltas.processLossPct} deltaUnit="pts" deltaLabel={previousLabel(data.previous)} icon={<TrendingDown />} />
          <KpiTile label="Scrap generated" value={data.current.scrapMt} unit="MT" decimals={2} delta={data.deltas.scrapMt} deltaUnit="MT"
            higherIsBetter={false} deltaLabel={previousLabel(data.previous)} icon={<Recycle />} />
        </div>
      ) : null}
    </section>
  );
}

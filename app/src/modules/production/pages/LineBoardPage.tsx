import { useNavigate } from 'react-router-dom';
import { Activity, CircleAlert, Factory, PauseCircle, Radio, Weight } from 'lucide-react';
import { api, useApi, useSession } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { KpiTile } from '@/components/KpiTile';
import { Skeleton } from '@/components/ui/misc';
import { cn } from '@/lib/utils';
import { formatDate, formatKg, formatPct } from '@/lib/format';
import { SHIFTS } from '@/lib/time';
import type { MachineStatus } from '@/types';
import type { BoardTile } from '../service';
import { BAND_TEXT, StatusDot, targetText } from '../components/yield';

const TILE: Record<MachineStatus, { cls: string; label: string }> = {
  RUNNING: { cls: 'border-line bg-surface hover:border-ok/40', label: 'Running' },
  IDLE: { cls: 'border-warn/35 bg-warn-soft/50 hover:border-warn/60', label: 'Idle' },
  BREAKDOWN: { cls: 'border-bad/40 bg-bad-soft/60 hover:border-bad/70 ring-1 ring-bad/15', label: 'Breakdown' },
};
const BAR: Record<string, string> = { GREEN: 'bg-ok', AMBER: 'bg-warn', RED: 'bg-bad' };

function Tile({ t, onOpen }: { t: BoardTile; onOpen?: () => void }) {
  const m = t.machine;
  const cur = t.current;
  const s = TILE[m.status];
  return (
    <button type="button" data-testid={`tile-${m.id}`} data-status={m.status} onClick={onOpen} disabled={!onOpen}
      aria-label={`${m.name}, ${s.label}${cur ? `, yield ${formatPct(cur.yieldPct)}` : ', not logged this shift'}`}
      className={cn('card group relative flex min-h-[148px] flex-col overflow-hidden rounded-2xl border p-4 text-left transition-all enabled:hover:-translate-y-0.5 enabled:hover:shadow-[var(--shadow-lift)] disabled:cursor-default', s.cls)}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate font-semibold text-ink">{m.name}</div>
          <div className="font-mono text-[11.5px] text-muted">{m.code}</div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-surface/80 px-2 py-0.5 text-[11.5px] font-semibold text-ink-2 ring-1 ring-line">
          <StatusDot status={m.status} pulse />{s.label}
        </span>
      </div>
      <div className="mt-auto pt-3">
        {cur ? (
          <>
            <div className="flex items-baseline justify-between gap-2">
              <span className={cn('num font-display text-[26px] font-extrabold leading-none', BAND_TEXT[cur.band])}>{formatPct(cur.yieldPct)}</span>
              <span className="num text-[12.5px] font-medium text-ink-2">{formatKg(cur.output.kg)}</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink/[0.07]">
              <div className={cn('h-full rounded-full', BAR[cur.band])} style={{ width: `${Math.min(100, (cur.yieldPct / m.targetYield) * 100)}%` }} />
            </div>
            <div className="mt-1.5 text-[11.5px] text-muted">target {targetText(m.targetYield)}</div>
          </>
        ) : (
          <>
            <div className="font-display text-[15px] font-semibold text-faint">Not logged</div>
            <div className="mt-1 text-[11.5px] text-muted">
              {t.latest ? <>Last: {formatDate(t.latest.date)} {t.latest.shift} · <span className={cn('num font-semibold', BAND_TEXT[t.latest.band])}>{formatPct(t.latest.yieldPct)}</span></> : 'No shift logs yet'}
            </div>
          </>
        )}
      </div>
    </button>
  );
}

/** S-25: live line status board — re-renders on every store commit (useApi subscription). */
export function LineBoardPage() {
  const session = useSession();
  const navigate = useNavigate();
  const { data, loading } = useApi(() => api.production.board(), [session?.plant]);
  const shiftLabel = data ? SHIFTS.find((s) => s.code === data.shift)?.label : '';

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Production" title="Line status board" subtitle="Every machine's state this shift. Tiles update as soon as a shift log is posted."
        actions={data && (
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-ok-soft px-3 py-1 text-[12.5px] font-semibold text-ok"><Radio className="size-3.5 animate-pulse" />Live</span>
            <span className="rounded-full brand-gradient px-3 py-1 text-[12.5px] font-semibold text-white shadow-[var(--shadow-brand)]">{shiftLabel} · {formatDate(data.shiftDate)}</span>
          </div>
        )} />

      {data && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiTile label="Logged this shift" value={data.summary.logged} decimals={0} icon={<Factory />} hint={<span className="num text-muted">of {data.summary.total} machines</span>} />
          <KpiTile label="Avg yield this shift" value={data.summary.avgYield} unit="%" icon={<Activity />} />
          <KpiTile label="Output this shift" value={data.summary.outputKg / 1000} unit="MT" decimals={1} icon={<Weight />} />
          <KpiTile label="Not running" value={data.summary.idle + data.summary.breakdown} decimals={0} icon={data.summary.breakdown ? <CircleAlert /> : <PauseCircle />}
            band={data.summary.breakdown ? 'RED' : data.summary.idle ? 'AMBER' : 'GREEN'}
            hint={<span className="text-muted">{data.summary.idle} idle · {data.summary.breakdown} breakdown</span>} />
        </div>
      )}

      {loading && <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-36 rounded-2xl" />)}</div>}

      <div className="space-y-6">
        {data?.stages.map((s, i) => (
          <section key={s.id} aria-labelledby={`board-${s.id}`} className="animate-enter" style={{ animationDelay: `${i * 35}ms` }}>
            <div className="mb-3 flex items-center gap-3">
              <span className="num grid size-7 place-items-center rounded-lg bg-ink/[0.06] text-[12px] font-bold text-ink-2">{s.order}</span>
              <h2 id={`board-${s.id}`} className="font-display text-[15px] font-semibold">{s.name}</h2>
              <span className="h-px flex-1 bg-line" />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {s.tiles.map((t) => {
                const target = t.current?.id ?? t.latestLogId;
                return <Tile key={t.machine.id} t={t} onOpen={target ? () => navigate(`/production/shift-logs/${target}`) : undefined} />;
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

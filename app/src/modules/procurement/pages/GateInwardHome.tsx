import { useNavigate } from 'react-router-dom';
import { Clock, Plus, Scale, Truck } from 'lucide-react';
import { api, useApi } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { MobileActionButton } from '@/components/MobileActionButton';
import { EmptyState } from '@/components/EmptyState';
import { StatusChip } from '@/components/StatusChip';
import { Skeleton } from '@/components/ui/misc';
import { formatDate, formatTime } from '@/lib/format';
import { formatDuration, minutesBetween } from '@/lib/time';
import { cn } from '@/lib/utils';
import { Elapsed } from '../components/bits';
import { useNow } from '../components/useNow';
import type { InsideTruck } from '../service';

/** S-10 AC1/AC4: big "+ Truck IN" and the live list of scrap trucks inside the plant. */
export function GateInwardHome() {
  const nav = useNavigate();
  const { data, loading } = useApi(() => api.gate.insideScrap(), []);
  const now = useNow();
  const inside = data ?? [];
  const oldest = inside.length ? inside[inside.length - 1] : undefined;

  return (
    <div className="mx-auto w-full max-w-xl">
      <PageHeader eyebrow="Gate · Inward" title="Scrap trucks" subtitle={`Today, ${formatDate(now)}`} />

      <section className="relative mb-6 overflow-hidden rounded-3xl brand-gradient p-5 text-white shadow-[var(--shadow-brand)] animate-enter">
        <div className="pointer-events-none absolute -right-10 -top-10 size-44 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -bottom-16 right-16 size-40 rounded-full bg-white/5" />
        <div className="relative flex items-end justify-between gap-4">
          <div>
            <div className="text-[12px] font-semibold uppercase tracking-[0.08em] text-white/75">Inside plant</div>
            <div className="num mt-1 font-display text-[44px] font-bold leading-none" data-testid="inside-count">{inside.length}</div>
            <div className="mt-1.5 text-[13px] text-white/80">{oldest ? <>Oldest: <span className="font-semibold text-white">{oldest.vehicleNo}</span> · {formatDuration(minutesBetween(oldest.inAt, now))}</> : 'No trucks inside right now'}</div>
          </div>
          <div className="grid size-14 place-items-center rounded-2xl bg-white/15 backdrop-blur"><Truck className="size-7" /></div>
        </div>
        <MobileActionButton label="+ Truck IN" sublabel="Log an arriving scrap truck" icon={<Plus />} tone="secondary" className="relative mt-5 !border-0 text-brand-strong" onClick={() => nav('/gate/truck-in')} />
      </section>

      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-display text-[17px] font-bold">Inside plant</h2>
        <span className="text-[12.5px] text-muted">Newest first</span>
      </div>

      {loading ? (
        <div className="flex flex-col gap-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}</div>
      ) : inside.length === 0 ? (
        <EmptyState className="card" icon={<Truck />} title="Gate is clear" message="Trucks you mark IN appear here with a live timer until they leave." />
      ) : (
        <ul aria-label="Inside plant" className="flex flex-col gap-3">
          {inside.map((t, i) => <TruckCard key={t.gatePassId} t={t} index={i} />)}
        </ul>
      )}
    </div>
  );
}

function TruckCard({ t, index }: { t: InsideTruck; index: number }) {
  const mins = minutesBetween(t.inAt, new Date());
  const long = mins > 240;
  return (
    <li data-testid="inside-truck" className="card card-hover animate-enter overflow-hidden" style={{ animationDelay: `${index * 40}ms` }}>
      <div className="flex items-stretch">
        <div className={cn('w-1.5 shrink-0', long ? 'bg-warn' : t.status === 'AT_GATE' ? 'bg-info' : 'bg-brand')} />
        <div className="flex min-w-0 flex-1 flex-col gap-2 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="num font-mono text-[19px] font-bold tracking-wide text-ink">{t.vehicleNo}</div>
              <div className="truncate text-[13px] text-muted">{t.dealerName}</div>
            </div>
            {t.status && <StatusChip status={t.status} />}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-ink-2">
            <span className={cn('inline-flex items-center gap-1.5 font-semibold', long ? 'text-warn' : 'text-ink')}><Clock className="size-3.5" /><Elapsed since={t.inAt} /></span>
            <span>IN {formatTime(t.inAt)}</span>
            <span className="num text-muted">{t.passNo}</span>
            {t.status === 'AT_GATE' && <span className="inline-flex items-center gap-1 text-info"><Scale className="size-3.5" /> To weighbridge</span>}
          </div>
        </div>
      </div>
    </li>
  );
}

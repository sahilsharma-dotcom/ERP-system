/**
 * S-54 attention panels. Each panel fetches on its own and degrades to its own empty/error
 * state, so one failing source never takes the others down (TC-S54-06).
 */
import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight, ChevronRight, ClipboardCheck, PackageX, ShieldCheck, Truck, CalendarClock, CloudOff, Sparkles } from 'lucide-react';
import { api, useApi, useSession } from '@/api';
import { Badge, Skeleton, type Tone } from '@/components/ui/misc';
import { formatINRCompact, formatNumber, formatTime } from '@/lib/format';
import { formatDuration, minutesBetween } from '@/lib/time';
import { cn } from '@/lib/utils';

interface PanelProps {
  id: string;
  title: string;
  icon: ReactNode;
  tone?: Tone;
  count?: ReactNode;
  href?: string;
  hrefLabel?: string;
  children: ReactNode;
}

const iconTone: Record<Tone, string> = {
  ok: 'bg-ok-soft text-ok', warn: 'bg-warn-soft text-warn', bad: 'bg-bad-soft text-bad', info: 'bg-info-soft text-info',
  neutral: 'bg-ink/[0.05] text-ink-2', brand: 'bg-brand-soft text-brand', violet: 'bg-violet-soft text-violet',
};

function Panel({ id, title, icon, tone = 'brand', count, href, hrefLabel = 'View all', children }: PanelProps) {
  return (
    <section data-testid={`panel-${id}`} aria-label={title} className="card animate-enter overflow-hidden">
      <header className="flex items-center gap-3 px-4 pt-4 pb-3">
        <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl [&_svg]:size-[18px]', iconTone[tone])}>{icon}</span>
        <h3 className="min-w-0 flex-1 truncate text-[14px] font-semibold text-ink">{title}</h3>
        {count !== undefined && <span data-testid={`panel-${id}-count`} className="num font-display text-[22px] font-extrabold leading-none text-ink">{count}</span>}
      </header>
      <div className="px-2 pb-2">{children}</div>
      {href && (
        <Link to={href} className="group flex items-center justify-between border-t border-line px-4 py-2.5 text-[12.5px] font-semibold text-brand hover:bg-brand-soft/50">
          {hrefLabel}<ArrowUpRight className="size-3.5 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </Link>
      )}
    </section>
  );
}

const Loading = () => <div className="space-y-2 px-2 pb-2"><Skeleton className="h-9" /><Skeleton className="h-9" /></div>;
const Quiet = ({ icon, text }: { icon?: ReactNode; text: string }) => (
  <div className="flex items-center gap-2 rounded-xl bg-canvas/70 px-3 py-3 text-[12.5px] text-muted [&_svg]:size-4 [&_svg]:text-faint">{icon}{text}</div>
);
const Unavailable = () => <Quiet icon={<CloudOff />} text="Couldn't load this right now." />;

const ageText = (iso: string) => `${formatDuration(minutesBetween(iso))} ago`;

// ───────────────────────────── Pending approvals ─────────────────────────────

export function ApprovalsPanel() {
  const s = useSession();
  const nav = useNavigate();
  const { data, error, loading } = useApi(() => api.approvals.list({ status: 'PENDING' }), [s?.plant, s?.role]);
  const items = data ?? [];
  return (
    <Panel id="approvals" title="Pending approvals" icon={<ShieldCheck />} tone={items.length ? 'warn' : 'ok'} count={error ? undefined : data ? items.length : undefined}
      href="/approvals" hrefLabel="Open inbox">
      {loading ? <Loading /> : error ? <Unavailable /> : !items.length ? <Quiet icon={<Sparkles />} text="All caught up — nothing waiting for you." /> : (
        <ul className="space-y-0.5">
          {items.slice(0, 5).map((a) => (
            <li key={a.id}>
              <button type="button" data-testid="panel-approval" onClick={() => nav(`/approvals?id=${encodeURIComponent(a.id)}`)}
                className="group flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition hover:bg-canvas">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium text-ink">{a.title}</span>
                  <span className="block truncate text-[11.5px] text-muted">{a.refNo ?? a.refType} · {ageText(a.raisedAt)}</span>
                </span>
                {a.keyValue !== undefined && a.keyValue !== '' && (
                  <span className="num shrink-0 text-[12.5px] font-semibold text-ink-2">
                    {a.keyValueKind === 'INR' && typeof a.keyValue === 'number' ? formatINRCompact(a.keyValue) : a.keyValueKind === 'KG' && typeof a.keyValue === 'number' ? `${formatNumber(a.keyValue)} kg` : String(a.keyValue)}
                  </span>
                )}
                <ChevronRight className="size-4 shrink-0 text-faint transition group-hover:translate-x-0.5 group-hover:text-brand" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

// ───────────────────────────── Trucks inside ─────────────────────────────

export function TrucksPanel() {
  const s = useSession();
  const { data, error, loading } = useApi(() => api.dashboard.trucks(), [s?.plant]);
  return (
    <Panel id="trucks" title="Trucks at the gate" icon={<Truck />} tone={data && data.oldest && data.oldest.minutes >= 180 ? 'bad' : 'info'}
      count={data ? `${data.count} inside` : undefined} href="/procurement/receipts" hrefLabel="Scrap receipts">
      {loading ? <Loading /> : error || !data ? <Unavailable /> : !data.count ? <Quiet icon={<Truck />} text="No trucks inside the plant." /> : (
        <div className="space-y-2 px-2 pb-1">
          {data.oldest && (
            <div data-testid="panel-trucks-oldest" className={cn('rounded-xl px-3 py-2.5 ring-1', data.oldest.minutes >= 180 ? 'bg-bad-soft/60 ring-bad/20' : 'bg-info-soft/60 ring-info/15')}>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">Oldest inside</div>
              <div className="mt-0.5 flex items-baseline justify-between gap-2">
                <span className="num font-display text-[15px] font-bold tracking-wide text-ink">{data.oldest.vehicleNo}</span>
                <span className={cn('num text-[13px] font-semibold', data.oldest.minutes >= 180 ? 'text-bad' : 'text-info')}>{formatDuration(data.oldest.minutes)}</span>
              </div>
              <div className="num text-[11.5px] text-muted">In at {formatTime(data.oldest.inAt)}{data.oldest.ref ? ` · ${data.oldest.ref}` : ''}</div>
            </div>
          )}
          {data.pendingReceipts > 0 && <div className="px-1 text-[12px] text-muted"><span className="num font-semibold text-ink-2">{data.pendingReceipts}</span> scrap receipts in progress</div>}
        </div>
      )}
    </Panel>
  );
}

// ───────────────────────────── Low stock ─────────────────────────────

const coverTone = { RED: 'bad', AMBER: 'warn', OK: 'ok' } as const;

export function LowStockPanel() {
  const s = useSession();
  const { data, error, loading } = useApi(() => api.inventory.lowStock({ limit: 3 }), [s?.plant]);
  return (
    <Panel id="lowstock" title="Low stock" icon={<PackageX />} tone={data?.length ? 'warn' : 'ok'} href="/inventory/low-stock" hrefLabel="All alerts">
      {loading ? <Loading /> : error || !data ? <Unavailable /> : !data.length ? <Quiet icon={<PackageX />} text="Every item has healthy cover." /> : (
        <ul className="space-y-0.5">
          {data.slice(0, 3).map((r) => (
            <li key={r.key} data-testid="panel-lowstock-row" className="flex items-center gap-3 rounded-xl px-2.5 py-2">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium text-ink">{r.label}</span>
                <span className="num block text-[11.5px] text-muted">{formatNumber(r.stock)} {r.uom} in stock</span>
              </span>
              <Badge tone={coverTone[r.band]} className="num">{Number.isFinite(r.daysOfCover) ? `${formatNumber(r.daysOfCover, 1)} d cover` : 'No usage'}</Badge>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

// ───────────────────────────── QC pending ─────────────────────────────

export function QcPanel() {
  const s = useSession();
  const { data, error, loading } = useApi(() => api.quality.queue(), [s?.plant]);
  const oldest = data?.[0];
  return (
    <Panel id="qc" title="QC pending" icon={<ClipboardCheck />} tone={data?.length ? 'violet' : 'ok'} count={data ? data.length : undefined} href="/quality/queue" hrefLabel="QC queue">
      {loading ? <Loading /> : error || !data ? <Unavailable /> : !oldest ? <Quiet icon={<ClipboardCheck />} text="No lots waiting for QC." /> : (
        <div className="px-2.5 pb-1 text-[12.5px] text-muted">
          Oldest: <span className="font-semibold text-ink-2">{oldest.lotNo}</span> · {oldest.itemName} · {ageText(oldest.producedAt)}
        </div>
      )}
    </Panel>
  );
}

// ───────────────────────────── Dispatches due today ─────────────────────────────

type DispatchApi = { dispatchesDueToday?: () => Promise<number> };

/** Uses `api.sales.dispatchesDueToday()` once S-74 ships it; "Coming soon" until then (TC-S54-05). */
export function DispatchPanel() {
  const s = useSession();
  const fn = (api.sales as unknown as DispatchApi).dispatchesDueToday;
  const { data, error, loading } = useApi(() => (fn ? fn() : Promise.resolve(null)), [s?.plant, !!fn]);
  if (!fn) {
    return (
      <Panel id="dispatch" title="Dispatches due today" icon={<CalendarClock />} tone="neutral">
        <Quiet icon={<Sparkles />} text="Coming soon — arrives with the dispatch plan." />
      </Panel>
    );
  }
  return (
    <Panel id="dispatch" title="Dispatches due today" icon={<CalendarClock />} tone="brand" count={typeof data === 'number' ? data : undefined}
      href="/sales/dispatch" hrefLabel="Open dispatch plan">
      {loading ? <Loading /> : error ? <Unavailable /> : (
        <Link to="/sales/dispatch" data-testid="panel-dispatch-open" className="block rounded-xl px-2.5 py-2 text-[12.5px] text-muted hover:bg-canvas">
          {data ? `${data} ${data === 1 ? 'dispatch' : 'dispatches'} planned for today` : 'Nothing planned for today.'}
        </Link>
      )}
    </Panel>
  );
}

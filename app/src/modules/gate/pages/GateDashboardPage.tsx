import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowDownToLine, CalendarClock, ClipboardList, DoorOpen, PackageOpen, Plus, Search, Truck, X } from 'lucide-react';
import { api, useApi, useSession } from '@/api';
import { canAccess, matchRoute } from '@/app/routes.registry';
import { PageHeader } from '@/components/PageHeader';
import { EmptyState } from '@/components/EmptyState';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/misc';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatDate } from '@/lib/format';
import { formatDuration } from '@/lib/time';
import { cn } from '@/lib/utils';
import { ExpectedCard, PassCard } from '../components/PassCard';
import { useNow } from '../components/bits';

type Tab = 'expected' | 'inside' | 'exited';

/** S-80: every vehicle expected, inside and gone today — mobile-first for Gate Security. */
export function GateDashboardPage() {
  const now = useNow();
  const session = useSession();
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<Tab>('inside');
  const { data, loading } = useApi(() => api.gate.board(q || undefined), [q]);
  const { data: sum } = useApi(() => api.gate.summary(), []);
  const b = data ?? { expected: [], inside: [], exited: [] };
  const can = (path: string) => { const r = matchRoute(path); return !!r && canAccess(r, session); };

  const actions = [
    can('/gate/truck-in') && { to: '/gate/truck-in', icon: <Plus />, label: 'Scrap truck IN', tone: 'brand' },
    can('/gate/returnable/new') && { to: '/gate/returnable/new', icon: <PackageOpen />, label: 'New returnable', tone: 'violet' },
    can('/gate/returnable') && { to: '/gate/returnable', icon: <CalendarClock />, label: 'Returnables', tone: 'violet' },
    can('/gate/register') && { to: '/gate/register', icon: <ClipboardList />, label: 'Register', tone: 'ink' },
  ].filter(Boolean) as { to: string; icon: JSX.Element; label: string; tone: string }[];

  return (
    <div className="mx-auto w-full max-w-3xl">
      <PageHeader eyebrow="Gate" title="Gate dashboard" subtitle={`Today, ${formatDate(now)}`} />

      <section aria-label="Gate summary" className="relative mb-5 overflow-hidden rounded-3xl brand-gradient p-5 text-white shadow-[var(--shadow-brand)] animate-enter">
        <div className="pointer-events-none absolute -right-12 -top-12 size-48 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -bottom-20 right-24 size-44 rounded-full bg-white/5" />
        <div className="relative grid grid-cols-3 gap-3">
          {([
            ['expected', 'Expected', b.expected.length, ArrowDownToLine],
            ['inside', 'Inside', b.inside.length, Truck],
            ['exited', 'Exited today', b.exited.length, DoorOpen],
          ] as const).map(([k, label, n, Icon]) => (
            <button key={k} type="button" onClick={() => setTab(k)} data-testid={`hero-${k}`}
              className={cn('min-h-14 rounded-2xl p-3 text-left transition-all active:scale-[0.98]', tab === k ? 'bg-white/20 ring-1 ring-white/40' : 'hover:bg-white/10')}>
              <div className="flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-[0.07em] text-white/75"><Icon className="size-3.5" />{label}</div>
              <div className="num mt-1 font-display text-[34px] font-bold leading-none md:text-[40px]">{n}</div>
            </button>
          ))}
        </div>
        <div className="relative mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-white/85">
          <span>{sum?.oldestInside ? <>Longest inside: <span className="num font-semibold text-white">{sum.oldestInside.vehicle}</span> · {formatDuration(sum.oldestInside.minutes)}</> : 'No vehicles inside right now'}</span>
          {!!sum?.overdueReturnable && (
            <Link to="/gate/returnable?overdue=1" data-testid="overdue-returnable" className="inline-flex items-center gap-1.5 rounded-full bg-bad px-3 py-1 text-[12.5px] font-semibold text-white shadow-sm">
              <AlertTriangle className="size-3.5" /> {sum.overdueReturnable} returnable overdue
            </Link>
          )}
        </div>
      </section>

      {actions.length > 0 && (
        <nav aria-label="Gate actions" className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
          {actions.map((a) => (
            <Link key={a.to} to={a.to} className="card card-hover flex min-h-14 items-center gap-3 px-4 py-3 text-[14px] font-semibold text-ink">
              <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl [&_svg]:size-[18px]',
                a.tone === 'brand' ? 'bg-brand-soft text-brand' : a.tone === 'violet' ? 'bg-violet-soft text-violet' : 'bg-canvas text-ink-2')}>{a.icon}</span>
              {a.label}
            </Link>
          ))}
        </nav>
      )}

      <div className="mb-4">
        <label htmlFor="gate-search" className="sr-only">Search vehicle no.</label>
        <Input id="gate-search" type="search" inputSize="lg" placeholder="Search vehicle no., e.g. 1234" leading={<Search />} value={q}
          onChange={(e) => setQ(e.target.value)} trailing={q ? <button type="button" aria-label="Clear search" onClick={() => setQ('')}><X className="size-4" /></button> : undefined}
          className="rounded-2xl" />
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList className="mb-4 grid w-full grid-cols-3 [&>button]:h-11 [&>button]:justify-center [&>button]:text-[14px]">
          <TabsTrigger value="expected" count={b.expected.length}>Expected</TabsTrigger>
          <TabsTrigger value="inside" count={b.inside.length}>Inside</TabsTrigger>
          <TabsTrigger value="exited" count={b.exited.length}>Exited today</TabsTrigger>
        </TabsList>

        {loading ? (
          <div className="flex flex-col gap-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-32 rounded-2xl" />)}</div>
        ) : (
          <>
            <TabsContent value="expected">
              {b.expected.length === 0 ? <Empty q={q} title="Nothing more expected today" message="Open POs due today and dispatches planned for today appear here until the vehicle arrives." />
                : <ul aria-label="Expected" className="flex flex-col gap-3">{b.expected.map((e, i) => <ExpectedCard key={e.kind + e.id} e={e} index={i} />)}</ul>}
            </TabsContent>
            <TabsContent value="inside">
              {b.inside.length === 0 ? <Empty q={q} title="Gate is clear" message="Vehicles inside the plant and passes waiting to go out appear here with a live timer." />
                : <ul aria-label="Inside" className="flex flex-col gap-3">{b.inside.map((c, i) => <PassCard key={c.id} c={c} mode="inside" index={i} />)}</ul>}
            </TabsContent>
            <TabsContent value="exited">
              {b.exited.length === 0 ? <Empty q={q} title="No exits yet today" message="Vehicles marked OUT today are listed here." />
                : <ul aria-label="Exited today" className="flex flex-col gap-3">{b.exited.map((c, i) => <PassCard key={c.id} c={c} mode="exited" index={i} />)}</ul>}
            </TabsContent>
          </>
        )}
      </Tabs>
    </div>
  );
}

function Empty({ q, title, message }: { q: string; title: string; message: string }) {
  return q
    ? <EmptyState className="card" icon={<Search />} title={`No vehicle matches “${q}”`} message="Try fewer digits of the number plate." />
    : <EmptyState className="card" icon={<Truck />} title={title} message={message} />;
}

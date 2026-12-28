import { Link } from 'react-router-dom';
import { ArrowUpRight, Circle, Sparkles } from 'lucide-react';
import { api, useApi, useSession } from '@/api';
import { useDataVersion } from '@/api/useApi';
import { visibleNav } from '@/app/nav.registry';
import { rolePerson, roleName } from '@/app/roles';
import { theme } from '@/theme/theme.config';
import { istMinutes, shiftFor } from '@/lib/time';
import { formatDate } from '@/lib/format';
import { widgetsFor, type WidgetArea } from './widget.registry';

function greeting(): string {
  const m = istMinutes();
  if (m < 12 * 60) return 'Good morning';
  if (m < 17 * 60) return 'Good afternoon';
  return 'Good evening';
}

function Area({ area, className }: { area: WidgetArea; className: string }) {
  const s = useSession();
  const ws = widgetsFor(area, s);
  if (!ws.length) return null;
  return <div className={className}>{ws.map((w) => <w.component key={w.id} />)}</div>;
}

/** S-00 placeholder dashboard; S-50..S-55 add widgets through the widget registry. */
export function DashboardPage() {
  const s = useSession()!;
  useDataVersion();
  const { data: hello } = useApi(() => api.system.hello(), [s.plant]);
  const plant = theme.plants[s.plant];
  const { shift, shiftDate } = shiftFor();
  const links = visibleNav(s).filter((n) => n.path !== '/dashboard').slice(0, 8);
  const anyWidgets = (['kpi', 'main', 'side', 'wide'] as const).some((a) => widgetsFor(a, s).length);
  const first = rolePerson(s.role).split(' ')[0];

  return (
    <div data-testid="page-dashboard" className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl border border-brand-line/60 bg-surface p-6 shadow-[var(--shadow-card)] animate-enter md:p-8">
        <div className="pointer-events-none absolute inset-0 grid-dots opacity-50" />
        <div className="pointer-events-none absolute -right-20 -top-24 size-80 rounded-full bg-brand-tint blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 right-40 size-64 rounded-full blur-3xl" style={{ background: 'rgb(var(--accent-rgb) / .14)' }} />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div>
            <div className="eyebrow mb-2 flex items-center gap-1.5 text-brand"><Sparkles className="size-3.5" />{hello || '\u00a0'}</div>
            <h1 className="font-display text-[28px] font-extrabold leading-tight tracking-tight md:text-[34px]">
              {greeting()}, <span className="text-gradient">{first}</span>
            </h1>
            <p className="mt-1.5 text-[14.5px] text-muted">{roleName(s.role)} · {plant.shortName} · {plant.tagline}</p>
          </div>
          <div className="flex gap-3">
            <div className="rounded-2xl border border-line bg-surface/80 px-4 py-3 backdrop-blur">
              <div className="eyebrow">Today</div>
              <div className="num font-display text-[17px] font-bold">{formatDate(shiftDate)}</div>
            </div>
            <div className="rounded-2xl brand-gradient px-4 py-3 text-white shadow-[var(--shadow-brand)]">
              <div className="eyebrow !text-white/75">Current shift</div>
              <div className="font-display text-[17px] font-bold">Shift {shift}</div>
            </div>
          </div>
        </div>
      </section>

      <Area area="kpi" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" />
      {anyWidgets && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          <Area area="main" className="min-w-0 space-y-6 xl:col-span-2" />
          <Area area="side" className="min-w-0 space-y-6" />
        </div>
      )}
      <Area area="wide" className="min-w-0 space-y-6" />

      {links.length > 0 && (
        <section className="animate-enter">
          <div className="eyebrow mb-3">Jump back in</div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {links.map((n) => {
              const Icon = n.icon ?? Circle;
              return (
                <Link key={n.id} to={n.path} className="card card-hover group flex items-center gap-3 p-4">
                  <span className="grid size-10 place-items-center rounded-xl bg-brand-soft text-brand"><Icon className="size-5" /></span>
                  <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-ink">{n.label}</span>
                  <ArrowUpRight className="size-4 text-faint transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand" />
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

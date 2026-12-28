import { NavLink } from 'react-router-dom';
import { Circle } from 'lucide-react';
import { useSession } from '@/api/session';
import { useDataVersion } from '@/api/useApi';
import { NAV_GROUPS, visibleNav, type NavEntry } from '@/app/nav.registry';
import { BrandLogo } from '@/components/BrandLogo';
import { theme } from '@/theme/theme.config';
import { roleName } from '@/app/roles';
import { cn } from '@/lib/utils';
import { NavBadge } from './NavBadge';

export function NavItem({ entry, onNavigate }: { entry: NavEntry; onNavigate?: () => void }) {
  const Icon = entry.icon ?? Circle;
  return (
    <NavLink to={entry.path} end={entry.path === '/dashboard'} onClick={onNavigate}
      className={({ isActive }) => cn(
        'group relative flex items-center gap-3 rounded-xl px-3 py-2 text-[13.5px] font-medium transition-colors',
        isActive ? 'bg-brand-soft text-brand-strong' : 'text-ink-2 hover:bg-canvas hover:text-ink',
      )}>
      {({ isActive }) => (
        <>
          {isActive && <span className="absolute -left-3 top-1.5 bottom-1.5 w-1 rounded-r-full brand-gradient" />}
          <Icon className={cn('size-[18px] shrink-0', isActive ? 'text-brand' : 'text-muted group-hover:text-ink-2')} />
          <span className="truncate">{entry.label}</span>
          <NavBadge entry={entry} />
        </>
      )}
    </NavLink>
  );
}

/** Groups visible nav entries in NAV_GROUPS order. */
export function useGroupedNav() {
  const session = useSession();
  useDataVersion();
  const items = visibleNav(session);
  return NAV_GROUPS.map((g) => ({ ...g, items: items.filter((i) => i.group === g.id) })).filter((g) => g.items.length);
}

export function Sidebar() {
  const session = useSession();
  const groups = useGroupedNav();
  const plant = session ? theme.plants[session.plant] : null;
  return (
    <aside data-testid="sidebar" className="app-chrome sticky top-0 hidden h-dvh w-[264px] shrink-0 flex-col border-r border-line bg-surface/90 backdrop-blur md:flex">
      <div className="flex h-16 items-center px-5">
        <BrandLogo size={34} withWordmark sub={plant?.shortName} />
      </div>
      <nav aria-label="Main" className="scrollbar-thin flex-1 space-y-5 overflow-y-auto px-3 pb-6 pt-2">
        {groups.map((g) => (
          <div key={g.id}>
            {g.id !== 'overview' && <div className="eyebrow mb-1.5 px-3">{g.label}</div>}
            <div className="space-y-0.5">
              {g.items.map((n) => <NavItem key={n.id} entry={n} />)}
            </div>
          </div>
        ))}
      </nav>
      {session && plant && (
        <div className="m-3 rounded-2xl border border-line bg-gradient-to-br from-brand-tint to-surface p-3.5">
          <div className="eyebrow mb-1">Signed in as</div>
          <div className="text-[13.5px] font-semibold text-ink">{roleName(session.role)}</div>
          <div className="text-[12px] text-muted">{plant.shortName} · {plant.tagline}</div>
        </div>
      )}
    </aside>
  );
}

import { useId } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { ChevronRight, Circle } from 'lucide-react';
import { activeNavEntry, navSections, type NavEntry } from '@/app/nav.registry';
import { cn } from '@/lib/utils';
import { CountPill, NavBadge, useNavBadgeTotal } from '../NavBadge';
import type { NavGroupView } from './useNavGroups';

/**
 * `active`: whether this is the group's longest-matching link. A non-matching link then only lights up on an
 * exact path, so `/accounts` (Chart of accounts) stays dark on `/accounts/vouchers`.
 */
export function NavItem({ entry, onNavigate, active }: { entry: NavEntry; onNavigate?: () => void; active?: boolean }) {
  const Icon = entry.icon ?? Circle;
  return (
    <NavLink to={entry.path} end={active === undefined ? entry.path === '/dashboard' : !active} onClick={onNavigate}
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

/** A group's links. Shared by the sidebar, the mobile "More" sheet and the rail flyout. */
export function NavGroupLinks({ group, onNavigate, id, className }: { group: NavGroupView; onNavigate?: () => void; id?: string; className?: string }) {
  const activeId = activeNavEntry(group.items, useLocation().pathname)?.id;
  const item = (n: NavEntry) => <NavItem key={n.id} entry={n} onNavigate={onNavigate} active={n.id === activeId} />;
  return (
    <div id={id} role="group" aria-label={group.label} className={cn('space-y-0.5', className)}>
      {navSections(group.id, group.items).map((sec) => sec.label === undefined
        ? sec.items.map(item)
        : (
          <div key={sec.label} role="group" aria-label={sec.label} className="space-y-0.5 pt-1.5 first:pt-0">
            <div aria-hidden className="px-3 pb-0.5 text-[10.5px] font-medium uppercase tracking-[0.06em] text-faint">{sec.label}</div>
            {sec.items.map(item)}
          </div>
        ))}
    </div>
  );
}

/** Sum of a group's entry badges, shown on its header while closed (and on a rail icon). */
export function GroupBadge({ group, className }: { group: NavGroupView; className?: string }) {
  return <CountPill n={useNavBadgeTotal(group.items)} className={className} />;
}

/** Icon-tile tint per group, so each area is recognisable at a glance. The active group uses the brand gradient instead. */
const GROUP_TONES: Record<string, string> = {
  gate: 'bg-sky-50 text-sky-600 ring-sky-100',
  procurement: 'bg-amber-50 text-amber-600 ring-amber-100',
  production: 'bg-orange-50 text-orange-600 ring-orange-100',
  quality: 'bg-violet-50 text-violet-600 ring-violet-100',
  inventory: 'bg-teal-50 text-teal-600 ring-teal-100',
  sales: 'bg-indigo-50 text-indigo-600 ring-indigo-100',
  approvals: 'bg-rose-50 text-rose-600 ring-rose-100',
  accounts: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
  reports: 'bg-cyan-50 text-cyan-600 ring-cyan-100',
  masters: 'bg-slate-100 text-slate-600 ring-slate-200',
};
const DEFAULT_TONE = 'bg-canvas text-ink-2 ring-line';

/** A group's icon-tile classes: its tint, or the brand gradient when it holds the current screen. Shared by headers and rail icons. */
export const groupTone = (group: Pick<NavGroupView, 'id' | 'active'>): string =>
  group.active ? 'brand-gradient text-white ring-transparent shadow-sm' : (GROUP_TONES[group.id] ?? DEFAULT_TONE);

/** One sidebar group: a header button that opens and closes its links. Overview renders links only. */
export function NavGroupSection({ group, onToggle, onNavigate }: { group: NavGroupView; onToggle: () => void; onNavigate?: () => void }) {
  const listId = useId();
  if (!group.collapsible) return <NavGroupLinks group={group} onNavigate={onNavigate} />;
  const Icon = group.icon;
  const count = group.items.length;
  return (
    <div data-nav-group={group.id}>
      <button type="button" aria-expanded={group.open} aria-controls={listId} onClick={onToggle}
        className={cn(
          'group/head flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left text-[13px] font-semibold tracking-[-0.005em] transition-colors',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-line',
          group.open ? 'text-ink' : 'text-ink-2 hover:text-ink',
          group.active ? 'bg-brand-soft/70' : 'hover:bg-canvas',
        )}>
        <span aria-hidden className={cn(
          'grid size-7 shrink-0 place-items-center rounded-lg ring-1 ring-inset transition-transform motion-safe:group-hover/head:scale-105',
          groupTone(group),
        )}>
          <Icon className="size-4" />
        </span>
        <span className="flex-1 leading-tight">{group.label}</span>
        <span className="sr-only">, {count} {count === 1 ? 'link' : 'links'}</span>
        {!group.open && <GroupBadge group={group} className="h-5 min-w-5 px-1.5 text-[10.5px]" />}
        <span aria-hidden className={cn(
          'grid size-5 shrink-0 place-items-center rounded-md transition-colors',
          group.open ? 'bg-canvas text-ink-2' : 'text-faint group-hover/head:text-ink-2',
        )}>
          <ChevronRight className={cn('size-3.5 motion-safe:transition-transform', group.open && 'rotate-90')} />
        </span>
      </button>
      {group.open && (
        <NavGroupLinks id={listId} group={group} onNavigate={onNavigate}
          className="ml-[22px] mt-1 border-l border-line pl-2.5 motion-safe:animate-pop" />
      )}
    </div>
  );
}

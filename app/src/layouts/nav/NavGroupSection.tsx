import { useId } from 'react';
import { NavLink } from 'react-router-dom';
import { ChevronRight, Circle } from 'lucide-react';
import { navSections, type NavEntry } from '@/app/nav.registry';
import { cn } from '@/lib/utils';
import { CountPill, NavBadge, useNavBadgeTotal } from '../NavBadge';
import type { NavGroupView } from './useNavGroups';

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

/** A group's links. Shared by the sidebar, the mobile "More" sheet and the rail flyout. */
export function NavGroupLinks({ group, onNavigate, id, className }: { group: NavGroupView; onNavigate?: () => void; id?: string; className?: string }) {
  return (
    <div id={id} role="group" aria-label={group.label} className={cn('space-y-0.5', className)}>
      {navSections(group.id, group.items).map((sec) => sec.label === undefined
        ? sec.items.map((n) => <NavItem key={n.id} entry={n} onNavigate={onNavigate} />)
        : (
          <div key={sec.label} role="group" aria-label={sec.label} className="space-y-0.5 pt-1.5 first:pt-0">
            <div aria-hidden className="px-3 pb-0.5 text-[10.5px] font-medium uppercase tracking-[0.06em] text-faint">{sec.label}</div>
            {sec.items.map((n) => <NavItem key={n.id} entry={n} onNavigate={onNavigate} />)}
          </div>
        ))}
    </div>
  );
}

/** Sum of a group's entry badges, shown on its header while closed (and on a rail icon). */
export function GroupBadge({ group, className }: { group: NavGroupView; className?: string }) {
  return <CountPill n={useNavBadgeTotal(group.items)} className={className} />;
}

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
          'flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-[11px] font-semibold uppercase tracking-[0.08em] transition-colors hover:bg-canvas',
          group.active ? 'text-ink-2' : 'text-faint hover:text-ink-2',
        )}>
        <Icon aria-hidden className="size-3.5 shrink-0" />
        <span className="flex-1 truncate">{group.label}</span>
        <span className="sr-only">, {count} {count === 1 ? 'link' : 'links'}</span>
        {!group.open && <GroupBadge group={group} className="h-4 min-w-4 px-1 text-[10px] tracking-normal" />}
        <ChevronRight aria-hidden className={cn('size-3.5 shrink-0 motion-safe:transition-transform', group.open && 'rotate-90')} />
      </button>
      {group.open && <NavGroupLinks id={listId} group={group} onNavigate={onNavigate} className="mt-1 motion-safe:animate-pop" />}
    </div>
  );
}

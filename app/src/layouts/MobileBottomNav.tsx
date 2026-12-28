import { NavLink } from 'react-router-dom';
import { Circle, LayoutGrid } from 'lucide-react';
import { useSession } from '@/api/session';
import { visibleNav } from '@/app/nav.registry';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { NavItem, useGroupedNav } from './Sidebar';

/** MobileShell bottom bar (S-00 AC7): first 4 mobile-flagged entries + "More" sheet with everything. */
export function MobileBottomNav({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const session = useSession();
  const all = visibleNav(session);
  const flagged = all.filter((n) => n.mobile);
  const primary = (flagged.length ? flagged : all).slice(0, 4);
  const groups = useGroupedNav();
  return (
    <>
      <nav data-testid="bottom-nav" aria-label="Bottom navigation"
        className="app-chrome glass fixed inset-x-0 bottom-0 z-40 border-t border-line/70 pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {primary.map((n) => {
            const Icon = n.icon ?? Circle;
            return (
              <NavLink key={n.id} to={n.path} end={n.path === '/dashboard'}
                className={({ isActive }) => cn('flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors', isActive ? 'text-brand' : 'text-muted')}>
                {({ isActive }) => (
                  <>
                    <span className={cn('grid h-8 w-12 place-items-center rounded-full transition-colors', isActive && 'bg-brand-soft')}><Icon className="size-5" /></span>
                    <span className="max-w-[72px] truncate">{n.label}</span>
                  </>
                )}
              </NavLink>
            );
          })}
          {Array.from({ length: Math.max(0, 4 - primary.length) }).map((_, i) => <span key={i} />)}
          <button type="button" onClick={() => onOpenChange(true)} className="flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold text-muted">
            <span className="grid h-8 w-12 place-items-center rounded-full"><LayoutGrid className="size-5" /></span>
            More
          </button>
        </div>
      </nav>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent side="bottom" title="All screens">
          <div className="max-h-[60vh] space-y-4 overflow-y-auto pb-2">
            {groups.map((g) => (
              <div key={g.id}>
                <div className="eyebrow mb-1 px-3">{g.label}</div>
                {g.items.map((n) => <NavItem key={n.id} entry={n} onNavigate={() => onOpenChange(false)} />)}
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

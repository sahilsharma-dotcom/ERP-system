import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useSession } from '@/api/session';
import { listShellSlots } from '@/app/shell.registry';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { MobileBottomNav } from './MobileBottomNav';
import { useIsMobile } from './useIsMobile';
import { matchRoute } from '@/app/routes.registry';
import { theme } from '@/theme/theme.config';

/**
 * The app chrome. Desktop: sidebar + glass top bar. Below 768px (S-00 AC7) it becomes the
 * MobileShell: no sidebar in the DOM, a bottom navigation bar and a "More" sheet.
 */
export function AppShell() {
  const mobile = useIsMobile();
  const session = useSession();
  const loc = useLocation();
  const [drawer, setDrawer] = useState(false);
  useEffect(() => setDrawer(false), [loc.pathname]);

  useEffect(() => {
    const r = matchRoute(loc.pathname);
    const plant = session ? theme.plants[session.plant].shortName : '';
    document.title = [r?.title, plant, 'Pashupati ERP'].filter(Boolean).join(' · ');
  }, [loc.pathname, session]);

  const floating = listShellSlots('floating');
  return (
    <div className="app-backdrop flex min-h-dvh" data-shell={mobile ? 'mobile' : 'desktop'}>
      {!mobile && <Sidebar />}
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar mobile={mobile} />
        <main key={session?.plant} className={`mx-auto w-full max-w-[1480px] flex-1 px-4 pt-5 md:px-8 md:pt-7 ${mobile ? 'pb-28' : 'pb-12'}`}>
          <Outlet />
        </main>
      </div>
      {mobile && <MobileBottomNav open={drawer} onOpenChange={setDrawer} />}
      {floating.map((s) => <s.component key={s.id} />)}
    </div>
  );
}

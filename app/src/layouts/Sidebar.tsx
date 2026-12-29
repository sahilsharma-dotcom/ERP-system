import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronsDownUp, ChevronsUpDown } from 'lucide-react';
import { useSession } from '@/api/session';
import { BrandLogo } from '@/components/BrandLogo';
import { theme } from '@/theme/theme.config';
import { roleName } from '@/app/roles';
import { NavGroupSection } from './nav/NavGroupSection';
import { useNavGroups } from './nav/useNavGroups';
import { navSections } from '@/app/nav.registry';
import { FindScreen, NoScreensMatch } from './nav/FindScreen';

export { NavItem } from './nav/NavGroupSection';

/** Expand all / Collapse all controls above the groups. */
function GroupControls({ onExpand, onCollapse }: { onExpand: () => void; onCollapse: () => void }) {
  const btn = 'flex items-center gap-1 rounded-md px-1.5 py-1 text-[11.5px] font-medium text-muted transition-colors hover:bg-canvas hover:text-ink-2';
  return (
    <div className="flex items-center justify-end gap-0.5 px-1">
      <button type="button" className={btn} onClick={onExpand}><ChevronsUpDown aria-hidden className="size-3.5" />Expand all</button>
      <button type="button" className={btn} onClick={onCollapse}><ChevronsDownUp aria-hidden className="size-3.5" />Collapse all</button>
    </div>
  );
}

/** The sidebar's group list: the find box, Overview links, then one expandable section per group. */
export function SidebarNav() {
  const [query, setQuery] = useState('');
  const navigate = useNavigate();
  const { groups, searching, toggle, expandAll, collapseAll } = useNavGroups(query);
  const openFirstMatch = () => {
    const first = groups.flatMap((g) => navSections(g.id, g.items).flatMap((s) => s.items))[0];
    if (!searching || !first) return;
    setQuery('');
    navigate(first.path);
  };
  return (
    <nav aria-label="Main" className="scrollbar-thin flex-1 space-y-3 overflow-y-auto px-3 pb-6 pt-1">
      <FindScreen value={query} onChange={setQuery} onSubmit={openFirstMatch} />
      {!searching && <GroupControls onExpand={expandAll} onCollapse={collapseAll} />}
      {searching && !groups.length && <NoScreensMatch />}
      {groups.map((g) => <NavGroupSection key={g.id} group={g} onToggle={() => toggle(g.id)} />)}
    </nav>
  );
}

export function Sidebar() {
  const session = useSession();
  const plant = session ? theme.plants[session.plant] : null;
  return (
    <aside data-testid="sidebar" className="app-chrome sticky top-0 hidden h-dvh w-[264px] shrink-0 flex-col border-r border-line bg-surface/90 backdrop-blur md:flex">
      <div className="flex h-16 items-center px-5">
        <BrandLogo size={34} withWordmark sub={plant?.shortName} />
      </div>
      <SidebarNav />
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

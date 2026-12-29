import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { useSession } from '@/api/session';
import { useDataVersion } from '@/api/useApi';
import { NAV_GROUPS, NAV_GROUP_ICONS, activeNavEntry, visibleNav, type NavEntry, type NavGroup } from '@/app/nav.registry';
import { updateUiPrefs, useUiPrefs } from '../uiPrefs';

export interface NavGroupView {
  id: NavGroup;
  label: string;
  icon: LucideIcon;
  /** Entries the session may see, in sidebar order (never empty). */
  items: NavEntry[];
  /** Overview has no header and is always open. */
  collapsible: boolean;
  open: boolean;
  /** Holds the current screen. */
  active: boolean;
}

/**
 * The sidebar's groups for the current session and URL, with open/closed state.
 * Open = the Role's remembered set, plus the active route's group (unless the user just closed it here).
 * While `query` holds text (the "Find a screen" box), only matching links show, their groups are open and the
 * rest are hidden; the remembered layout is neither read nor changed until the query is cleared.
 */
export function useNavGroups(query = '') {
  const session = useSession();
  useDataVersion();
  const { pathname } = useLocation();
  const role = session?.role;
  const { openGroups } = useUiPrefs(role);
  // The pathname at which the user closed the active group; navigating elsewhere re-opens it.
  const [dismissedAt, setDismissedAt] = useState<string | null>(null);

  const all = visibleNav(session);
  const activeGroup = activeNavEntry(all, pathname)?.group;
  const q = query.trim().toLowerCase();
  const searching = q.length > 0;
  const items = searching ? all.filter((n) => n.label.toLowerCase().includes(q)) : all;
  const isOpen = (g: NavGroup) =>
    searching || g === 'overview' || openGroups.includes(g) || (g === activeGroup && dismissedAt !== pathname);

  const groups: NavGroupView[] = NAV_GROUPS.map((g) => ({
    ...g,
    icon: NAV_GROUP_ICONS[g.id],
    items: items.filter((i) => i.group === g.id),
    collapsible: g.id !== 'overview',
    open: isOpen(g.id),
    active: g.id === activeGroup,
  })).filter((g) => g.items.length);

  const toggle = (g: NavGroup) => {
    if (g === 'overview' || searching) return;
    if (isOpen(g)) {
      updateUiPrefs(role, (p) => ({ openGroups: p.openGroups.filter((x) => x !== g) }));
      if (g === activeGroup) setDismissedAt(pathname);
    } else {
      updateUiPrefs(role, (p) => ({ openGroups: [...p.openGroups, g] }));
      if (g === activeGroup) setDismissedAt(null);
    }
  };
  const expandAll = () => {
    updateUiPrefs(role, { openGroups: groups.filter((g) => g.collapsible).map((g) => g.id) });
    setDismissedAt(null);
  };
  /** Closes everything except the current screen's group. */
  const collapseAll = () => {
    updateUiPrefs(role, { openGroups: [] });
    setDismissedAt(null);
  };

  return { groups, activeGroup, searching, toggle, expandAll, collapseAll };
}

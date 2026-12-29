import {
  BadgeCheck, BarChart3, Boxes, Database, Factory, FlaskConical, Landmark, LayoutDashboard, ShoppingCart, Truck, Warehouse,
  type LucideIcon,
} from 'lucide-react';
import { createRegistry } from '@/lib/registry';
import { canAccess, matchRoute } from './routes.registry';
import type { Session } from '@/types';

export type NavGroup =
  | 'overview' | 'gate' | 'procurement' | 'production' | 'quality' | 'inventory' | 'sales' | 'approvals'
  | 'masters' | 'reports' | 'accounts';

export const NAV_GROUPS: { id: NavGroup; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'gate', label: 'Gate & Weighbridge' },
  { id: 'procurement', label: 'Procurement' },
  { id: 'production', label: 'Production' },
  { id: 'quality', label: 'Quality' },
  { id: 'inventory', label: 'Inventory' },
  { id: 'sales', label: 'Sales & Dispatch' },
  { id: 'approvals', label: 'Approvals' },
  { id: 'accounts', label: 'Accounts' },
  { id: 'reports', label: 'Reports' },
  { id: 'masters', label: 'Masters' },
];

/** Icon on each group's sidebar header (and on its rail button). */
export const NAV_GROUP_ICONS: Record<NavGroup, LucideIcon> = {
  overview: LayoutDashboard,
  gate: Warehouse,
  procurement: ShoppingCart,
  production: Factory,
  quality: FlaskConical,
  inventory: Boxes,
  sales: Truck,
  approvals: BadgeCheck,
  accounts: Landmark,
  reports: BarChart3,
  masters: Database,
};

export interface NavEntry {
  id: string;
  /** Must match a registered route path; visibility follows that route's roles/plants. */
  path: string;
  label: string;
  group: NavGroup;
  icon?: LucideIcon;
  order?: number;
  /** Show in the mobile bottom bar (first 4 visible win). */
  mobile?: boolean;
  /** Optional badge count, re-evaluated whenever data changes. */
  badge?: () => number | Promise<number>;
  /** Optional sub-section label: a quiet heading inside the open group, not another folding level. */
  section?: string;
}

/** Sub-section order per group. Sections not listed follow in first-appearance order. */
export const NAV_SECTIONS: Partial<Record<NavGroup, readonly string[]>> = {
  accounts: ['Entry', 'Books', 'GST', 'Setup'],
};

/** A group's entries split by sub-section: unsectioned entries first (label undefined), then each section in order. */
export function navSections(group: NavGroup, entries: NavEntry[]): { label?: string; items: NavEntry[] }[] {
  const order = NAV_SECTIONS[group] ?? [];
  const rank = (s: string | undefined) => {
    if (s === undefined) return -1;
    const i = order.indexOf(s);
    return i < 0 ? order.length : i;
  };
  const labels = [...new Set(entries.map((e) => e.section))].sort((a, b) => rank(a) - rank(b));
  return labels.map((label) => ({ label, items: entries.filter((e) => e.section === label) }));
}

const reg = createRegistry<NavEntry>('nav');

export const registerNav = (n: NavEntry): NavEntry => reg.register(n);
export const listNav = (): NavEntry[] => reg.list();
/** Test-only. */
export const __unregisterNav = (id: string) => reg.unregister(id);

/** Nav entries the session may see, sorted by group then order. */
export function visibleNav(session: Session | null): NavEntry[] {
  const gi = (g: NavGroup) => NAV_GROUPS.findIndex((x) => x.id === g);
  return listNav()
    .filter((n) => {
      const r = matchRoute(n.path);
      return !!r && canAccess(r, session);
    })
    .sort((a, b) => gi(a.group) - gi(b.group) || (a.order ?? 50) - (b.order ?? 50) || a.label.localeCompare(b.label));
}

/** The entry the current URL belongs to: an exact path match, else the longest path prefix. */
export function activeNavEntry(entries: NavEntry[], pathname: string): NavEntry | undefined {
  let best: NavEntry | undefined;
  for (const n of entries) {
    const hit = pathname === n.path || pathname.startsWith(n.path.replace(/\/$/, '') + '/');
    if (hit && (!best || n.path.length > best.path.length)) best = n;
  }
  return best;
}

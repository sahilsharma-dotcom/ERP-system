import type { ComponentType } from 'react';
import { createRegistry } from '@/lib/registry';
import type { PlantCode, RoleCode, Session } from '@/types';

export interface RouteEntry {
  id: string;
  /** React Router path, e.g. '/procurement/receipts/:id'. */
  path: string;
  element: ComponentType;
  /** Roles allowed. 'ALL' = every role. */
  roles: RoleCode[] | 'ALL';
  /** Plants where the screen exists. Omit = both. */
  plants?: PlantCode[];
  title: string;
  /** Render without the app chrome (print previews). */
  bare?: boolean;
}

const reg = createRegistry<RouteEntry>('route');

export const registerRoute = (r: RouteEntry): RouteEntry => reg.register(r);
export const listRoutes = (): RouteEntry[] => reg.list();
export const getRoute = (id: string) => reg.get(id);
/** Test-only. */
export const __unregisterRoute = (id: string) => reg.unregister(id);

export function canAccess(route: Pick<RouteEntry, 'roles' | 'plants'>, session: Session | null): boolean {
  if (!session) return false;
  if (route.plants && !route.plants.includes(session.plant)) return false;
  return route.roles === 'ALL' || route.roles.includes(session.role);
}

/** Find the registered route whose pattern matches a concrete pathname. */
export function matchRoute(pathname: string): RouteEntry | undefined {
  const clean = pathname.split('?')[0].replace(/\/+$/, '') || '/';
  return listRoutes().find((r) => {
    const re = new RegExp(`^${r.path.replace(/\/+$/, '').replace(/:[^/]+/g, '[^/]+')}$`);
    return re.test(clean);
  });
}

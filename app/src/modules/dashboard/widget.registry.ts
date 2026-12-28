import type { ComponentType } from 'react';
import { createRegistry } from '@/lib/registry';
import type { PlantCode, RoleCode, Session } from '@/types';

/**
 * Dashboard layout areas:
 * - `kpi`  the top tile row (full width)
 * - `main` the left 2/3 column (charts, tables)
 * - `side` the right 1/3 column (attention panels)
 * - `wide` full-width rows under the columns
 */
export type WidgetArea = 'kpi' | 'main' | 'side' | 'wide';

export interface WidgetEntry {
  id: string;
  area: WidgetArea;
  component: ComponentType;
  order?: number;
  plants?: PlantCode[];
  roles?: RoleCode[];
}

const reg = createRegistry<WidgetEntry>('widget');

export const registerWidget = (w: WidgetEntry): WidgetEntry => reg.register(w);
export const listWidgets = (): WidgetEntry[] => reg.list();
/** Test-only. */
export const __unregisterWidget = (id: string) => reg.unregister(id);

export function widgetsFor(area: WidgetArea, session: Session | null): WidgetEntry[] {
  return listWidgets()
    .filter((w) => w.area === area)
    .filter((w) => !session || ((!w.plants || w.plants.includes(session.plant)) && (!w.roles || w.roles.includes(session.role))))
    .sort((a, b) => (a.order ?? 50) - (b.order ?? 50));
}

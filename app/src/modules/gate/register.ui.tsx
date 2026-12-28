// Owned by the gate lane: routes and nav for S-80 … S-83. Auto-loaded by src/app/bootstrap.ts.
import { ClipboardList, DoorOpen, RotateCcw } from 'lucide-react';
import { registerRoute } from '@/app/routes.registry';
import { registerNav } from '@/app/nav.registry';
import type { RoleCode } from '@/types';
import { gateApi } from './api';
import { GateDashboardPage } from './pages/GateDashboardPage';
import { MarkOutPage } from './pages/MarkOutPage';
import { ReturnablesPage } from './pages/ReturnablesPage';
import { NewReturnablePage } from './pages/NewReturnablePage';
import { ReturnableDetailPage } from './pages/ReturnableDetailPage';
import { GateRegisterPage } from './pages/GateRegisterPage';
import { GatePassPrintPage } from './pages/GatePassPrintPage';

const DASH: RoleCode[] = ['GS', 'PH', 'SK'];
const OUT: RoleCode[] = ['GS', 'PH', 'SK'];
const RT_VIEW: RoleCode[] = ['GS', 'SK', 'PH', 'SS'];
const RT_NEW: RoleCode[] = ['SK', 'PH', 'SS'];
const REG: RoleCode[] = ['PH', 'SK', 'GS'];

registerRoute({ id: 'gate.dashboard', path: '/gate', element: GateDashboardPage, roles: DASH, title: 'Gate dashboard' });
registerRoute({ id: 'gate.out', path: '/gate/out/:id', element: MarkOutPage, roles: OUT, title: 'Mark OUT' });
registerRoute({ id: 'gate.returnableNew', path: '/gate/returnable/new', element: NewReturnablePage, roles: RT_NEW, title: 'New returnable pass' });
registerRoute({ id: 'gate.returnables', path: '/gate/returnable', element: ReturnablesPage, roles: RT_VIEW, title: 'Returnable passes' });
registerRoute({ id: 'gate.returnable', path: '/gate/returnable/:id', element: ReturnableDetailPage, roles: RT_VIEW, title: 'Returnable pass' });
registerRoute({ id: 'gate.register', path: '/gate/register', element: GateRegisterPage, roles: REG, title: 'Gate pass register' });
registerRoute({ id: 'gate.passPrint', path: '/gate/passes/:id/print', element: GatePassPrintPage, roles: [...new Set([...OUT, ...RT_VIEW])], title: 'Gate pass (print)', bare: true });

registerNav({ id: 'gate.nav.dashboard', path: '/gate', label: 'Gate dashboard', group: 'gate', icon: DoorOpen, order: 10, mobile: true,
  badge: async () => (await gateApi.summary()).inside });
registerNav({ id: 'gate.nav.returnables', path: '/gate/returnable', label: 'Returnable passes', group: 'gate', icon: RotateCcw, order: 40,
  badge: async () => (await gateApi.summary()).overdueReturnable });
registerNav({ id: 'gate.nav.register', path: '/gate/register', label: 'Gate pass register', group: 'gate', icon: ClipboardList, order: 50 });

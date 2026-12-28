// Dashboard module registrations. Auto-loaded by src/app/bootstrap.ts.
// S-50..S-55 add widgets with registerWidget in register.widgets.tsx (dashboard lane).
import { LayoutDashboard } from 'lucide-react';
import { registerRoute } from '@/app/routes.registry';
import { registerNav } from '@/app/nav.registry';
import { DashboardPage } from './DashboardPage';

registerRoute({ id: 'dashboard', path: '/dashboard', element: DashboardPage, roles: 'ALL', title: 'Dashboard' });
registerNav({ id: 'dashboard', path: '/dashboard', label: 'Dashboard', group: 'overview', icon: LayoutDashboard, order: 0, mobile: true });

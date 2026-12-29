// Automations module UI (ticket 16): route, nav, top-bar alerts bell, sweep ticker, dashboard flag.
import { Workflow } from 'lucide-react';
import { registerRoute } from '@/app/routes.registry';
import { registerNav } from '@/app/nav.registry';
import { registerShellSlot } from '@/app/shell.registry';
import { registerWidget } from '@/modules/dashboard/widget.registry';
import { AutomationsPage } from './pages/AutomationsPage';
import { AlertsBell } from './components/AlertsBell';
import { AutomationsTicker } from './components/AutomationsTicker';
import { OverdueApprovalsPanel } from './components/OverdueApprovalsPanel';

// Story 74: every user may read the log; only the Plant Head changes switches (enforced in the service).
registerRoute({ id: 'automations', path: '/automations', element: AutomationsPage, roles: 'ALL', title: 'Automations' });
registerNav({ id: 'automations', path: '/automations', label: 'Automations', group: 'approvals', icon: Workflow, order: 90 });
registerShellSlot({ id: 'automations.alerts', slot: 'topbar-actions', component: AlertsBell });
registerShellSlot({ id: 'automations.ticker', slot: 'floating', component: AutomationsTicker });
registerWidget({ id: 'automations.overdueApprovals', area: 'side', component: OverdueApprovalsPanel, order: 5, roles: ['PH'] });

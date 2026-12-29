// Accounts lane: cost centres and the cost-centre summary (Maharishi parity ticket 04).
import { PieChart, Waypoints } from 'lucide-react';
import { registerRoute } from '@/app/routes.registry';
import { registerNav } from '@/app/nav.registry';
import { ACCOUNTS_ROLES } from './service';
import { CostCentreSummaryPage, CostCentresPage } from './pages/CostCentrePages';

registerRoute({ id: 'accounts.costCentres', path: '/accounts/cost-centres', element: CostCentresPage, roles: ACCOUNTS_ROLES, title: 'Cost centres' });
registerRoute({ id: 'accounts.costCentreSummary', path: '/accounts/cost-centres/summary', element: CostCentreSummaryPage, roles: ACCOUNTS_ROLES, title: 'Cost-centre summary' });

registerNav({ id: 'accounts.costCentres', path: '/accounts/cost-centres', label: 'Cost centres', group: 'accounts', section: 'Books', icon: Waypoints, order: 40 });
registerNav({ id: 'accounts.costCentreSummary', path: '/accounts/cost-centres/summary', label: 'Cost-centre summary', group: 'accounts', section: 'Books', icon: PieChart, order: 45 });

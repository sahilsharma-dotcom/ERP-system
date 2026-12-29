// My Next Tasks module UI (ticket 21): home-screen widgets.
import { registerWidget } from '@/modules/dashboard/widget.registry';
import { MyNextTasksPanel } from './components/MyNextTasksPanel';
import { MorningSummaryPanel } from './components/MorningSummaryPanel';

registerWidget({ id: 'tasks.myNextTasks', area: 'main', component: MyNextTasksPanel, order: 0, roles: ['AC', 'WB'] });
registerWidget({ id: 'tasks.morningSummary', area: 'side', component: MorningSummaryPanel, order: 1, roles: ['PH'] });

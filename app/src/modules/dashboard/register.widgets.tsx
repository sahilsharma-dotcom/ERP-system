// Plant Head dashboard widgets (S-50 … S-55). Auto-loaded by src/app/bootstrap.ts.
import { registerWidget } from './widget.registry';
import { KpiWidget } from './widgets/KpiWidget';
import { ChainWidget } from './widgets/ChainWidget';
import { TrendWidget } from './widgets/TrendWidget';
import { LinesWidget } from './widgets/LinesWidget';
import { DowntimeWidget } from './widgets/DowntimeWidget';
import { ApprovalsPanel, DispatchPanel, LowStockPanel, QcPanel, TrucksPanel } from './widgets/Panels';

registerWidget({ id: 'dashboard.kpis', area: 'kpi', component: KpiWidget, order: 10, roles: ['PH'] });
registerWidget({ id: 'dashboard.chain', area: 'main', component: ChainWidget, order: 10, roles: ['PH'] });
registerWidget({ id: 'dashboard.trend', area: 'main', component: TrendWidget, order: 20, roles: ['PH'] });
registerWidget({ id: 'dashboard.downtime', area: 'main', component: DowntimeWidget, order: 30, roles: ['PH', 'SS'] });
registerWidget({ id: 'dashboard.lines', area: 'wide', component: LinesWidget, order: 10, roles: ['PH', 'SS'] });

registerWidget({ id: 'dashboard.panel.approvals', area: 'side', component: ApprovalsPanel, order: 10, roles: ['PH'] });
registerWidget({ id: 'dashboard.panel.trucks', area: 'side', component: TrucksPanel, order: 20, roles: ['PH', 'GS', 'WB', 'PO'] });
registerWidget({ id: 'dashboard.panel.lowstock', area: 'side', component: LowStockPanel, order: 30, roles: ['PH', 'SK', 'PO'] });
registerWidget({ id: 'dashboard.panel.qc', area: 'side', component: QcPanel, order: 40, roles: ['PH', 'QC'] });
registerWidget({ id: 'dashboard.panel.dispatch', area: 'side', component: DispatchPanel, order: 50, roles: ['PH', 'SD'] });

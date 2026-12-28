// Reports lane: routes + nav (S-A0 … S-A3).
import { BarChart3, ReceiptIndianRupee, ShoppingCart, TimerOff } from 'lucide-react';
import { registerRoute } from '@/app/routes.registry';
import { registerNav } from '@/app/nav.registry';
import { REPORT_ROLES } from './service';
import { YieldReportPage } from './pages/YieldReportPage';
import { PurchaseRegisterPage } from './pages/PurchaseRegisterPage';
import { SalesRegisterPage } from './pages/SalesRegisterPage';
import { DowntimeReportPage } from './pages/DowntimeReportPage';

registerRoute({ id: 'reports.yield', path: '/reports/yield', element: YieldReportPage, roles: [...REPORT_ROLES.yield], title: 'Yield report' });
registerRoute({ id: 'reports.purchases', path: '/reports/purchases', element: PurchaseRegisterPage, roles: [...REPORT_ROLES.purchases], title: 'Purchase register' });
registerRoute({ id: 'reports.sales', path: '/reports/sales', element: SalesRegisterPage, roles: [...REPORT_ROLES.sales], title: 'Sales register' });
registerRoute({ id: 'reports.downtime', path: '/reports/downtime', element: DowntimeReportPage, roles: [...REPORT_ROLES.downtime], title: 'Downtime report' });

registerNav({ id: 'reports.yield', path: '/reports/yield', label: 'Yield report', group: 'reports', icon: BarChart3, order: 10 });
registerNav({ id: 'reports.purchases', path: '/reports/purchases', label: 'Purchase register', group: 'reports', icon: ShoppingCart, order: 20 });
registerNav({ id: 'reports.sales', path: '/reports/sales', label: 'Sales register', group: 'reports', icon: ReceiptIndianRupee, order: 30 });
registerNav({ id: 'reports.downtime', path: '/reports/downtime', label: 'Downtime report', group: 'reports', icon: TimerOff, order: 40 });

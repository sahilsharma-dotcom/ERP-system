// Sales fulfilment (S-73..S-76): dispatch, invoices, scrap sales, GATE_PASS approval type, gate.out hook, seeds, dashboard tile.
import { Receipt, Recycle, Truck } from 'lucide-react';
import { registerRoute } from '@/app/routes.registry';
import { registerNav } from '@/app/nav.registry';
import { registerWidget } from '@/modules/dashboard/widget.registry';
import './fulfil.seed';
import { salesApi } from './api';
import { registerGatePassApprovalType } from './gatePass.approval';
import { registerFulfilmentEvents } from './fulfil.events';
import { DispatchesPage } from './DispatchesPage';
import { DispatchNewPage } from './DispatchNewPage';
import { DispatchPage } from './DispatchPage';
import { InvoicesPage } from './InvoicesPage';
import { InvoicePage } from './InvoicePage';
import { InvoicePrintPage } from './InvoicePrintPage';
import { ScrapSalesPage } from './ScrapSalesPage';
import { ScrapSalePage } from './ScrapSalePage';
import { ScrapRevenueTile } from './components/ScrapRevenueTile';

registerGatePassApprovalType();
registerFulfilmentEvents();

const DISPATCH = ['SD', 'PH', 'WB'] as const;
const SALES = ['SD', 'PH'] as const;
const SCRAP = ['SK', 'SD', 'PH'] as const;

registerRoute({ id: 'sales.dispatches', path: '/sales/dispatches', element: DispatchesPage, roles: [...DISPATCH], title: 'Dispatch' });
/** Alias used by the dashboard's "Dispatches due today" panel (S-54). */
registerRoute({ id: 'sales.dispatchAlias', path: '/sales/dispatch', element: DispatchesPage, roles: [...DISPATCH], title: 'Dispatch' });
registerRoute({ id: 'sales.dispatchNew', path: '/sales/dispatches/new', element: DispatchNewPage, roles: [...DISPATCH], title: 'New dispatch' });
registerRoute({ id: 'sales.dispatch', path: '/sales/dispatches/:id', element: DispatchPage, roles: [...DISPATCH, 'GS'], title: 'Dispatch note' });
registerRoute({ id: 'sales.invoices', path: '/sales/invoices', element: InvoicesPage, roles: [...SALES], title: 'Invoices' });
registerRoute({ id: 'sales.invoicePrint', path: '/sales/invoices/:id/print', element: InvoicePrintPage, roles: [...SALES, 'SK', 'GS'], title: 'Invoice (print)', bare: true });
registerRoute({ id: 'sales.invoice', path: '/sales/invoices/:id', element: InvoicePage, roles: [...SALES, 'SK', 'AC'], title: 'Invoice' });
registerRoute({ id: 'sales.scrapSales', path: '/sales/scrap-sales', element: ScrapSalesPage, roles: [...SCRAP], title: 'Scrap sales' });
registerRoute({ id: 'sales.scrapSale', path: '/sales/scrap-sales/:id', element: ScrapSalePage, roles: [...SCRAP, 'GS'], title: 'Scrap sale' });

registerNav({ id: 'sales.dispatches', path: '/sales/dispatches', label: 'Dispatch', group: 'sales', icon: Truck, order: 30,
  badge: () => salesApi.dispatchesDueToday() });
registerNav({ id: 'sales.invoices', path: '/sales/invoices', label: 'Invoices', group: 'sales', icon: Receipt, order: 40,
  /** Dispatches still waiting for a tax invoice. */
  badge: () => salesApi.dispatches({ invoiced: false }).then((l) => l.length) });
registerNav({ id: 'sales.scrapSales', path: '/sales/scrap-sales', label: 'Scrap sales', group: 'inventory', icon: Recycle, order: 60 });

registerWidget({ id: 'sales.scrapRevenueMTD', area: 'kpi', component: ScrapRevenueTile, order: 80, roles: ['PH', 'SK', 'SD'] });

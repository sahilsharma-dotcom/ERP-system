// Packaging lane: routes, nav and the PLM dashboard widget (S-60..S-64, S-31).
import { ClipboardList, Factory, FlaskConical, PackageCheck, ShoppingCart, Truck, Warehouse } from 'lucide-react';
import { registerRoute } from '@/app/routes.registry';
import { registerNav } from '@/app/nav.registry';
import { registerWidget } from '@/modules/dashboard/widget.registry';
import { packagingApi } from './api';
import { PackagingFlowWidget, PackagingOverviewPage } from './pages/PackagingOverviewPage';
import { PurchasingPage } from './pages/PurchasingPage';
import { PoViewPage } from './pages/PoViewPage';
import { GateInPoPage } from './pages/GateInPoPage';
import { ReceiveGoodsPage } from './pages/ReceiveGoodsPage';
import { ProductionOrdersPage } from './pages/ProductionOrdersPage';
import { ProductionOrderPage } from './pages/ProductionOrderPage';
import { FgGodownPage } from './pages/FgGodownPage';
import { RmQcPage } from './pages/RmQcPage';

const PLM = ['PLM'] as const;
const plants = [...PLM];

registerRoute({ id: 'packaging.overview', path: '/packaging', element: PackagingOverviewPage, roles: 'ALL', plants, title: 'Laminators overview' });
registerRoute({ id: 'packaging.orders', path: '/packaging/orders', element: ProductionOrdersPage, roles: ['PH', 'SS', 'SD', 'SK'], plants, title: 'Production orders' });
registerRoute({ id: 'packaging.order', path: '/packaging/orders/:id', element: ProductionOrderPage, roles: ['PH', 'SS', 'SD', 'SK'], plants, title: 'Production order' });
registerRoute({ id: 'packaging.fg', path: '/packaging/fg-godown', element: FgGodownPage, roles: ['PH', 'SK', 'SD', 'SS'], plants, title: 'FG Godown' });
registerRoute({ id: 'purchasing.home', path: '/purchasing', element: PurchasingPage, roles: ['PO', 'PH', 'SK'], plants, title: 'Purchasing' });
registerRoute({ id: 'purchasing.po', path: '/purchasing/po/:id', element: PoViewPage, roles: ['PO', 'PH', 'SK', 'GS'], plants, title: 'Purchase order' });
registerRoute({ id: 'purchasing.gateIn', path: '/purchasing/gate-in', element: GateInPoPage, roles: ['GS', 'PH'], plants, title: 'Gate in · against PO' });
registerRoute({ id: 'purchasing.receive', path: '/purchasing/receive', element: ReceiveGoodsPage, roles: ['SK', 'PH'], plants, title: 'Receive goods' });
registerRoute({ id: 'packaging.rmQc', path: '/quality/rm-checks', element: RmQcPage, roles: ['QC', 'PH'], title: 'Raw material QC' });

registerNav({ id: 'packaging.overview', path: '/packaging', label: 'Laminators', group: 'overview', icon: Factory, order: 20 });
registerNav({ id: 'packaging.orders', path: '/packaging/orders', label: 'Production orders', group: 'production', icon: ClipboardList, order: 5 });
registerNav({ id: 'purchasing.home', path: '/purchasing', label: 'Purchasing', group: 'procurement', icon: ShoppingCart, order: 10 });
registerNav({ id: 'purchasing.gateIn', path: '/purchasing/gate-in', label: 'Truck in (PO)', group: 'gate', icon: Truck, order: 15, mobile: true });
registerNav({ id: 'purchasing.receive', path: '/purchasing/receive', label: 'Receive goods', group: 'procurement', icon: PackageCheck, order: 20 });
registerNav({ id: 'packaging.fg', path: '/packaging/fg-godown', label: 'FG Godown', group: 'inventory', icon: Warehouse, order: 40 });
registerNav({ id: 'packaging.rmQc', path: '/quality/rm-checks', label: 'Raw material QC', group: 'quality', icon: FlaskConical, order: 20, badge: () => packagingApi.rmQcPendingCount() });

registerWidget({ id: 'packaging.flow', area: 'wide', component: PackagingFlowWidget, order: 5, plants });

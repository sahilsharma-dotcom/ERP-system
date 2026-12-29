// Owned by the procurement lane: routes, nav, seeds and the SCRAP_RATE approval type. Auto-loaded by src/app/bootstrap.ts.
import { ClipboardList, Scale, Truck, Users } from 'lucide-react';
import { registerRoute } from '@/app/routes.registry';
import { registerNav } from '@/app/nav.registry';
import { registerSeed } from '@/data/seed.registry';
import { registerApprovalType } from '@/modules/approvals/approval.registry';
import { buildDealers, buildReceipts } from './seed';
import { buildDemoPaymentHold } from './demoHold.seed';
import { SCRAP_RATE, onApproveScrapRate, onRejectScrapRate } from './service';
import { ScrapRateApprovalDetail } from './components/ScrapRateApprovalDetail';
import { GateInwardHome } from './pages/GateInwardHome';
import { TruckInPage } from './pages/TruckInPage';
import { WeighbridgePage } from './pages/WeighbridgePage';
import { WeighSlipPage } from './pages/WeighSlipPage';
import { ReceiptsPage } from './pages/ReceiptsPage';
import { ReceiptDetailPage } from './pages/ReceiptDetailPage';
import { DealersPage } from './pages/DealersPage';
import { DealerDetailPage } from './pages/DealerDetailPage';
import { BillViewPage, GrnViewPage, PoViewPage } from './pages/DocumentViews';
import { procurementApi } from './api';
import { gateInwardApi } from './api';
import { PROCUREMENT_ROLES, GATE_IN_ROLES, WEIGHBRIDGE_ROLES, DOC_ROLES } from './roles';

registerSeed({ id: 'procurement.dealers', fixture: 'procurement', order: 10, build: buildDealers });
registerSeed({ id: 'procurement.receipts', fixture: 'procurement', order: 20, build: buildReceipts });

registerApprovalType({
  type: SCRAP_RATE,
  title: 'Scrap rate',
  tabLabel: 'Scrap rates',
  renderDetail: (item, ctx) => <ScrapRateApprovalDetail item={item} readOnly={ctx.readOnly} setFinalValues={ctx.setFinalValues} />,
  onApprove: onApproveScrapRate,
  onReject: onRejectScrapRate,
});

const PLX = ['PLX' as const];
registerRoute({ id: 'procurement.gateInward', path: '/gate/inward', element: GateInwardHome, roles: GATE_IN_ROLES, plants: PLX, title: 'Scrap trucks · Gate' });
registerRoute({ id: 'procurement.truckIn', path: '/gate/truck-in', element: TruckInPage, roles: GATE_IN_ROLES, plants: PLX, title: 'Truck IN' });
registerRoute({ id: 'procurement.weighbridge', path: '/gate/weighbridge', element: WeighbridgePage, roles: WEIGHBRIDGE_ROLES, plants: PLX, title: 'Weighbridge' });
registerRoute({ id: 'procurement.weighSlip', path: '/gate/weigh-slip/:id', element: WeighSlipPage, roles: [...WEIGHBRIDGE_ROLES, 'PO', 'GS'], plants: PLX, title: 'Weigh slip' });
registerRoute({ id: 'procurement.receipts', path: '/procurement/receipts', element: ReceiptsPage, roles: PROCUREMENT_ROLES, plants: PLX, title: 'Scrap receipts' });
registerRoute({ id: 'procurement.receipt', path: '/procurement/receipts/:id', element: ReceiptDetailPage, roles: [...PROCUREMENT_ROLES, 'AC'], plants: PLX, title: 'Scrap receipt' });
registerRoute({ id: 'procurement.dealers', path: '/procurement/dealers', element: DealersPage, roles: PROCUREMENT_ROLES, plants: PLX, title: 'Scrap dealers' });
registerRoute({ id: 'procurement.dealer', path: '/procurement/dealers/:id', element: DealerDetailPage, roles: PROCUREMENT_ROLES, plants: PLX, title: 'Dealer' });
registerRoute({ id: 'procurement.po', path: '/procurement/po/:id', element: PoViewPage, roles: DOC_ROLES, plants: PLX, title: 'Purchase order' });
registerRoute({ id: 'procurement.grn', path: '/procurement/grn/:id', element: GrnViewPage, roles: DOC_ROLES, plants: PLX, title: 'GRN' });
registerRoute({ id: 'procurement.bill', path: '/procurement/bills/:id', element: BillViewPage, roles: [...DOC_ROLES, 'AC'], plants: PLX, title: 'Purchase bill' });

registerNav({ id: 'procurement.nav.gateInward', path: '/gate/inward', label: 'Scrap truck IN', group: 'gate', icon: Truck, order: 20, mobile: true,
  badge: async () => (await gateInwardApi.insideScrap()).length });
registerNav({ id: 'procurement.nav.weighbridge', path: '/gate/weighbridge', label: 'Weighbridge', group: 'gate', icon: Scale, order: 30,
  badge: async () => { const q = await procurementApi.weighbridgeQueue(); return q.awaitingGross.length + q.awaitingTare.length; } });
registerNav({ id: 'procurement.nav.receipts', path: '/procurement/receipts', label: 'Scrap receipts', group: 'procurement', icon: ClipboardList, order: 10,
  badge: async () => (await procurementApi.summary()).stuck });
registerNav({ id: 'procurement.nav.dealers', path: '/procurement/dealers', label: 'Scrap dealers', group: 'procurement', icon: Users, order: 20 });
registerSeed({ id: 'procurement.demoPaymentHold', fixture: 'demo', order: 100, build: buildDemoPaymentHold });

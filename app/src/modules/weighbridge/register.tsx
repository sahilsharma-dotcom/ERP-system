// Owned by the weighbridge module: routes and nav for the Weighbridge register. Auto-loaded by src/app/bootstrap.ts.
import { BookOpenCheck } from 'lucide-react';
import { registerRoute } from '@/app/routes.registry';
import { registerNav } from '@/app/nav.registry';
import { weighbridgeApi } from './api';
import { WEIGH_ROLES } from './service';
import { WeighbridgeRegisterPage } from './pages/WeighbridgeRegisterPage';
import { WeighSlipPrintPage } from './pages/WeighSlipPrintPage';

registerRoute({ id: 'weighbridge.register', path: '/weighbridge', element: WeighbridgeRegisterPage, roles: WEIGH_ROLES, title: 'Weighbridge register' });
registerRoute({ id: 'weighbridge.slipPrint', path: '/weighbridge/slips/:id/print', element: WeighSlipPrintPage, roles: WEIGH_ROLES, title: 'Weigh slip (print)', bare: true });

registerNav({ id: 'weighbridge.nav.register', path: '/weighbridge', label: 'Weighbridge register', group: 'gate', icon: BookOpenCheck, order: 35,
  badge: async () => (await weighbridgeApi.openSlips()).length });

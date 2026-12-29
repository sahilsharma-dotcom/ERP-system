// Owned by the weighbridge module (ticket 15): the Plant Head's weighbridge summary. Auto-loaded by src/app/bootstrap.ts.
import { BarChart3 } from 'lucide-react';
import { registerRoute } from '@/app/routes.registry';
import { registerNav } from '@/app/nav.registry';
import type { RoleCode } from '@/types';
import { WeighbridgeSummaryPage } from './pages/WeighbridgeSummaryPage';

const SUMMARY_ROLES: RoleCode[] = ['PH'];

registerRoute({ id: 'weighbridge.summary', path: '/weighbridge/summary', element: WeighbridgeSummaryPage, roles: SUMMARY_ROLES, title: 'Weighbridge summary' });
registerNav({ id: 'weighbridge.nav.summary', path: '/weighbridge/summary', label: 'Weighbridge summary', group: 'gate', icon: BarChart3, order: 36 });

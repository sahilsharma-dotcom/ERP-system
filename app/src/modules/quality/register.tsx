// Quality lane: routes + nav (S-30). S-31 (raw-material QC) will add its own tab later.
import { ShieldCheck } from 'lucide-react';
import { registerRoute } from '@/app/routes.registry';
import { registerNav } from '@/app/nav.registry';
import { LotDetailPage } from '@/modules/production/pages/LotDetailPage';
import { qualityApi } from './api';
import { QcQueuePage } from './pages/QcQueuePage';

registerRoute({ id: 'quality.queue', path: '/quality/queue', element: QcQueuePage, roles: ['QC', 'PH'], title: 'QC queue' });
// Alias used by inventory ledger links; same screen as /production/lots/:id.
registerRoute({ id: 'quality.lot', path: '/quality/lots/:id', element: LotDetailPage, roles: ['PH', 'QC', 'SK', 'SS', 'SD'], title: 'Lot' });
registerNav({ id: 'quality.queue', path: '/quality/queue', label: 'QC queue', group: 'quality', icon: ShieldCheck, order: 10, mobile: true, badge: () => qualityApi.pendingCount() });

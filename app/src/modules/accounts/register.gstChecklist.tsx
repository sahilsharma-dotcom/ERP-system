// Accounts lane: Month-end GST checklist (Maharishi parity ticket 22).
import { ListChecks } from 'lucide-react';
import { registerRoute } from '@/app/routes.registry';
import { registerNav } from '@/app/nav.registry';
import { ACCOUNTS_ROLES } from './service';
import { GstChecklistPage } from './pages/GstChecklistPage';

registerRoute({ id: 'accounts.gstChecklist', path: '/accounts/gst-checklist', element: GstChecklistPage, roles: ACCOUNTS_ROLES, title: 'Month-end GST checklist' });
registerNav({ id: 'accounts.gstChecklist', path: '/accounts/gst-checklist', label: 'GST checklist', group: 'accounts', section: 'GST', icon: ListChecks, order: 65 });

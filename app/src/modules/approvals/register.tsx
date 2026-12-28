// Approvals lane: routes + nav (S-90 / S-91). Approval TYPES are registered by their own features.
import { History, Inbox } from 'lucide-react';
import { registerRoute } from '@/app/routes.registry';
import { registerNav } from '@/app/nav.registry';
import { approvalsUiApi } from './api';
import { ApprovalsInboxPage } from './ApprovalsInboxPage';
import { ApprovalHistoryPage } from './ApprovalHistoryPage';

// Every role may open the inbox: non-PH roles see only their own requests, read-only (AC5).
registerRoute({ id: 'approvals.inbox', path: '/approvals', element: ApprovalsInboxPage, roles: 'ALL', title: 'Approvals' });
registerRoute({ id: 'approvals.history', path: '/approvals/history', element: ApprovalHistoryPage, roles: 'ALL', title: 'Approval history' });

registerNav({ id: 'approvals.inbox', path: '/approvals', label: 'Approvals inbox', group: 'approvals', icon: Inbox, order: 10, badge: () => approvalsUiApi.pendingCount() });
registerNav({ id: 'approvals.history', path: '/approvals/history', label: 'Approval history', group: 'approvals', icon: History, order: 20 });

// Accounts lane: recurring vouchers (Maharishi parity ticket 18): the drafting rule, routes and nav.
import { Repeat } from 'lucide-react';
import { registerRoute } from '@/app/routes.registry';
import { registerNav } from '@/app/nav.registry';
import { registerAutomationRule } from '@/modules/automations/rule.registry';
import { ACCOUNTS_ROLES } from './service';
import { recurringRule } from './recurring.rule';
import { buildRecurringDemo } from './recurring.seed';
import { registerSeed } from '@/data/seed.registry';
import { RecurringVouchersPage } from './pages/RecurringVouchersPage';

registerAutomationRule(recurringRule);
registerSeed({ id: 'accounts.recurringDemo', fixture: 'demo', order: 15, build: buildRecurringDemo });

registerRoute({ id: 'accounts.recurring', path: '/accounts/recurring', element: RecurringVouchersPage, roles: ACCOUNTS_ROLES, title: 'Recurring vouchers' });

registerNav({ id: 'accounts.recurring', path: '/accounts/recurring', label: 'Recurring vouchers', group: 'accounts', section: 'Entry', icon: Repeat, order: 25 });

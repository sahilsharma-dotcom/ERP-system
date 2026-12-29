// Accounts lane: routes + nav (Maharishi parity ticket 01). Both plants; data is per plant.
import { BookOpenText, BookUser, FileText } from 'lucide-react';
import { registerRoute } from '@/app/routes.registry';
import { registerNav } from '@/app/nav.registry';
import { ACCOUNTS_ROLES } from './service';
import { ChartOfAccountsPage } from './pages/ChartOfAccountsPage';
import { AccountStatementPage } from './pages/AccountStatementPage';
import { JournalVoucherPage } from './pages/JournalVoucherPage';
import { VoucherViewPage, VouchersPage } from './pages/VoucherPages';

registerRoute({ id: 'accounts.chart', path: '/accounts', element: ChartOfAccountsPage, roles: ACCOUNTS_ROLES, title: 'Chart of accounts' });
registerRoute({ id: 'accounts.statement', path: '/accounts/statement', element: AccountStatementPage, roles: ACCOUNTS_ROLES, title: 'Account statement' });
registerRoute({ id: 'accounts.statementOf', path: '/accounts/statement/:accountId', element: AccountStatementPage, roles: ACCOUNTS_ROLES, title: 'Account statement' });
registerRoute({ id: 'accounts.vouchers', path: '/accounts/vouchers', element: VouchersPage, roles: ACCOUNTS_ROLES, title: 'Vouchers' });
registerRoute({ id: 'accounts.journalNew', path: '/accounts/journal/new', element: JournalVoucherPage, roles: ACCOUNTS_ROLES, title: 'Journal voucher' });
registerRoute({ id: 'accounts.voucher', path: '/accounts/vouchers/:id', element: VoucherViewPage, roles: ACCOUNTS_ROLES, title: 'Voucher' });

registerNav({ id: 'accounts.chart', path: '/accounts', label: 'Chart of accounts', group: 'accounts', section: 'Books', icon: BookUser, order: 10 });
registerNav({ id: 'accounts.vouchers', path: '/accounts/vouchers', label: 'Vouchers', group: 'accounts', section: 'Entry', icon: FileText, order: 20 });
registerNav({ id: 'accounts.statement', path: '/accounts/statement', label: 'Account statement', group: 'accounts', section: 'Books', icon: BookOpenText, order: 30 });

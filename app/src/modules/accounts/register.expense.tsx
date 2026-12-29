// Accounts lane: Direct expense voucher (Maharishi parity ticket 02).
import { ReceiptText } from 'lucide-react';
import { registerRoute } from '@/app/routes.registry';
import { registerNav } from '@/app/nav.registry';
import { ACCOUNTS_ROLES } from './service';
import { ExpenseVoucherPage } from './pages/ExpenseVoucherPage';

registerRoute({ id: 'accounts.expenseNew', path: '/accounts/expense/new', element: ExpenseVoucherPage, roles: ACCOUNTS_ROLES, title: 'Direct expense' });
registerRoute({ id: 'accounts.expenseEdit', path: '/accounts/expense/:id', element: ExpenseVoucherPage, roles: ACCOUNTS_ROLES, title: 'Direct expense' });

registerNav({ id: 'accounts.expense', path: '/accounts/expense/new', label: 'Direct expense', group: 'accounts', section: 'Entry', icon: ReceiptText, order: 15 });

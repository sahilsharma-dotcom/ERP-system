// Accounts lane: Expense voucher approval (Maharishi parity ticket 03).
import { Settings2 } from 'lucide-react';
import { registerApprovalType } from '@/modules/approvals/approval.registry';
import { registerRoute } from '@/app/routes.registry';
import { registerNav } from '@/app/nav.registry';
import { ACCOUNTS_ROLES } from './service';
import { EXPENSE_VOUCHER } from './expense.approval.service';
import { onApproveExpense, onRejectExpense } from './expense.approval.handlers';
import { ExpenseApprovalDetail } from './components/ExpenseApprovalDetail';
import { AccountsSettingsPage } from './pages/AccountsSettingsPage';

registerApprovalType({
  type: EXPENSE_VOUCHER,
  title: 'Expense voucher',
  tabLabel: 'Expenses',
  renderDetail: (item, ctx) => <ExpenseApprovalDetail item={item} readOnly={ctx.readOnly} setFinalValues={ctx.setFinalValues} />,
  onApprove: onApproveExpense,
  onReject: onRejectExpense,
});

registerRoute({ id: 'accounts.settings', path: '/accounts/settings', element: AccountsSettingsPage, roles: ACCOUNTS_ROLES, title: 'Accounts settings' });
registerNav({ id: 'accounts.settings', path: '/accounts/settings', label: 'Accounts settings', group: 'accounts', icon: Settings2, order: 90 });

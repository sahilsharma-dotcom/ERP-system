// Accounts lane: Expense voucher approval (Maharishi parity ticket 03).
import { Settings2 } from 'lucide-react';
import { registerApprovalType } from '@/modules/approvals/approval.registry';
import { registerRoute } from '@/app/routes.registry';
import { registerNav } from '@/app/nav.registry';
import { ACCOUNTS_ROLES } from './service';
import { applyApprovedRates, EXPENSE_VOUCHER, onRejectExpense } from './expense.approval.service';
import { postExpense } from './expense.service';
import { ExpenseApprovalDetail } from './components/ExpenseApprovalDetail';
import { AccountsSettingsPage } from './pages/AccountsSettingsPage';

registerApprovalType({
  type: EXPENSE_VOUCHER,
  title: 'Expense voucher',
  tabLabel: 'Expenses',
  renderDetail: (item, ctx) => <ExpenseApprovalDetail item={item} readOnly={ctx.readOnly} setFinalValues={ctx.setFinalValues} />,
  // Both run INSIDE the approvals transaction: a throw rolls back the decision and every voucher/posting write together.
  onApprove: (item, ctx) => {
    applyApprovedRates(item.refId, ctx.finalValues);
    postExpense(item.refId, { approved: true });
  },
  onReject: onRejectExpense,
});

registerRoute({ id: 'accounts.settings', path: '/accounts/settings', element: AccountsSettingsPage, roles: ACCOUNTS_ROLES, title: 'Accounts settings' });
registerNav({ id: 'accounts.settings', path: '/accounts/settings', label: 'Accounts settings', group: 'accounts', section: 'Setup', icon: Settings2, order: 90 });

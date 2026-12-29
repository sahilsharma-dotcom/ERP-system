// Accounts lane: Payment run (Maharishi parity ticket 17).
import { CalendarClock } from 'lucide-react';
import { registerApprovalType } from '@/modules/approvals/approval.registry';
import { registerRoute } from '@/app/routes.registry';
import { registerNav } from '@/app/nav.registry';
import { ACCOUNTS_ROLES } from './service';
import { onApprovePaymentRun, onRejectPaymentRun, PAYMENT_RUN } from './paymentRun.service';
import { PaymentRunApprovalDetail } from './components/PaymentRunApprovalDetail';
import { PaymentRunPage } from './pages/PaymentRunPage';

registerApprovalType({
  type: PAYMENT_RUN,
  title: 'Payment run',
  tabLabel: 'Payment runs',
  renderDetail: (item) => <PaymentRunApprovalDetail item={item} />,
  onApprove: (item) => onApprovePaymentRun(item),
  onReject: (item, reason) => onRejectPaymentRun(item, reason),
});

registerRoute({ id: 'accounts.paymentRun', path: '/accounts/payment-run', element: PaymentRunPage, roles: ACCOUNTS_ROLES, title: 'Payment run' });
registerNav({ id: 'accounts.paymentRun', path: '/accounts/payment-run', label: 'Payment run', group: 'accounts', section: 'Entry', icon: CalendarClock, order: 22 });

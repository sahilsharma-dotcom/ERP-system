// Accounts lane: Payment voucher against bills (Maharishi parity ticket 08).
import { registerRoute } from '@/app/routes.registry';
import { ACCOUNTS_ROLES } from './service';
import { PaymentVoucherPage } from './pages/PaymentVoucherPage';

registerRoute({ id: 'accounts.paymentNew', path: '/accounts/payments/new', element: PaymentVoucherPage, roles: ACCOUNTS_ROLES, title: 'Payment voucher' });

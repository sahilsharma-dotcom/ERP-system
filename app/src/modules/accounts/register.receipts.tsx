// Accounts lane: Receipt vouchers (Maharishi parity ticket 07).
import { HandCoins } from 'lucide-react';
import { registerRoute } from '@/app/routes.registry';
import { registerNav } from '@/app/nav.registry';
import { ACCOUNTS_ROLES } from './service';
import { ReceiptVoucherPage } from './pages/ReceiptVoucherPage';

registerRoute({ id: 'accounts.receiptNew', path: '/accounts/receipts/new', element: ReceiptVoucherPage, roles: ACCOUNTS_ROLES, title: 'Receipt voucher' });
registerNav({ id: 'accounts.receiptNew', path: '/accounts/receipts/new', label: 'Receipt voucher', group: 'accounts', section: 'Entry', icon: HandCoins, order: 25 });

// Owned by the sales lane: registerRoute / registerNav / registerSeed / registerWidget / registerApprovalType calls. Auto-loaded by src/app/bootstrap.ts.
import { ClipboardList, FileText, Tag, Users } from 'lucide-react';
import { registerRoute } from '@/app/routes.registry';
import { registerNav } from '@/app/nav.registry';
import './seed';
import { salesApi } from './api';
import { registerSalesDiscountType } from './orders.approval';
import { CustomersPage } from './CustomersPage';
import { PriceListPage } from './PriceListPage';
import { QuotesPage } from './QuotesPage';
import { QuotePage } from './QuotePage';
import { QuotePrintPage } from './QuotePrintPage';
import { OrdersPage } from './OrdersPage';
import { OrderPage } from './OrderPage';

registerSalesDiscountType();

const SALES = ['SD', 'PH'] as const;
const roles = [...SALES];

registerRoute({ id: 'sales.customers', path: '/sales/customers', element: CustomersPage, roles, title: 'Customers' });
registerRoute({ id: 'sales.priceList', path: '/sales/price-list', element: PriceListPage, roles, title: 'Price list' });
registerRoute({ id: 'sales.quotes', path: '/sales/quotes', element: QuotesPage, roles, title: 'Quotations' });
registerRoute({ id: 'sales.quotePrint', path: '/sales/quotes/:id/print', element: QuotePrintPage, roles, title: 'Quotation (print)', bare: true });
registerRoute({ id: 'sales.quote', path: '/sales/quotes/:id', element: QuotePage, roles, title: 'Quotation' });
registerRoute({ id: 'sales.orders', path: '/sales/orders', element: OrdersPage, roles, title: 'Sales orders' });
registerRoute({ id: 'sales.order', path: '/sales/orders/:id', element: OrderPage, roles, title: 'Sales order' });

registerNav({ id: 'sales.quotes', path: '/sales/quotes', label: 'Quotations', group: 'sales', icon: FileText, order: 10 });
registerNav({ id: 'sales.orders', path: '/sales/orders', label: 'Sales orders', group: 'sales', icon: ClipboardList, order: 20,
  /** Orders sent back by the Plant Head (rejected discount) waiting for Sales to revise. */
  badge: () => salesApi.orders({ status: 'DRAFT' }).then((l) => l.filter((s) => s.rejectionReason).length) });
registerNav({ id: 'sales.customers', path: '/sales/customers', label: 'Customers', group: 'masters', icon: Users, order: 30 });
registerNav({ id: 'sales.priceList', path: '/sales/price-list', label: 'Price list', group: 'masters', icon: Tag, order: 31 });

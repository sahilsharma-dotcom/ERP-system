// Accounts lane: Day Book, GST input register and RCM register (Maharishi parity ticket 09).
import { BookOpen, Receipt, Scale } from 'lucide-react';
import { registerRoute } from '@/app/routes.registry';
import { registerNav } from '@/app/nav.registry';
import { ACCOUNTS_ROLES } from './service';
import { DayBookPage, GstInputRegisterPage, RcmRegisterPage } from './pages/RegisterPages';

registerRoute({ id: 'accounts.dayBook', path: '/accounts/day-book', element: DayBookPage, roles: ACCOUNTS_ROLES, title: 'Day Book' });
registerRoute({ id: 'accounts.gstInput', path: '/accounts/gst-input', element: GstInputRegisterPage, roles: ACCOUNTS_ROLES, title: 'GST input register' });
registerRoute({ id: 'accounts.rcm', path: '/accounts/rcm', element: RcmRegisterPage, roles: ACCOUNTS_ROLES, title: 'RCM register' });

registerNav({ id: 'accounts.dayBook', path: '/accounts/day-book', label: 'Day Book', group: 'accounts', section: 'Books', icon: BookOpen, order: 40 });
registerNav({ id: 'accounts.gstInput', path: '/accounts/gst-input', label: 'GST input register', group: 'accounts', section: 'GST', icon: Receipt, order: 50 });
registerNav({ id: 'accounts.rcm', path: '/accounts/rcm', label: 'RCM register', group: 'accounts', section: 'GST', icon: Scale, order: 60 });

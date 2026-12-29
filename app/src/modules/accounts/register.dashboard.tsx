// Accounts card on the Plant Head's dashboard (ticket 10, story 49).
import { registerWidget } from '@/modules/dashboard/widget.registry';
import { AccountsCard } from './components/AccountsCard';

registerWidget({ id: 'accounts.balances', area: 'side', component: AccountsCard, order: 60, roles: ['PH'] });

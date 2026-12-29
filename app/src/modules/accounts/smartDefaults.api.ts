// Smart defaults and the mistake catcher (ticket 19). Spread into `api.accounts`.
import { apiCall } from '@/api/client';
import * as s from './smartDefaults.service';

export const smartDefaultsApi = {
  /** Defaults from the party's last posted voucher, its usual amount and its GSTIN/address states. */
  expenseHints: (partyId: string) => apiCall(() => s.expenseHints(partyId)),
  /** Mistake catcher warnings (amount 10× usual, Bill Date future/old, GSTIN state ≠ address). Never blocking. */
  expenseWarnings: (q: { partyId: string; billDate?: string; net: number }) => apiCall(() => s.expenseWarnings(q)),
};

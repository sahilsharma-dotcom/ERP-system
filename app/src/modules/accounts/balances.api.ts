// Party balances for the dashboard Accounts card (ticket 10). Spread into `api.accounts`.
import { apiCall } from '@/api/client';
import type { PlantCode } from '@/types';
import * as b from './balances.service';

export const balancesApi = {
  /** Top 10 (or `limit`) creditor and debtor balances, largest first, each linking to its statement. */
  partyBalances: (opts?: { limit?: number }) => apiCall(() => b.partyBalances(opts)),
  /** Debit and credit totals of a plant's books (default: the active plant). */
  trialBalance: (plant?: PlantCode) => apiCall(() => b.trialBalance(plant)),
};

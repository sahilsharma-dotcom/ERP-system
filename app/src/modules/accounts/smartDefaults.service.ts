/** Smart defaults and the mistake catcher (ticket 19): the party's history, read from the store. Rules live in smartDefaults.logic. */
import { ValidationError } from '@/lib/errors';
import { today } from '@/lib/time';
import { getDb } from '@/store/db';
import { activePlant, requireRole } from '@/store/session';
import { ACCOUNTS_ROLES, listAccounts } from './service';
import { listCostCentres } from './costCentre.service';
import { mistakeWarnings, partyHistory, smartDefaults, usualNet, type MistakeWarning, type SmartDefaults } from './smartDefaults.logic';

export interface ExpenseHints {
  /** From the party's most recent posted voucher. Undefined = no history: the expense account's defaults apply. */
  defaults?: SmartDefaults;
  /** Posted vouchers the party has. */
  historyCount: number;
  /** Median net of the party's recent posted vouchers. */
  usualNet?: number;
  gstin?: string;
  /** State of the party's billing address, for the GSTIN check. */
  addressStateCode?: string;
}

/** What the Direct expense screen needs when a party is picked: defaults and the inputs of the mistake catcher. */
export function expenseHints(partyId: string): ExpenseHints {
  requireRole(...ACCOUNTS_ROLES);
  const plant = activePlant();
  const p = getDb().parties[partyId];
  if (!p || p.plant !== plant) throw new ValidationError('Pick the party the bill is from', { field: 'partyId' });
  const history = partyHistory(Object.values(getDb().vouchers ?? {}).filter((v) => v.plant === plant), partyId);
  const defaults = smartDefaults(history, {
    accounts: new Set(listAccounts().map((a) => a.id)),
    costCentres: new Set(listCostCentres().map((c) => c.id)),
  });
  const h: ExpenseHints = { defaults, historyCount: history.length, usualNet: usualNet(history), gstin: p.gstin, addressStateCode: p.billingAddress?.stateCode };
  for (const k of Object.keys(h) as (keyof ExpenseHints)[]) if (h[k] === undefined) delete h[k];
  return h;
}

/** The mistake catcher's warnings for a voucher being keyed. Warnings never block saving. */
export function expenseWarnings(q: { partyId: string; billDate?: string; net: number }): MistakeWarning[] {
  const h = expenseHints(q.partyId);
  return mistakeWarnings({ net: q.net, billDate: q.billDate, today: today(), usualNet: h.usualNet, gstin: h.gstin, addressStateCode: h.addressStateCode });
}

/**
 * `bill.paymentHold` automation rule (ticket 17): on `bill.created`, a bill beyond the tolerance from its GRN value
 * gets a PAYMENT_HOLD approval. Runs inside the bill's transaction through the automations engine, so it is logged,
 * can be switched off, and a failure never blocks the bill.
 */
import { formatINR, formatNumber } from '@/lib/format';
import { getDb } from '@/store/db';
import { createApproval } from '@/modules/approvals/service';
import { onEvent, type AutomationRule } from '@/modules/automations/rule.registry';
import {
  billDifference, DEFAULT_BILL_GRN_TOLERANCE_PCT, holdPayload, PAYMENT_HOLD, PAYMENT_HOLD_REF, PAYMENT_HOLD_RULE,
} from './paymentHold';

export const paymentHoldRule: AutomationRule = {
  id: PAYMENT_HOLD_RULE,
  title: 'Payment hold on bill vs GRN',
  description: 'Puts a new Purchase bill on payment hold when its amount differs from the GRN value by more than the set %. The Plant Head approves the difference before it can be paid.',
  settings: [{ key: 'pct', label: 'Hold above', unit: '%', default: DEFAULT_BILL_GRN_TOLERANCE_PCT, min: 0 }],
  plants: ['PLX'],
  trigger: onEvent('bill.created', (ctx, { billId }) => {
    const b = getDb().bills[billId];
    if (!b || b.plant !== ctx.plant) return;
    const tol = ctx.setting('pct');
    const d = billDifference(b, tol);
    if (!d.beyond) return;
    const sign = d.diff > 0 ? '+' : '';
    ctx.fire({
      key: `paymentHold:${b.id}`,
      message: `Put ${b.billNo} on payment hold: billed ${formatINR(b.taxable)} vs GRN ${formatINR(b.grnAmount)} (${sign}${formatNumber(d.diffPct, 2)}%, tolerance ${formatNumber(tol, 2)}%)`,
      subjectType: 'BILL', subjectId: b.id, subjectNo: b.billNo,
      act: () => void createApproval({
        type: PAYMENT_HOLD, refType: PAYMENT_HOLD_REF, refId: b.id, refNo: b.billNo, title: 'Payment hold',
        keyValue: d.diff, keyValueKind: 'INR', payload: holdPayload(b, tol),
      }),
    });
  }),
};

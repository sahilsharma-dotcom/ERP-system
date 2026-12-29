/**
 * Automation rule (ticket 18, story 76): each sweep drafts every due, not-yet-drafted period of every
 * active recurring voucher as an Open Direct expense and notifies the Accountant. Keyed
 * `recurring:<definition>:<YYYY-MM>`; the definition's `drafts` map also guards (it survives Fresh start,
 * the automation log doesn't).
 */
import { istDate } from '@/lib/time';
import { newId } from '@/store/db';
import type { AutomationRule } from '@/modules/automations/rule.registry';
import { draftRecurring, listRecurring } from './recurring.service';
import { periodLabel, periodsDue } from './recurring.logic';

export const RECURRING_RULE = 'accounts.recurring';

export const recurringRule: AutomationRule = {
  id: RECURRING_RULE,
  title: 'Recurring vouchers',
  description: 'Drafts recurring vouchers (rent, electricity, security contract) as Open on their due date and tells the Accountant to check and post them.',
  trigger: {
    kind: 'schedule',
    describe: 'Every sweep, on each due date',
    run(ctx) {
      const today = istDate(ctx.now);
      for (const r of listRecurring(ctx.plant)) {
        if (r.status !== 'ACTIVE') continue;
        for (const { period, due } of periodsDue(r, today)) {
          if (r.drafts[period]) continue;
          const voucherId = newId('vch');
          const label = `${r.name} for ${periodLabel(period)}`;
          ctx.fire({
            key: `recurring:${r.id}:${period}`,
            message: `Drafted ${label} as an Open voucher`,
            subjectType: 'RECURRING_VOUCHER', subjectId: r.id, subjectNo: r.name,
            act: () => void draftRecurring(r.id, period, due, voucherId),
            notify: {
              to: 'AC', title: 'Recurring voucher drafted', link: `/accounts/expense/${voucherId}`,
              body: `${label} is drafted as Open. Enter the Bill No, check it and post.`,
            },
          });
        }
      }
    },
  },
};

/**
 * Automation rules of ticket 21: payment due alerts (story 77) and the morning summary (stories 82, 83).
 */
import { formatINR } from '@/lib/format';
import { istDate, istMinutes } from '@/lib/time';
import type { AutomationRule } from '@/modules/automations/rule.registry';
import { dueText, summaryBody } from './logic';
import {
  buildMorningSummary, DEFAULT_DAYS_AHEAD, duePayables, MORNING_SUMMARY_RULE, PAYMENT_DUE_RULE, saveMorningSummary,
} from './service';

/** One alert per payable (bill or Direct expense) per bucket: `paymentDue:<id>:soon`, then `paymentDue:<id>:overdue`. */
export const paymentDueRule: AutomationRule = {
  id: PAYMENT_DUE_RULE,
  title: 'Payment due alerts',
  description: 'Tells the Accountant about unpaid bills and expense vouchers due in the next few days, and again once one is overdue.',
  settings: [{ key: 'daysAhead', label: 'Alert before due date', unit: 'days', default: DEFAULT_DAYS_AHEAD, min: 0 }],
  trigger: {
    kind: 'schedule',
    describe: 'Every sweep',
    run(ctx) {
      const today = istDate(ctx.now);
      for (const d of duePayables(ctx.plant, today, ctx.setting('daysAhead'))) {
        const overdue = d.bucket === 'OVERDUE';
        const when = dueText(d.dueDate, today);
        ctx.fire({
          key: `paymentDue:${d.id}:${overdue ? 'overdue' : 'soon'}`,
          message: `Alerted the Accountant: ${d.no} for ${d.partyName} ${when.toLowerCase()}`,
          subjectType: d.kind === 'DE' ? 'VOUCHER' : 'BILL', subjectId: d.id, subjectNo: d.no,
          notify: {
            to: 'AC', title: overdue ? 'Payment overdue' : 'Payment due soon', link: d.link,
            body: `${d.no} · ${d.partyName}: ${formatINR(d.balance)} ${when.toLowerCase()}.`,
          },
        });
      }
    },
  },
};

/** Once per day per plant, at or after the set hour (IST). */
export const morningSummaryRule: AutomationRule = {
  id: MORNING_SUMMARY_RULE,
  title: 'Morning summary',
  description: 'Each morning sends the Plant Head yesterday\'s trucks and net MT, expenses booked, payments due today and approvals waiting.',
  settings: [{ key: 'hour', label: 'Send at', unit: 'hour (IST)', default: 8, min: 0 }],
  trigger: {
    kind: 'schedule',
    describe: 'Daily at 08:00',
    run(ctx) {
      if (istMinutes(ctx.now) < ctx.setting('hour') * 60) return;
      const s = buildMorningSummary(ctx.plant, ctx.now);
      ctx.fire({
        key: `morning:${s.date}`,
        message: `Sent the Plant Head the morning summary for ${s.date}`,
        subjectType: 'MORNING_SUMMARY', subjectId: s.date,
        act: () => saveMorningSummary(s),
        notify: { to: 'PH', title: 'Morning summary', body: summaryBody(s), link: '/dashboard', outbox: true },
      });
    },
  },
};

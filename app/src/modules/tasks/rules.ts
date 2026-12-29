/**
 * Automation rules of ticket 21: payment due alerts (story 77) and the morning summary (stories 82, 83).
 */
import { formatINR } from '@/lib/format';
import { istDate, istMinutes } from '@/lib/time';
import type { AutomationRule } from '@/modules/automations/rule.registry';
import { dueText, summaryBody } from './logic';
import {
  billLink, buildMorningSummary, DEFAULT_DAYS_AHEAD, dueBills, MORNING_SUMMARY_RULE, PAYMENT_DUE_RULE, saveMorningSummary,
} from './service';

/** One alert per bill per bucket: `paymentDue:<bill>:soon`, then `paymentDue:<bill>:overdue`. */
export const paymentDueRule: AutomationRule = {
  id: PAYMENT_DUE_RULE,
  title: 'Payment due alerts',
  description: 'Tells the Accountant about unpaid bills due in the next few days, and again once a bill is overdue.',
  settings: [{ key: 'daysAhead', label: 'Alert before due date', unit: 'days', default: DEFAULT_DAYS_AHEAD, min: 0 }],
  trigger: {
    kind: 'schedule',
    describe: 'Every sweep',
    run(ctx) {
      const today = istDate(ctx.now);
      for (const d of dueBills(ctx.plant, today, ctx.setting('daysAhead'))) {
        const overdue = d.bucket === 'OVERDUE';
        const when = dueText(d.bill.dueDate, today);
        ctx.fire({
          key: `paymentDue:${d.bill.id}:${overdue ? 'overdue' : 'soon'}`,
          message: `Alerted the Accountant: ${d.bill.billNo} for ${d.dealerName} ${when.toLowerCase()}`,
          subjectType: 'BILL', subjectId: d.bill.id, subjectNo: d.bill.billNo,
          notify: {
            to: 'AC', title: overdue ? 'Payment overdue' : 'Payment due soon', link: billLink(d.bill.id),
            body: `${d.bill.billNo} · ${d.dealerName}: ${formatINR(d.balance)} ${when.toLowerCase()}.`,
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

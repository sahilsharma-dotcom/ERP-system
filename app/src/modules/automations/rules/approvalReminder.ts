/**
 * First rule (ticket 16, story 75): approvals pending longer than `reminderHours` remind the
 * Plant Head (bell + outbox); those pending longer than `overdueHours` are flagged overdue.
 */
import { pendingForPlant } from '@/modules/approvals/service';
import { formatDuration, minutesBetween } from '@/lib/time';
import type { AutomationRule } from '../rule.registry';
import type { ApprovalItem, PlantCode } from '@/types';

export const APPROVAL_REMINDER = 'approval.reminder';

const label = (a: ApprovalItem) => `${a.title}${a.refNo ? ` ${a.refNo}` : ''}`;

/** Pending approvals older than `hours` at `now`. */
export const pendingOlderThan = (plant: PlantCode, now: Date, hours: number): ApprovalItem[] =>
  pendingForPlant(plant).filter((a) => minutesBetween(a.raisedAt, now) >= hours * 60);

export const approvalReminderRule: AutomationRule = {
  id: APPROVAL_REMINDER,
  title: 'Approval reminders',
  description: 'Reminds the Plant Head about approvals waiting too long, and flags very old ones as overdue on the dashboard.',
  settings: [
    { key: 'reminderHours', label: 'Remind after', unit: 'hours', default: 4, min: 1 },
    { key: 'overdueHours', label: 'Overdue after', unit: 'hours', default: 24, min: 1 },
  ],
  trigger: {
    kind: 'schedule',
    describe: 'Every sweep',
    run(ctx) {
      const remindH = ctx.setting('reminderHours');
      const overdueH = ctx.setting('overdueHours');
      for (const a of pendingOlderThan(ctx.plant, ctx.now, remindH)) {
        const waited = formatDuration(minutesBetween(a.raisedAt, ctx.now));
        ctx.fire({
          key: `reminder:${a.id}:${remindH}h`,
          message: `Reminded the Plant Head: ${label(a)} waiting ${waited}`,
          subjectType: 'APPROVAL', subjectId: a.id, subjectNo: a.refNo,
          notify: {
            to: 'PH', title: 'Approval waiting', outbox: true, link: '/approvals',
            body: `Reminder: ${label(a)} has been waiting for your approval for ${waited}.`,
          },
        });
      }
      for (const a of pendingOlderThan(ctx.plant, ctx.now, overdueH)) {
        ctx.fire({
          key: `overdue:${a.id}:${overdueH}h`,
          message: `Flagged overdue on the dashboard: ${label(a)} pending over ${overdueH} h`,
          subjectType: 'APPROVAL', subjectId: a.id, subjectNo: a.refNo,
        });
      }
    },
  },
};

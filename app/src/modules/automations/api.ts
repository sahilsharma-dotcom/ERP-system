/**
 * `api.automations` (ticket 16). Tests pass `now` explicitly; screens omit it.
 */
import { apiCall } from '@/api/client';
import { now as clockNow } from '@/lib/time';
import { activePlant } from '@/store/session';
import * as svc from './service';
import { APPROVAL_REMINDER, pendingOlderThan } from './rules/approvalReminder';
import type { ApprovalItem } from '@/types';

export type { RuleView, RulePatch, SweepResult, LogFilter } from './service';

export const automationsApi = {
  /** Every rule for the active plant: switch, settings, last run, fire count. */
  rules: () => apiCall(() => svc.listRules()),
  /** Switch a rule on/off and/or change its settings (Plant Head). */
  updateRule: (id: string, patch: svc.RulePatch) => apiCall(() => svc.updateRule(id, patch)),
  /** The idempotent sweep ("Run automations now", login, every minute). */
  run: (now?: Date) => apiCall(() => svc.run(now ?? clockNow())),
  /** Automation log, newest first. */
  log: (f?: svc.LogFilter) => apiCall(() => svc.listLog(f)),
  /** Mocked WhatsApp outbox, newest first. */
  outbox: () => apiCall(() => svc.listOutbox()),
  /** Bell alerts for the current role. */
  alerts: () => apiCall(() => svc.listAlerts()),
  markAlertsRead: (now?: Date) => apiCall(() => svc.markAlertsRead(now ?? clockNow())),
  /** Pending approvals past the overdue threshold (empty when the reminder rule is off). */
  overdueApprovals: (now?: Date) =>
    apiCall((): ApprovalItem[] => {
      if (!svc.isRuleEnabled(APPROVAL_REMINDER)) return [];
      return pendingOlderThan(activePlant(), now ?? clockNow(), svc.ruleSetting(APPROVAL_REMINDER, 'overdueHours'));
    }),
};

// My Next Tasks module (ticket 21): automation rules and hold types. Auto-loaded by src/app/bootstrap.ts.
import { registerAutomationRule } from '@/modules/automations/rule.registry';
import { WEIGHT_HOLD } from '@/modules/sales/weightHold.service';
import { morningSummaryRule, paymentDueRule } from './rules';
import { registerHoldType } from './task.registry';

registerAutomationRule(paymentDueRule);
registerAutomationRule(morningSummaryRule);

// Weight hold (ticket 14): the Weighbridge Operator re-weighs or waits for the Plant Head; the task opens the Dispatch.
registerHoldType({
  approvalType: WEIGHT_HOLD, roles: ['WB'],
  link: (a) => {
    const dispatchId = (a.payload as { dispatchId?: string } | undefined)?.dispatchId;
    return dispatchId ? `/sales/dispatches/${dispatchId}` : `/approvals?id=${a.id}`;
  },
});

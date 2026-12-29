// My Next Tasks module (ticket 21): automation rules. Hold types are registered by their owners. Auto-loaded by src/app/bootstrap.ts.
import { registerAutomationRule } from '@/modules/automations/rule.registry';
import { morningSummaryRule, paymentDueRule } from './rules';

registerAutomationRule(paymentDueRule);
registerAutomationRule(morningSummaryRule);

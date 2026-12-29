// Owned by the weighbridge module (ticket 20): weigh slip auto-link and unusual tare alert rules.
import { registerAutomationRule } from '@/modules/automations/rule.registry';
import { autoLinkRule, unusualTareRule } from './rules';

registerAutomationRule(autoLinkRule);
registerAutomationRule(unusualTareRule);

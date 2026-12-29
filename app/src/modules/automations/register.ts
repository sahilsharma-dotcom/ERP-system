// Automations module (ticket 16): built-in rules. Auto-loaded by src/app/bootstrap.ts.
// Other features register their own rules from their own register.*.ts files.
import { registerAutomationRule } from './rule.registry';
import { approvalReminderRule } from './rules/approvalReminder';
import './service'; // subscribes event rules as they register

registerAutomationRule(approvalReminderRule);

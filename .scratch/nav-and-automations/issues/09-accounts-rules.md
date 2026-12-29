# 09: Accounts rules

**What to build:** Two new Automation rules, registered by the accounts module, with area set, on by default, for both Plants:
- **Invoice overdue** (`accounts.invoiceOverdue`, scheduled). A Tax invoice still has a receivable balance after the Customer's payment terms, or N days (default 30) when the Customer has none. Cancelled and fully paid invoices are skipped. Alerts the Accountant and writes a mock payment reminder to the outbox, once per invoice.
- **GST checklist reminder** (`accounts.gstChecklistReminder`, scheduled). From day N of the month (default 8, range 1–28), last month's GST checklist still has open checks. Alerts the Accountant once per month.

Demo data includes an overdue Tax invoice and an open checklist. Spec stories 85–89.

**Blocked by:** 04 Automations section (for the rule area field)

**Status:** ready-for-agent

- [ ] TC-NA09-01 An unpaid invoice past its Customer's terms fires an alert and an outbox reminder; within terms, paid or cancelled doesn't
- [ ] TC-NA09-02 A Customer without terms uses the default setting
- [ ] TC-NA09-03 The GST reminder fires on or after day N with open checks, once per month; not before day N or when all checks are done
- [ ] TC-NA09-04 Off or other Plant doesn't fire; running again doesn't repeat
- [ ] TC-NA09-05 Demo data fires both rules on run

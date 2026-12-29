/**
 * Ticket 17: PAYMENT_HOLD approval type and the `bill.paymentHold` automation rule.
 * Approve = accept the difference (the bill becomes payable); Reject = the bill stays unpayable.
 * Both decisions are read back from the approval itself, so the handlers write nothing.
 */
import { registerApprovalType } from '@/modules/approvals/approval.registry';
import { registerAutomationRule } from '@/modules/automations/rule.registry';
import { PAYMENT_HOLD } from './paymentHold';
import { paymentHoldRule } from './paymentHold.rule';
import { PaymentHoldDetail } from './components/PaymentHoldDetail';

registerApprovalType({
  type: PAYMENT_HOLD,
  title: 'Payment hold',
  tabLabel: 'Payment holds',
  renderDetail: (item) => <PaymentHoldDetail item={item} />,
  onApprove: () => undefined,
  onReject: () => undefined,
});

registerAutomationRule(paymentHoldRule);

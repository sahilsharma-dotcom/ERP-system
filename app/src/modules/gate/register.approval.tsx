// Owned by the gate lane. The GATE_PASS approval type is registered ONCE by the sales lane
// (src/modules/sales/gatePass.approval.tsx); RETURNABLE passes plug in through its handler hook.
import { registerGatePassApprovalType, registerGatePassHandler } from '@/modules/sales/gatePass.approval';
import { ReturnableApprovalDetail } from './components/ReturnableApprovalDetail';
import { partyName } from './service';

registerGatePassApprovalType(); // idempotent: no-op when sales has already registered it
registerGatePassHandler('RETURNABLE', {
  renderDetail: (gp) => <ReturnableApprovalDetail gp={gp} partyName={partyName(gp)} />,
});

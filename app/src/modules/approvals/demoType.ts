import { registerApprovalType, getApprovalType, type ApprovalTypeDef } from './approval.registry';

/** Dummy `DEMO` approval type for tests (S-90 AC4). Not registered in the running app. */
export function registerDemoApprovalType(over: Partial<ApprovalTypeDef> = {}): ApprovalTypeDef {
  return registerApprovalType({
    type: 'DEMO',
    title: 'Demo approval',
    renderDetail: (item) => `Demo detail for ${item.refId}`,
    onApprove: () => {},
    onReject: () => {},
    ...over,
  });
}

export const ensureDemoApprovalType = (): ApprovalTypeDef => getApprovalType('DEMO') ?? registerDemoApprovalType();

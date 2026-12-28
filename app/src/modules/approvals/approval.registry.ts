import type { ReactNode } from 'react';
import { createRegistry } from '@/lib/registry';
import type { ApprovalItem } from '@/types';

export interface ApproveContext {
  /** Values edited by the Plant Head before approving ("Modify", S-15). */
  finalValues?: unknown;
}

export interface ApprovalTypeDef {
  type: string;
  title: string;
  /** Tab label in the inbox; defaults to title. */
  tabLabel?: string;
  /** Detail panel for one item. May render inline edit controls and call `setFinalValues`. */
  renderDetail: (item: ApprovalItem, ctx: { setFinalValues: (v: unknown) => void; readOnly: boolean }) => ReactNode;
  /** Runs INSIDE the approval transaction: throw to abort and roll everything back. */
  onApprove: (item: ApprovalItem, ctx: ApproveContext) => void;
  /** Runs INSIDE the rejection transaction. */
  onReject: (item: ApprovalItem, reason: string) => void;
}

const reg = createRegistry<ApprovalTypeDef & { id: string }>('approval type');

export const registerApprovalType = (def: ApprovalTypeDef): ApprovalTypeDef =>
  reg.register({ ...def, id: def.type });
export const listApprovalTypes = (): ApprovalTypeDef[] => reg.list();
export const getApprovalType = (type: string): ApprovalTypeDef | undefined => reg.get(type);
/** Test-only. */
export const __unregisterApprovalType = (type: string) => reg.unregister(type);

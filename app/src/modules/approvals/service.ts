/**
 * Approvals core (S-90 framework). Other features create items with `createApproval`
 * inside their own transaction and register a type in approval.registry.
 */
import { AppError, ValidationError, NotFoundError } from '@/lib/errors';
import { getDb, newId, transact } from '@/store/db';
import { activePlant, currentRole, requireRole } from '@/store/session';
import { nowIso } from '@/lib/time';
import { current, isDraft } from 'immer';
import { getApprovalType, type ApproveContext } from './approval.registry';
import type { ApprovalItem, ApprovalStatus, PlantCode, RoleCode } from '@/types';

export class UnknownApprovalTypeError extends AppError {
  constructor(type: string) {
    super('UNKNOWN_APPROVAL_TYPE', `Approval type "${type}" is not registered`);
  }
}
export class AlreadyDecidedError extends AppError {
  constructor() {
    super('ALREADY_DECIDED', 'This approval has already been decided');
  }
}

export interface CreateApprovalInput {
  type: string;
  refType: string;
  refId: string;
  refNo?: string;
  title?: string;
  keyValue: number | string;
  keyValueKind?: ApprovalItem['keyValueKind'];
  raisedBy?: RoleCode;
  payload?: unknown;
  originalValues?: unknown;
}

/** Create a PENDING approval. Joins the caller's transaction. */
export function createApproval(input: CreateApprovalInput): ApprovalItem {
  const def = getApprovalType(input.type);
  if (!def) throw new UnknownApprovalTypeError(input.type);
  return transact((db) => {
    const item: ApprovalItem = {
      id: newId('ap'),
      plant: activePlant(),
      type: input.type,
      title: input.title ?? def.title,
      refType: input.refType,
      refId: input.refId,
      refNo: input.refNo,
      raisedBy: input.raisedBy ?? currentRole(),
      raisedAt: nowIso(),
      keyValue: input.keyValue,
      keyValueKind: input.keyValueKind,
      status: 'PENDING',
      payload: input.payload,
      originalValues: input.originalValues,
    };
    db.approvals[item.id] = item;
    return item;
  });
}

export interface ApprovalFilter {
  status?: ApprovalStatus | ApprovalStatus[];
  type?: string;
}

/** Items in the active plant, oldest first. Non-PH roles see only items they raised (AC5). */
export function listApprovals(f: ApprovalFilter = {}): ApprovalItem[] {
  const plant = activePlant();
  const role = currentRole();
  const statuses = f.status ? ([] as ApprovalStatus[]).concat(f.status) : undefined;
  return Object.values(getDb().approvals)
    .filter((a) => a.plant === plant)
    .filter((a) => role === 'PH' || a.raisedBy === role)
    .filter((a) => !statuses || statuses.includes(a.status))
    .filter((a) => !f.type || a.type === f.type)
    .sort((a, b) => a.raisedAt.localeCompare(b.raisedAt));
}

/** The bell count: all pending items the current role can see. */
export const pendingCount = (): number => listApprovals({ status: 'PENDING' }).length;

export function getApproval(id: string): ApprovalItem {
  const a = getDb().approvals[id];
  if (!a) throw new NotFoundError(`Approval ${id} not found`);
  return a;
}

/** The pending approval for a document (of `type`, when given), if any. */
export const pendingFor = (refType: string, refId: string, type?: string): ApprovalItem | undefined =>
  Object.values(getDb().approvals).find((a) => a.refType === refType && a.refId === refId && a.status === 'PENDING' && (!type || a.type === type));

/** A plain copy for handlers. An item raised earlier in the same transaction (e.g. a seed) is not a draft yet. */
const snapshot = (item: ApprovalItem): ApprovalItem => (isDraft(item) ? current(item) : structuredClone(item));

/** Approve: runs the type's onApprove in the SAME transaction (all-or-nothing). */
export function approve(id: string, ctx: ApproveContext = {}): ApprovalItem {
  requireRole('PH');
  return transact((db) => {
    const item = db.approvals[id];
    if (!item) throw new NotFoundError(`Approval ${id} not found`);
    if (item.status !== 'PENDING') throw new AlreadyDecidedError();
    const def = getApprovalType(item.type);
    if (!def) throw new UnknownApprovalTypeError(item.type);
    def.onApprove(snapshot(item), ctx); // handlers get a plain snapshot; mutate via transact/getDb
    item.status = 'APPROVED';
    item.decidedBy = currentRole();
    item.decidedAt = nowIso();
    if (ctx.finalValues !== undefined) item.finalValues = ctx.finalValues;
    return item;
  });
}

/** Reject with a mandatory reason. */
export function reject(id: string, reason: string): ApprovalItem {
  requireRole('PH');
  if (!reason || !reason.trim()) throw new ValidationError('A reason is required to reject');
  return transact((db) => {
    const item = db.approvals[id];
    if (!item) throw new NotFoundError(`Approval ${id} not found`);
    if (item.status !== 'PENDING') throw new AlreadyDecidedError();
    const def = getApprovalType(item.type);
    if (!def) throw new UnknownApprovalTypeError(item.type);
    def.onReject(snapshot(item), reason.trim());
    item.status = 'REJECTED';
    item.reason = reason.trim();
    item.decidedBy = currentRole();
    item.decidedAt = nowIso();
    return item;
  });
}

/** Every PENDING item of a plant, whoever raised it, oldest first (automations, ticket 16). */
export const pendingForPlant = (plant: PlantCode): ApprovalItem[] =>
  Object.values(getDb().approvals)
    .filter((a) => a.plant === plant && a.status === 'PENDING')
    .sort((a, b) => a.raisedAt.localeCompare(b.raisedAt));

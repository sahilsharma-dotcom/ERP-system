import { useAppStore } from './db';
import { ForbiddenError, NoSessionError } from '@/lib/errors';
import type { PlantCode, RoleCode, Session } from '@/types';

export const getSession = (): Session | null => useAppStore.getState().session;

export function setSession(session: Session | null): void {
  useAppStore.setState((s) => ({ session, version: s.version + 1 }));
}

export function requireSession(): Session {
  const s = getSession();
  if (!s) throw new NoSessionError();
  return s;
}

export const activePlant = (): PlantCode => requireSession().plant;
export const currentRole = (): RoleCode => requireSession().role;

/** Throws ForbiddenError unless the current role is one of `roles`. */
export function requireRole(...roles: RoleCode[]): RoleCode {
  const role = currentRole();
  if (!roles.includes(role)) throw new ForbiddenError(`This action needs role ${roles.join(' / ')}`);
  return role;
}

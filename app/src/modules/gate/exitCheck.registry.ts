/**
 * Exit checks other modules add to a Gate pass's Mark OUT checklist (S-81), so gate imports none of them.
 * E.g. sales registers the Dispatch weight hold (ticket 14) from `sales/register.weightHold.tsx`.
 * A check returns undefined when it does not apply to the pass.
 */
import { createRegistry } from '@/lib/registry';
import type { GatePass, GatePassType } from '@/types';

export interface ExitCheckResult {
  done: boolean;
  label: string;
  missing: string;
}

export interface ExitCheck {
  /** Also the checklist item's key. */
  id: string;
  /** Pass types the check applies to. */
  types: GatePassType[];
  check: (gp: GatePass) => ExitCheckResult | undefined;
}

const reg = createRegistry<ExitCheck>('exit check');

export const registerExitCheck = (c: ExitCheck): ExitCheck => reg.register(c);
/** The checklist items registered checks add for a pass. */
export const registeredExitChecks = (gp: GatePass): (ExitCheckResult & { key: string })[] =>
  reg.list().filter((c) => c.types.includes(gp.type)).flatMap((c) => {
    const r = c.check(gp);
    return r ? [{ key: c.id, ...r }] : [];
  });
/** Test-only. */
export const __unregisterExitCheck = (id: string) => reg.unregister(id);

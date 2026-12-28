/** Shared period toggle for S-50 and S-51 (TC-S51-04): both widgets read the same state. */
import { useSyncExternalStore } from 'react';
import type { PeriodChoice } from '../service';

let choice: PeriodChoice = 'AUTO';
const subs = new Set<() => void>();

export const getPeriodChoice = (): PeriodChoice => choice;
export function setPeriodChoice(next: PeriodChoice): void {
  if (next === choice) return;
  choice = next;
  subs.forEach((f) => f());
}
/** Test-only. */
export const __resetPeriodChoice = (): void => setPeriodChoice('AUTO');

export function usePeriodChoice(): [PeriodChoice, (c: PeriodChoice) => void] {
  const v = useSyncExternalStore((f) => {
    subs.add(f);
    return () => subs.delete(f);
  }, getPeriodChoice);
  return [v, setPeriodChoice];
}

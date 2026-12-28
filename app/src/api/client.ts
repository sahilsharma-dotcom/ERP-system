import { AppError, isAppError } from '@/lib/errors';

let delay: number | [number, number] = [150, 300];

/** Artificial latency for the mock api. Tests use 0. */
export function setApiDelay(d: number | [number, number]): void {
  delay = d;
}

const pickDelay = () => (Array.isArray(delay) ? delay[0] + Math.random() * (delay[1] - delay[0]) : delay);

/**
 * Wrap a synchronous store operation as an async api call. Rejections are always
 * AppError-like `{ code, message }` (TC-S00-16).
 */
export function apiCall<T>(fn: () => T): Promise<T> {
  const run = () => {
    try {
      return Promise.resolve(fn());
    } catch (e) {
      return Promise.reject(isAppError(e) ? e : new AppError('UNKNOWN', e instanceof Error ? e.message : String(e)));
    }
  };
  const ms = pickDelay();
  if (ms <= 0) return Promise.resolve().then(run);
  return new Promise<T>((resolve, reject) => setTimeout(() => run().then(resolve, reject), ms));
}

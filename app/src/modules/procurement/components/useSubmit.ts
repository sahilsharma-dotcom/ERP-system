import { useState } from 'react';
import { toErrorInfo } from '@/lib/errors';

/** Run an api mutation, returning `{ ok, value }` or `{ ok: false, error }` (fresh, not stale state). */
export function useSubmit() {
  const [pending, setPending] = useState(false);
  async function submit<T>(fn: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: { code: string; message: string } }> {
    setPending(true);
    try {
      return { ok: true, value: await fn() };
    } catch (e) {
      return { ok: false, error: toErrorInfo(e) };
    } finally {
      setPending(false);
    }
  }
  return { pending, submit };
}

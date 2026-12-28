import { useLayoutEffect, useState } from 'react';

/**
 * Measure an element's width (ResizeObserver). Falls back to `fallback` where layout is unavailable (jsdom).
 * Returns a callback ref so charts rendered after a loading state are still measured.
 */
export function useWidth<T extends HTMLElement>(fallback = 720) {
  const [el, setEl] = useState<T | null>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    if (!el) return;
    const read = () => setW(el.getBoundingClientRect().width);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return [setEl, w > 0 ? Math.floor(w) : fallback] as const;
}

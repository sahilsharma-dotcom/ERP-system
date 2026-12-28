import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import '@/app/bootstrap';
import { resetStore } from './helpers';
import { DEFAULT_NOW } from './constants';
import { setApiDelay } from '@/api/client';



beforeEach(() => {
  // Only Date is faked so React, RTL and user-event timers keep working.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(DEFAULT_NOW));
  setApiDelay(0);
  resetStore();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
});

// jsdom gaps used by Radix / Recharts
if (!('ResizeObserver' in globalThis)) {
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
if (!window.matchMedia) {
  window.matchMedia = (q: string) =>
    ({ matches: false, media: q, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false }) as MediaQueryList;
}
Element.prototype.scrollIntoView ||= function () {};
Element.prototype.hasPointerCapture ||= () => false;
Element.prototype.releasePointerCapture ||= () => {};
URL.createObjectURL ||= () => 'blob:mock';
URL.revokeObjectURL ||= () => {};

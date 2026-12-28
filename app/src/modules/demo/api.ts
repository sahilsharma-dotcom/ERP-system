// Owned by the demo lane. Thin async wrappers (apiCall) over this module's service functions.
import { apiCall } from '@/api/client';
import * as g from './guide/service';
import { findBrands } from './denylist';
import { getDb } from '@/store/db';

export const demoApi = {
  /** S-B2 guided demo mode. */
  guide: {
    state: () => apiCall(() => g.guideState()),
    start: () => apiCall(() => g.startGuide()),
    exit: () => apiCall(() => g.exitGuide()),
    setOpen: (open: boolean) => apiCall(() => g.setGuideOpen(open)),
    restart: () => apiCall(() => g.restartGuide()),
    select: (index: number) => apiCall(() => g.selectStep(index)),
    mark: (stepId: string, done = true) => apiCall(() => g.markStep(stepId, done)),
    next: () => apiCall(() => g.nextStep()),
    visited: (pathname: string) => apiCall(() => g.visited(pathname)),
  },
  /** S-B0: real brand names found in the current data (should be none). */
  brandCheck: () => apiCall(() => findBrands(getDb())),
};

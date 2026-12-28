// Owned by the search lane. Thin async wrappers (apiCall) over this module's service functions.
import { apiCall } from '@/api/client';
import { search } from './service';

export const searchApi = {
  /** S-B3: grouped results (documents, parties, screens) for the active plant and role. */
  query: (q: string, limit?: number) => apiCall(() => search(q, limit)),
};

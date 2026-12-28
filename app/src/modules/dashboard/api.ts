// Owned by the dashboard lane. Thin async wrappers (apiCall) over this module's service functions.
import { apiCall } from '@/api/client';
import * as s from './service';

export const dashboardApi = {
  /** S-50: KPI tiles for a period, with the previous period and targets. */
  kpis: (period: s.PeriodChoice = 'AUTO') => apiCall(() => s.kpiSummary(period)),
  /** S-51: stage-by-stage yield chain. */
  chain: (period: s.PeriodChoice = 'AUTO') => apiCall(() => s.chainSummary(period)),
  /** S-52: 30-day yield trend per machine of a stage. */
  trend: (stage?: string, days?: number) => apiCall(() => s.trendSummary(stage, days)),
  /** S-53: every machine this shift, worst gap first. */
  lines: () => apiCall(() => s.linesSummary()),
  /** S-55: downtime minutes by reason, last 7 days. */
  downtime: (stage?: string) => apiCall(() => s.downtimeSummary(stage)),
  /** S-54: trucks inside the plant + scrap receipts in progress. */
  trucks: () => apiCall(() => s.trucksSummary()),
  targets: () => apiCall(() => s.plantTargets()),
};

// Owned by the reports lane. Thin async wrappers (apiCall) over this module's service functions.
import { apiCall } from '@/api/client';
import {
  getDowntimeReport, getPurchaseRegister, getSalesRegister, getYieldReport,
  type DowntimeReportFilter, type PurchaseRegisterFilter, type SalesRegisterFilter, type YieldReportFilter,
} from './service';

export const reportsApi = {
  /** S-A0 */
  yield: (f: YieldReportFilter) => apiCall(() => getYieldReport(f)),
  /** S-A1 */
  purchases: (f: PurchaseRegisterFilter = {}) => apiCall(() => getPurchaseRegister(f)),
  /** S-A2 */
  sales: (f: SalesRegisterFilter = {}) => apiCall(() => getSalesRegister(f)),
  /** S-A3 */
  downtime: (f: DowntimeReportFilter = {}) => apiCall(() => getDowntimeReport(f)),
};

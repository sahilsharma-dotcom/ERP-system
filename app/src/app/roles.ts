import type { Role, RoleCode } from '@/types';

/** The personas (User Stories §1) in role-switcher order. */
export const ROLES: Role[] = [
  { code: 'PH', name: 'Plant Head', device: 'desktop', person: 'Rajesh Agarwal' },
  { code: 'GS', name: 'Gate Security', device: 'mobile', person: 'Mohan Singh' },
  { code: 'WB', name: 'Weighbridge Operator', device: 'tablet', person: 'Sunil Yadav' },
  { code: 'PO', name: 'Purchase Officer', device: 'desktop', person: 'Neha Bisht' },
  { code: 'SS', name: 'Shift Supervisor', device: 'mobile', person: 'Vikram Rawat' },
  { code: 'QC', name: 'QC Inspector', device: 'tablet', person: 'Pooja Joshi' },
  { code: 'SK', name: 'Store Keeper', device: 'tablet', person: 'Harish Chand' },
  { code: 'SD', name: 'Sales / Dispatch', device: 'desktop', person: 'Amit Saxena' },
  { code: 'AC', name: 'Accountant', device: 'desktop', person: 'Deepak Pandey' },
];

export const roleName = (c: RoleCode): string => ROLES.find((r) => r.code === c)?.name ?? c;
export const rolePerson = (c: RoleCode): string => ROLES.find((r) => r.code === c)?.person ?? c;

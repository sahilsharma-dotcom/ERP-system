import type { RoleCode } from '@/types';

/** S-10 AC6: only Gate Security and the Plant Head see the gate IN screen. */
export const GATE_IN_ROLES: RoleCode[] = ['GS', 'PH'];
/** S-11: weighbridge operator; store keeper may mark unloaded. */
export const WEIGHBRIDGE_ROLES: RoleCode[] = ['WB', 'SK', 'PH'];
export const WEIGH_ROLES: RoleCode[] = ['WB', 'PH'];
/** S-12 … S-19 personas. */
export const PROCUREMENT_ROLES: RoleCode[] = ['PO', 'PH'];
export const DOC_ROLES: RoleCode[] = ['PO', 'PH', 'SK'];

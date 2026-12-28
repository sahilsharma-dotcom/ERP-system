/**
 * Chart palette for the dashboard: brand teal (teal-600, passes the chroma floor) first, amber accent second, then the
 * validated categorical order (dataviz reference) for further series. Text stays in ink tokens.
 */
export const SERIES = ['#0d9488', '#f59e0b', '#257de0', '#ee7fac', '#6a4ce2', '#008a17', '#ec4647'];
export const INK = '#0b1220';
export const MUTED = '#667085';
export const FAINT = '#98a2b3';
export const GRID = '#eef1f5';
export const TARGET = '#2b3445';
export const BAD = '#e5484d';
export const WARN = '#d97706';
export const OK = '#0e9f6e';
export const axisTick = { fontSize: 11, fill: MUTED } as const;

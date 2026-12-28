/** Indian registration: 2-letter state, 1–2 digit RTO, 0–3 letter series, 4 digits. No separators. */
const VEHICLE_RE = /^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}$/;

export const normaliseVehicleNo = (s: string): string => s.replace(/\s+/g, '').toUpperCase();

export const isValidVehicleNo = (s: string): boolean => VEHICLE_RE.test(s);

/** 10-digit Indian mobile number. */
export const isValidMobile = (s: string): boolean => /^\d{10}$/.test(s);

/** At most `dp` decimal places. */
export const hasMaxDecimals = (n: number, dp: number): boolean => {
  const s = String(n);
  const i = s.indexOf('.');
  return i === -1 || s.length - i - 1 <= dp;
};

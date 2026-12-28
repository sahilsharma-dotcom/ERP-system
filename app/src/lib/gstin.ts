/** GST state codes (subset covering all of India's current codes). */
export const STATES: Record<string, string> = {
  '01': 'Jammu and Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh', '05': 'Uttarakhand',
  '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh', '10': 'Bihar', '11': 'Sikkim',
  '12': 'Arunachal Pradesh', '13': 'Nagaland', '14': 'Manipur', '15': 'Mizoram', '16': 'Tripura', '17': 'Meghalaya',
  '18': 'Assam', '19': 'West Bengal', '20': 'Jharkhand', '21': 'Odisha', '22': 'Chhattisgarh', '23': 'Madhya Pradesh',
  '24': 'Gujarat', '26': 'Dadra and Nagar Haveli and Daman and Diu', '27': 'Maharashtra', '29': 'Karnataka', '30': 'Goa',
  '31': 'Lakshadweep', '32': 'Kerala', '33': 'Tamil Nadu', '34': 'Puducherry', '35': 'Andaman and Nicobar Islands',
  '36': 'Telangana', '37': 'Andhra Pradesh', '38': 'Ladakh',
};

export const stateName = (code: string | undefined): string => (code && STATES[code]) || '—';

export const normaliseGSTIN = (s: string): string => s.trim().toUpperCase();

/** 15 chars: 2-digit state, 10-char PAN, entity no., 'Z', checksum char. */
const GSTIN_RE = /^(\d{2})[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export function isValidGSTIN(s: string | undefined | null): boolean {
  if (!s) return false;
  const m = GSTIN_RE.exec(s);
  return !!m && m[1] in STATES;
}

export function stateFromGSTIN(s: string): { code: string; name: string } | null {
  const g = normaliseGSTIN(s);
  if (!isValidGSTIN(g)) return null;
  const code = g.slice(0, 2);
  return { code, name: STATES[code] };
}

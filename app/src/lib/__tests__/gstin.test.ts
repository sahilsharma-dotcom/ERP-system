import { isValidGSTIN, normaliseGSTIN, stateFromGSTIN, stateName } from '../gstin';

describe('lib/gstin (shared; TCs from S-19 and S-70)', () => {
  it('TC-S19-03 a valid GSTIN', () => {
    expect(isValidGSTIN('05AABCS1234F1Z5')).toBe(true);
    expect(isValidGSTIN('09AAACK1234L1Z2')).toBe(true);
  });
  it('TC-S19-04 invalid lengths / formats; lowercase normalises', () => {
    expect(isValidGSTIN('05AABCS1234F1Z')).toBe(false);
    expect(isValidGSTIN('5AABCS1234F1Z55')).toBe(false);
    expect(isValidGSTIN('99AABCS1234F1Z5')).toBe(false); // unknown state code
    expect(isValidGSTIN('')).toBe(false);
    expect(isValidGSTIN(normaliseGSTIN(' 05aabcs1234f1z5 '))).toBe(true);
  });
  it('TC-S19-05 state from GSTIN', () => {
    expect(stateFromGSTIN('05AABCS1234F1Z5')).toEqual({ code: '05', name: 'Uttarakhand' });
    expect(stateFromGSTIN('09AAACK1234L1Z2')).toEqual({ code: '09', name: 'Uttar Pradesh' });
    expect(stateFromGSTIN('bad')).toBeNull();
    expect(stateName('08')).toBe('Rajasthan');
  });
});

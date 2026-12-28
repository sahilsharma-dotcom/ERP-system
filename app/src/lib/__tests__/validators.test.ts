import { isValidVehicleNo, normaliseVehicleNo, isValidMobile } from '../validators';

describe('lib/validators (shared; TCs from S-10, reused by S-74)', () => {
  it('TC-S10-01 valid Indian vehicle numbers', () => {
    for (const v of ['UK06AB1234', 'DL1CAB1234', 'UP25T5678']) expect(isValidVehicleNo(v)).toBe(true);
  });
  it('TC-S10-02 invalid vehicle numbers', () => {
    for (const v of ['12AB', 'UK06AB12345', 'UK06-AB-1234', '']) expect(isValidVehicleNo(v)).toBe(false);
  });
  it('TC-S10-03 normalise trims and uppercases', () => {
    expect(normaliseVehicleNo(' uk06ab1234 ')).toBe('UK06AB1234');
  });
  it('TC-S10-04 mobile numbers', () => {
    expect(isValidMobile('9876543210')).toBe(true);
    expect(isValidMobile('987654321')).toBe(false);
    expect(isValidMobile('98765432101')).toBe(false);
    expect(isValidMobile('abcdefghij')).toBe(false);
  });
});

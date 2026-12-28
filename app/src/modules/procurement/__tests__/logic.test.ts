import { canTransition, STATUS_ORDER } from '../logic.status';
import {
  acceptedKg, duesBucket, isRateAboveThreshold, isStuck, lineAmount, netWeight, sortingVariance, validateDeduction, validatePayment, validateRate, validateWeight,
} from '../logic';
import { isValidMobile, isValidVehicleNo, normaliseVehicleNo } from '@/lib/validators';
import { isValidGSTIN, normaliseGSTIN, stateFromGSTIN } from '@/lib/gstin';
import { gstSplit } from '@/lib/gst';
import { ValidationError } from '@/lib/errors';
import type { ScrapReceiptStatus } from '@/types';

const ALLOWED: [ScrapReceiptStatus, ScrapReceiptStatus][] = [
  ['AT_GATE', 'WEIGHED_GROSS'], ['WEIGHED_GROSS', 'UNLOADED'], ['UNLOADED', 'WEIGHED_TARE'], ['WEIGHED_TARE', 'SORTED'], ['SORTED', 'DEDUCTED'],
  ['DEDUCTED', 'RATE_PENDING_APPROVAL'], ['RATE_PENDING_APPROVAL', 'APPROVED'], ['APPROVED', 'BILLED'], ['BILLED', 'PAID'],
  ['RATE_PENDING_APPROVAL', 'REJECTED'], ['REJECTED', 'RATE_PENDING_APPROVAL'],
];

describe('E1 status machine', () => {
  it('TC-E1-SM-01 canTransition is true only for the listed transitions', () => {
    for (const from of STATUS_ORDER) for (const to of STATUS_ORDER) {
      const expected = ALLOWED.some(([a, b]) => a === from && b === to);
      expect(canTransition(from, to), `${from}→${to}`).toBe(expected);
    }
  });
  it('TC-E1-SM-02 no skipping and no going back after approval', () => {
    expect(canTransition('AT_GATE', 'APPROVED')).toBe(false);
    expect(canTransition('APPROVED', 'SORTED')).toBe(false);
  });
});

describe('S-10 validators', () => {
  it('TC-S10-01 valid vehicle numbers', () => {
    for (const v of ['UK06AB1234', 'DL1CAB1234', 'UP25T5678']) expect(isValidVehicleNo(v)).toBe(true);
  });
  it('TC-S10-02 invalid vehicle numbers', () => {
    for (const v of ['12AB', 'UK06AB12345', 'UK06-AB-1234', '']) expect(isValidVehicleNo(v)).toBe(false);
  });
  it('TC-S10-03 normalise', () => expect(normaliseVehicleNo(' uk06ab1234 ')).toBe('UK06AB1234'));
  it('TC-S10-04 mobile', () => {
    expect(isValidMobile('9876543210')).toBe(true);
    expect(isValidMobile('987654321')).toBe(false);
    expect(isValidMobile('98765432101')).toBe(false);
    expect(isValidMobile('abcdefghij')).toBe(false);
  });
});

describe('S-11 weighment', () => {
  it('TC-S11-03 net = gross − tare', () => expect(netWeight(18450, 6200)).toBe(12250));
  it('TC-S11-04 out of range / non-integer weights throw', () => {
    for (const w of [999, 60001, 12345.5, -5]) expect(() => validateWeight(w)).toThrow(ValidationError);
  });
  it('TC-S11-05 boundaries are inclusive', () => {
    expect(validateWeight(1000)).toBe(1000);
    expect(validateWeight(60000)).toBe(60000);
  });
});

describe('S-12 sorting variance', () => {
  it('TC-S12-03 exact match', () => expect(sortingVariance(12250, [8100, 2400, 0, 1500, 250])).toMatchObject({ diffKg: 0, withinTolerance: true }));
  it('TC-S12-04 +50 (0.41%) is within', () => expect(sortingVariance(12250, 12300).withinTolerance).toBe(true));
  it('TC-S12-05 +61 within, +62 outside (±0.5%)', () => {
    expect(sortingVariance(12250, 12311).withinTolerance).toBe(true);
    expect(sortingVariance(12250, 12312).withinTolerance).toBe(false);
  });
  it('TC-S12-06 −70 (0.57%) is outside', () => expect(sortingVariance(12250, 12180)).toMatchObject({ diffKg: -70, withinTolerance: false }));
});

describe('S-13 accepted kg', () => {
  it('TC-S13-01 8100 less 3% + 2%', () => expect(acceptedKg(8100, { moisture: 3, labels: 2, dirt: 0 }, 0)).toBe(7695));
  it('TC-S13-02 with fixed 20 kg', () => expect(acceptedKg(8100, { moisture: 3, labels: 2, dirt: 0 }, 20)).toBe(7675));
  it('TC-S13-03 floored at 0', () => expect(acceptedKg(100, { moisture: 50 }, 80)).toBe(0));
  it('TC-S13-04 no deductions', () => expect(acceptedKg(2400, {}, 0)).toBe(2400));
  it('TC-S13-05 rounds half up to whole kg', () => expect(acceptedKg(1501, { moisture: 3 })).toBe(1456));
  it('TC-S13-06 out of range % or negative fixed kg', () => {
    expect(() => validateDeduction({ moisture: -1 })).toThrow(ValidationError);
    expect(() => validateDeduction({ labels: 101 })).toThrow(ValidationError);
    expect(() => validateDeduction({}, -5)).toThrow(ValidationError);
    expect(() => acceptedKg(100, { dirt: 120 })).toThrow(ValidationError);
  });
});

describe('S-14 rates', () => {
  it('TC-S14-01 line amount', () => expect(lineAmount(7675, 33.0)).toBe(253275.0));
  it('TC-S14-02 three decimals is invalid', () => {
    expect(() => validateRate(33.125)).toThrow(ValidationError);
    expect(validateRate(33.12)).toBe(33.12);
  });
  it('TC-S14-07 exactly +5% is not flagged', () => expect(isRateAboveThreshold(33.6, 32.0, 5)).toBe(false));
  it('TC-S14-08 above +5% is flagged', () => expect(isRateAboveThreshold(33.61, 32.0, 5)).toBe(true));
  it('TC-S14-10 a 10% threshold no longer flags 34.00 vs 32.00', () => {
    expect(isRateAboveThreshold(34, 32, 5)).toBe(true);
    expect(isRateAboveThreshold(34, 32, 10)).toBe(false);
  });
});

describe('S-16 GST split', () => {
  it('TC-S16-02 intra-state', () => expect(gstSplit(100000, 18, '05', '05')).toMatchObject({ cgst: 9000, sgst: 9000, igst: 0 }));
  it('TC-S16-03 inter-state', () => expect(gstSplit(100000, 18, '09', '05')).toMatchObject({ cgst: 0, sgst: 0, igst: 18000 }));
  it('TC-S16-04 halves add up to the rounded total', () => expect(gstSplit(1001, 5, '05', '05')).toMatchObject({ cgst: 25.03, sgst: 25.02, total: 50.05 }));
});

describe('S-17 payments', () => {
  it('TC-S17-05 mode and reference rules', () => {
    expect(() => validatePayment({ amount: 100, mode: 'CARD' })).toThrow(ValidationError);
    expect(() => validatePayment({ amount: 100, mode: 'CASH' })).not.toThrow();
    for (const mode of ['UPI', 'NEFT', 'CHEQUE']) {
      expect(() => validatePayment({ amount: 100, mode })).toThrow(ValidationError);
      expect(() => validatePayment({ amount: 100, mode, reference: 'REF1' })).not.toThrow();
    }
  });
  it('TC-S17-06 dues bucket', () => {
    expect(duesBucket('2026-12-23', '2026-12-23')).toBe('DUE_TODAY');
    expect(duesBucket('2026-12-22', '2026-12-23')).toBe('OVERDUE');
    expect(duesBucket('2026-12-24', '2026-12-23')).toBe('UPCOMING');
  });
});

describe('S-18 stuck rule', () => {
  it('TC-S18-06 4 h 01 min is stuck, 3 h 59 min is not', () => {
    const now = new Date('2026-12-23T10:00:00+05:30');
    const at = (mins: number) => new Date(now.getTime() - mins * 60000).toISOString();
    expect(isStuck({ status: 'SORTED', statusAt: at(241) }, now)).toBe(true);
    expect(isStuck({ status: 'SORTED', statusAt: at(239) }, now)).toBe(false);
  });
});

describe('S-19 GSTIN', () => {
  it('TC-S19-03 valid GSTIN', () => expect(isValidGSTIN('05AABCS1234F1Z5')).toBe(true));
  it('TC-S19-04 invalid GSTINs; lowercase valid after normalising', () => {
    expect(isValidGSTIN('05AABCS1234F1Z')).toBe(false);
    expect(isValidGSTIN('5AABCS1234F1Z55')).toBe(false);
    expect(isValidGSTIN('05aabcs1234f1z5')).toBe(false);
    expect(isValidGSTIN(normaliseGSTIN('05aabcs1234f1z5'))).toBe(true);
  });
  it('TC-S19-05 state from GSTIN', () => {
    expect(stateFromGSTIN('05AABCS1234F1Z5')).toEqual({ code: '05', name: 'Uttarakhand' });
    expect(stateFromGSTIN('09AABCS1234F1Z5')?.name).toBe('Uttar Pradesh');
  });
});

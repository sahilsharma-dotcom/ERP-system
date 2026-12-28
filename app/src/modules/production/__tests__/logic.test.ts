import { shiftFor, yieldPct, yieldBand, unaccounted, validateQuantities, validateDowntime, validateTarget } from '../logic';
import { formatPct } from '@/lib/format';
import { ValidationError } from '@/lib/errors';

const at = (hhmm: string, date = '2026-12-23') => `${date}T${hhmm}:00+05:30`;

describe('S-21 shift-log rules', () => {
  it('TC-S21-01 shiftFor at 06:00 / 13:59 / 14:00 / 21:59 / 22:00 → A / A / B / B / C', () => {
    expect(['06:00', '13:59', '14:00', '21:59', '22:00'].map((t) => shiftFor(at(t)).shift)).toEqual(['A', 'A', 'B', 'B', 'C']);
  });

  it('TC-S21-02 shift C belongs to the day it started', () => {
    expect(shiftFor('2026-12-24T02:00+05:30')).toEqual({ shift: 'C', shiftDate: '2026-12-23' });
  });

  it('TC-S21-03 yieldPct(10250, 12400) = 82.66, displayed 82.7%', () => {
    expect(yieldPct(10250, 12400)).toBe(82.66);
    expect(formatPct(yieldPct(10250, 12400))).toBe('82.7%');
  });

  it('TC-S21-04 yieldPct with zero input throws', () => {
    expect(() => yieldPct(100, 0)).toThrow(ValidationError);
  });

  it('TC-S21-05 yieldBand GREEN / AMBER / AMBER / RED', () => {
    expect([yieldBand(85.0, 85), yieldBand(84.9, 85), yieldBand(82.0, 85), yieldBand(81.9, 85)]).toEqual(['GREEN', 'AMBER', 'AMBER', 'RED']);
  });

  it('TC-S21-06 unaccounted(12400, 10250, 2150) = 0 kg, 0%', () => {
    expect(unaccounted(12400, 10250, 2150)).toMatchObject({ kg: 0, pct: 0, remarkRequired: false });
  });

  it('TC-S21-07 unaccounted(12400, 10250, 1800) = 350 kg, 2.82%, remark required', () => {
    expect(unaccounted(12400, 10250, 1800)).toMatchObject({ kg: 350, pct: 2.82, remarkRequired: true });
  });

  it('TC-S21-08 exactly 2.00% unaccounted does not require a remark', () => {
    expect(unaccounted(12400, 10250, 2150 - 248)).toMatchObject({ kg: 248, pct: 2, remarkRequired: false });
  });

  it('TC-S21-09 output + waste > input is a validation error', () => {
    expect(() => validateQuantities(12400, 10250, 2500)).toThrow('Output and waste exceed input');
    expect(() => validateQuantities(12400, 10250, 2150)).not.toThrow();
  });
});

describe('S-22 downtime rules', () => {
  it('TC-S22-03 300 + 180 = 480 min is valid', () => {
    expect(() => validateDowntime([{ minutes: 300, reason: 'Power cut' }, { minutes: 180, reason: 'Changeover' }])).not.toThrow();
  });
  it('TC-S22-04 300 + 181 = 481 min is rejected', () => {
    expect(() => validateDowntime([{ minutes: 300, reason: 'Power cut' }, { minutes: 181, reason: 'Changeover' }])).toThrow('Downtime cannot exceed 480 min per shift');
  });
  it('TC-S22-05 zero or negative minutes are rejected', () => {
    expect(() => validateDowntime([{ minutes: 0, reason: 'Power cut' }])).toThrow(ValidationError);
    expect(() => validateDowntime([{ minutes: -5, reason: 'Power cut' }])).toThrow(ValidationError);
  });
  it('TC-S22-02 reason Other needs a remark', () => {
    expect(() => validateDowntime([{ minutes: 20, reason: 'Other' }])).toThrow(ValidationError);
    expect(() => validateDowntime([{ minutes: 20, reason: 'Other', remark: 'Belt slipped' }])).not.toThrow();
  });
});

describe('S-20 target validation', () => {
  it('TC-S20-05 target 101, −1 or 85.555 is invalid', () => {
    for (const t of [101, -1, 85.555]) expect(() => validateTarget(t)).toThrow(ValidationError);
    for (const t of [0, 85, 98.5, 100]) expect(() => validateTarget(t)).not.toThrow();
  });
});

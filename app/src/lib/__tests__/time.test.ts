import { shiftFor, istDate, addDays, daysBetween, nowIso } from '../time';

const t = (s: string) => new Date(s);

describe('lib/time (shared; TCs from S-21)', () => {
  it('TC-S21-01 shift by IST clock', () => {
    expect(shiftFor(t('2026-12-23T06:00:00+05:30')).shift).toBe('A');
    expect(shiftFor(t('2026-12-23T13:59:00+05:30')).shift).toBe('A');
    expect(shiftFor(t('2026-12-23T14:00:00+05:30')).shift).toBe('B');
    expect(shiftFor(t('2026-12-23T21:59:00+05:30')).shift).toBe('B');
    expect(shiftFor(t('2026-12-23T22:00:00+05:30')).shift).toBe('C');
  });
  it('TC-S21-02 shift C after midnight belongs to the day it started', () => {
    expect(shiftFor(t('2026-12-24T02:00:00+05:30'))).toEqual({ shift: 'C', shiftDate: '2026-12-23' });
  });
  it('istDate, addDays, daysBetween', () => {
    expect(istDate(t('2026-12-23T20:00:00Z'))).toBe('2026-12-24');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-12-23', -30)).toBe('2026-11-23');
    expect(daysBetween('2026-12-01', '2026-12-23')).toBe(22);
  });
  it('the frozen test clock is 23-Dec-2026 10:00 IST (shift A)', () => {
    expect(nowIso()).toBe('2026-12-23T04:30:00.000Z');
    expect(shiftFor(new Date()).shift).toBe('A');
  });
});

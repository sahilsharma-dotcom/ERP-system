import { docNumber, financialYear } from '../docNumber';
import { transact } from '@/store/db';

const d = (s: string) => new Date(`${s}T10:00:00+05:30`);

describe('lib/docNumber (S-01)', () => {
  it('TC-S01-17 first number in an empty store', () => {
    expect(transact(() => docNumber.next('PLX', 'GRN', d('2026-12-23')))).toBe('PLX/GRN/26-27/0001');
  });
  it('TC-S01-18 sequence increments', () => {
    expect(transact(() => docNumber.next('PLX', 'GRN', d('2026-12-23')))).toBe('PLX/GRN/26-27/0001');
    expect(transact(() => docNumber.next('PLX', 'GRN', d('2026-12-23')))).toBe('PLX/GRN/26-27/0002');
  });
  it('TC-S01-19 financial year boundary restarts the sequence', () => {
    expect(financialYear(d('2027-03-31'))).toBe('26-27');
    expect(financialYear(d('2027-04-01'))).toBe('27-28');
    transact(() => docNumber.next('PLX', 'GRN', d('2027-03-31')));
    expect(transact(() => docNumber.next('PLX', 'GRN', d('2027-03-31')))).toBe('PLX/GRN/26-27/0002');
    expect(transact(() => docNumber.next('PLX', 'GRN', d('2027-04-01')))).toBe('PLX/GRN/27-28/0001');
  });
  it('TC-S01-20 independent sequences per plant and type', () => {
    expect(transact(() => docNumber.next('PLX', 'GRN', d('2026-12-23')))).toBe('PLX/GRN/26-27/0001');
    expect(transact(() => docNumber.next('PLM', 'GRN', d('2026-12-23')))).toBe('PLM/GRN/26-27/0001');
    expect(transact(() => docNumber.next('PLX', 'PO', d('2026-12-23')))).toBe('PLX/PO/26-27/0001');
    expect(transact(() => docNumber.next('PLX', 'GRN', d('2026-12-23')))).toBe('PLX/GRN/26-27/0002');
  });
  it('next() works outside an explicit transaction too', () => {
    expect(docNumber.next('PLX', 'ZT', d('2026-12-23'))).toBe('PLX/ZT/26-27/0001');
    expect(docNumber.next('PLX', 'ZT', d('2026-12-23'))).toBe('PLX/ZT/26-27/0002');
  });
});

import { paise } from '../money';
import { clean } from '../utils';

describe('lib money and clean', () => {
  it('TC-MPRV-14 paise rounds rupees to whole paise; clean drops undefined keys only', () => {
    expect(paise(0.1 + 0.2)).toBe(30);
    expect(paise(351618.75)).toBe(35161875);
    expect(paise(-1.005)).toBe(-100);
    const o = { a: 1, b: undefined, c: null, d: 0 };
    expect(clean(o)).toBe(o);
    expect(o).toEqual({ a: 1, c: null, d: 0 });
    expect(Object.keys(o)).toEqual(['a', 'c', 'd']);
  });
});

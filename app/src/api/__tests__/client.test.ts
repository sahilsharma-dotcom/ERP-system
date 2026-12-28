import { apiCall, setApiDelay } from '../client';
import { api } from '..';
import { ValidationError } from '@/lib/errors';
import { asRole } from '@/test/helpers';

describe('api/client (S-00)', () => {
  it('TC-S00-16 resolves with the value at delay 0', async () => {
    setApiDelay(0);
    await expect(apiCall(() => 42)).resolves.toBe(42);
  });
  it('TC-S00-16 a thrown store error becomes a rejection with { code, message }', async () => {
    await expect(apiCall(() => { throw new ValidationError('bad qty'); })).rejects.toMatchObject({ code: 'VALIDATION', message: 'bad qty' });
    await expect(apiCall(() => { throw new Error('boom'); })).rejects.toMatchObject({ code: 'UNKNOWN', message: 'boom' });
  });
  it('honours a non-zero delay', async () => {
    setApiDelay(5);
    const t = performance.now();
    await apiCall(() => 1);
    expect(performance.now() - t).toBeGreaterThanOrEqual(3);
  });
});

describe('api.system.hello (S-00)', () => {
  it('TC-S00-09 returns the active plant’s seeded value', async () => {
    expect(await api.system.hello()).toBe('Namaste PLX');
    asRole('PH', 'PLM');
    expect(await api.system.hello()).toBe('Namaste PLM');
  });
});

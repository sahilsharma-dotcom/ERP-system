import { api } from '@/api';
import { ValidationError } from '@/lib/errors';

describe('parties service (shared master)', () => {
  it('derives the state from the GSTIN when registered', async () => {
    const p = await api.parties.create({ type: 'supplier', kind: 'SCRAP_DEALER', name: 'Sharma Plastics', town: 'Kashipur', gstRegistered: true, gstin: '05aabcs1234f1z5' });
    expect(p.gstin).toBe('05AABCS1234F1Z5');
    expect(p.stateCode).toBe('05');
  });
  it('TC-S19-06 unregistered with no GSTIN saves; registered with a bad GSTIN is blocked', async () => {
    await expect(api.parties.create({ type: 'supplier', kind: 'SCRAP_DEALER', name: 'New Kabadi', town: 'Bareilly', mobile: '9876543210', gstRegistered: false, stateCode: '09' })).resolves.toMatchObject({ gstin: undefined, stateCode: '09' });
    await expect(api.parties.create({ type: 'supplier', kind: 'SCRAP_DEALER', name: 'X', town: 'Y', gstRegistered: true, gstin: '' })).rejects.toBeInstanceOf(ValidationError);
  });
  it('TC-S19-10 created parties are listed by type', async () => {
    await api.parties.create({ type: 'supplier', kind: 'SCRAP_DEALER', name: 'New Kabadi', town: 'Bareilly', gstRegistered: false });
    expect((await api.parties.list({ type: 'supplier' })).map((p) => p.name)).toContain('New Kabadi');
    expect(await api.parties.list({ type: 'customer' })).toHaveLength(0);
  });
});

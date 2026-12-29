import { api } from '@/api';
import { asRole, loadFixture } from '@/test/helpers';
import { __unregisterExitCheck, registerExitCheck } from '../exitCheck.registry';
import { addOutward } from './builders';

describe('MP-RV Gate exit checks from other modules', () => {
  beforeEach(() => {
    loadFixture('sales');
    asRole('GS');
  });

  it('TC-MPRV-15 an exit check another module registers is part of an outward pass\'s checklist and blocks Mark OUT', async () => {
    registerExitCheck({ id: 'demoCheck', types: ['OUTWARD'], check: (gp) => ({ done: false, label: `Demo check ${gp.vehicleNo}`, missing: 'Demo check pending' }) });
    try {
      const { pass } = addOutward({ invoice: true, eway: true });
      const view = await api.gate.pass(pass.id, { sealNo: 'S1' });
      expect(view.checklist.items).toEqual(expect.arrayContaining([expect.objectContaining({ key: 'demoCheck', done: false, missing: 'Demo check pending' })]));
      await expect(api.gate.markOut(pass.id, { sealNo: 'S1' })).rejects.toMatchObject({ code: 'EXIT_BLOCKED' });
    } finally {
      __unregisterExitCheck('demoCheck');
    }
    const { pass } = addOutward({ invoice: true, eway: true, vehicleNo: 'UP25T9999' });
    expect((await api.gate.pass(pass.id, { sealNo: 'S1' })).checklist.items.map((i) => i.key)).not.toContain('demoCheck');
  });
});

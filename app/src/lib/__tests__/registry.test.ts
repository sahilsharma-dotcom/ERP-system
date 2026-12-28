import { createRegistry, DuplicateRegistrationError } from '../registry';
import * as routes from '@/app/routes.registry';
import * as nav from '@/app/nav.registry';
import * as seed from '@/data/seed.registry';
import * as approval from '@/modules/approvals/approval.registry';
import * as widget from '@/modules/dashboard/widget.registry';

describe('registries (S-00 §0.3)', () => {
  it('TC-S00-15 createRegistry rejects duplicate ids', () => {
    const r = createRegistry<{ id: string }>('thing');
    r.register({ id: 'a' });
    expect(r.list()).toEqual([{ id: 'a' }]);
    expect(() => r.register({ id: 'a' })).toThrow(DuplicateRegistrationError);
  });

  it('TC-S00-15 every registry exports register* and list*', () => {
    expect(typeof routes.registerRoute).toBe('function');
    expect(typeof routes.listRoutes).toBe('function');
    expect(typeof nav.registerNav).toBe('function');
    expect(typeof nav.listNav).toBe('function');
    expect(typeof seed.registerSeed).toBe('function');
    expect(typeof seed.listSeeds).toBe('function');
    expect(typeof approval.registerApprovalType).toBe('function');
    expect(typeof approval.listApprovalTypes).toBe('function');
    expect(typeof widget.registerWidget).toBe('function');
    expect(typeof widget.listWidgets).toBe('function');
  });

  it('TC-S00-15 each registry throws DuplicateRegistrationError on duplicates', () => {
    const Dummy = () => null;
    routes.registerRoute({ id: 'tc-dup', path: '/tc-dup', element: Dummy, roles: ['PH'], title: 'x' });
    expect(() => routes.registerRoute({ id: 'tc-dup', path: '/tc-dup', element: Dummy, roles: ['PH'], title: 'x' })).toThrow(DuplicateRegistrationError);
    routes.__unregisterRoute('tc-dup');

    nav.registerNav({ id: 'tc-dup', path: '/x', label: 'x', group: 'overview' });
    expect(() => nav.registerNav({ id: 'tc-dup', path: '/x', label: 'x', group: 'overview' })).toThrow(DuplicateRegistrationError);
    nav.__unregisterNav('tc-dup');

    seed.registerSeed({ id: 'tc-dup', fixture: 'empty', build: () => {} });
    expect(() => seed.registerSeed({ id: 'tc-dup', fixture: 'empty', build: () => {} })).toThrow(DuplicateRegistrationError);
    seed.__unregisterSeed('tc-dup');

    widget.registerWidget({ id: 'tc-dup', area: 'main', component: Dummy });
    expect(() => widget.registerWidget({ id: 'tc-dup', area: 'main', component: Dummy })).toThrow(DuplicateRegistrationError);
    widget.__unregisterWidget('tc-dup');
  });
});

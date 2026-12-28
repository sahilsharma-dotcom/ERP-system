import { render, screen, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppProviders } from '../AppProviders';
import { AppRoutes } from '../AppRoutes';
import { listRoutes } from '../routes.registry';
import { setSession } from '@/store/session';
import { loadFreshStart } from '@/data/fixtures';
import type { PlantCode } from '@/types';

/** Every screen must open on a fresh start (no stock, no documents) without crashing. */
describe('Fresh start smoke: every static screen renders on empty data', () => {
  const routes = listRoutes().filter((r) => !r.path.includes(':') && r.path !== '*');
  for (const plant of ['PLX', 'PLM'] as PlantCode[]) {
    for (const r of routes.filter((x) => !x.plants || x.plants.includes(plant))) {
      it(`${plant} ${r.path}`, async () => {
        loadFreshStart();
        setSession({ plant, role: 'PH' });
        const errors: unknown[] = [];
        const orig = console.error;
        console.error = (...a: unknown[]) => { errors.push(a[0]); };
        try {
          render(<AppProviders><MemoryRouter initialEntries={[r.path]}><AppRoutes /></MemoryRouter></AppProviders>);
          await new Promise((res) => setTimeout(res, 50));
          expect(screen.queryByText(/Something went wrong/i)).toBeNull();
          expect(document.body.textContent).not.toMatch(/NaN|Infinity|undefined/);
          expect(errors.filter((e) => String(e).match(/Error|Uncaught|TypeError/))).toEqual([]);
        } finally {
          console.error = orig;
          cleanup();
        }
      });
    }
  }
});

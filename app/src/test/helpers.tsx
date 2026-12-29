import type { ReactElement } from 'react';
import { render, type RenderResult } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { loadFixture as load } from '@/data/fixtures';
import type { FixtureName } from '@/data/seed.registry';
import { setSession } from '@/store/session';
import { useAppStore } from '@/store/db';
import { emptyDb } from '@/store/schema';
import type { PlantCode, RoleCode, Session } from '@/types';
import { AppProviders } from '@/app/AppProviders';
import { AppRoutes } from '@/app/AppRoutes';
import { __resetUiPrefs } from '@/layouts/uiPrefs';

export { DEFAULT_NOW } from './constants';

/** Clear store + localStorage; load the base catalogue (`empty` fixture); session = PLX / Plant Head. */
export function resetStore(): void {
  localStorage.clear();
  useAppStore.setState({ db: emptyDb(), session: null, version: 0 });
  load('empty');
  __resetUiPrefs();
  setSession({ plant: 'PLX', role: 'PH' });
}

/** Load a named deterministic fixture, keeping (or setting) the session. */
export function loadFixture(name: FixtureName, session?: Partial<Session>): void {
  const prev = useAppStore.getState().session;
  load(name);
  setSession({ plant: session?.plant ?? prev?.plant ?? 'PLX', role: session?.role ?? prev?.role ?? 'PH' });
}

export const asRole = (role: RoleCode, plant: PlantCode = 'PLX'): void => setSession({ plant, role });

/** Freeze the clock (Date only; timers stay real). Default for all U/C tests is 23-Dec-2026 10:00 IST. */
export function freezeTime(iso: string): void {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(iso));
}

export interface RenderOptions {
  plant?: PlantCode;
  role?: RoleCode;
  /** null → logged out. */
  session?: Session | null;
  fixture?: FixtureName;
}

/**
 * Render inside the real providers, logged in as plant/role.
 * Pass a route string to render the full app at that URL, or an element to render it alone.
 */
export function renderWithApp(uiOrRoute: ReactElement | string, opts: RenderOptions = {}): RenderResult & { user: ReturnType<typeof userEvent.setup> } {
  if (opts.fixture) load(opts.fixture);
  if (opts.session === null) setSession(null);
  else setSession(opts.session ?? { plant: opts.plant ?? 'PLX', role: opts.role ?? 'PH' });
  const user = userEvent.setup();
  const ui =
    typeof uiOrRoute === 'string' ? (
      <MemoryRouter initialEntries={[uiOrRoute]}>
        <AppRoutes />
      </MemoryRouter>
    ) : (
      <MemoryRouter>{uiOrRoute}</MemoryRouter>
    );
  return { ...render(<AppProviders>{ui}</AppProviders>), user };
}

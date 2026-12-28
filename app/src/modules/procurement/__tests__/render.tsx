import type { ComponentType } from 'react';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AppProviders } from '@/app/AppProviders';
import { setSession } from '@/store/session';
import type { RoleCode } from '@/types';

export function LocationProbe() {
  const l = useLocation();
  return <div data-testid="location">{l.pathname}</div>;
}

/** Render a set of routes at `path` inside the app providers (pages with params / navigation). */
export function renderRoutes(path: string, routes: Record<string, ComponentType>, opts: { role?: RoleCode } = {}) {
  setSession({ plant: 'PLX', role: opts.role ?? 'PH' });
  const user = userEvent.setup();
  const r = render(
    <AppProviders>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          {Object.entries(routes).map(([p, C]) => <Route key={p} path={p} element={<C />} />)}
        </Routes>
        <LocationProbe />
      </MemoryRouter>
    </AppProviders>,
  );
  return { ...r, user };
}

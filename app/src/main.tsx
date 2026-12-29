import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource-variable/inter';
import '@fontsource-variable/manrope';
import './index.css';
import './app/bootstrap';
import { applyTheme, theme } from './theme/theme.config';
import { useAppStore } from './store/db';
import { loadFixture } from './data/fixtures';
import { AppProviders } from './app/AppProviders';
import { AppRoutes } from './app/AppRoutes';
import { setApiDelay } from './api/client';
import { api } from './api';

applyTheme(theme);
// First visit (or after storage was cleared): hydrate the demo plant (S-00 AC5, S-B0).
if (useAppStore.getState().db.meta.fixture === 'none') loadFixture('demo');

// Test hooks for Playwright (TC-S00-11) and a faster demo when needed.
declare global { interface Window { __erp?: unknown } }
window.__erp = { store: useAppStore, loadFixture, setApiDelay, api };

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AppProviders>
        <AppRoutes />
      </AppProviders>
    </BrowserRouter>
  </StrictMode>,
);

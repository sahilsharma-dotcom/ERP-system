import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useSession } from '@/api/session';
import { listRoutes, canAccess, type RouteEntry } from './routes.registry';
import { AppShell } from '@/layouts/AppShell';
import { LoginPage } from './pages/LoginPage';
import { NotAvailablePage, NotFoundPage } from './pages/StatusPages';

/** Redirects to /login when there is no session (TC-S00-03). */
function RequireSession({ children }: { children: React.ReactNode }) {
  const session = useSession();
  const loc = useLocation();
  if (!session) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  return <>{children}</>;
}

/** Role/plant guard driven by routes.registry (TC-S00-06). */
function Guard({ route }: { route: RouteEntry }) {
  const session = useSession();
  if (!canAccess(route, session)) return <NotAvailablePage route={route} />;
  const El = route.element;
  return <El />;
}

export function AppRoutes() {
  const session = useSession();
  // Registries are read at render time so features (and tests) can register before mounting.
  const routes = listRoutes();
  const bare = routes.filter((r) => r.bare);
  const shell = routes.filter((r) => !r.bare);
  return (
    <Routes>
      <Route path="/login" element={session ? <Navigate to="/dashboard" replace /> : <LoginPage />} />
      <Route path="/" element={<Navigate to={session ? '/dashboard' : '/login'} replace />} />
      {bare.map((r) => (
        <Route key={r.id} path={r.path} element={<RequireSession><Guard route={r} /></RequireSession>} />
      ))}
      <Route element={<RequireSession><AppShell /></RequireSession>}>
        {shell.map((r) => (
          <Route key={r.id} path={r.path} element={<Guard route={r} />} />
        ))}
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

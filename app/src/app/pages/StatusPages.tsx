import { Link } from 'react-router-dom';
import { Compass, ShieldOff } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { useSession } from '@/api/session';
import { roleName } from '../roles';
import { theme } from '@/theme/theme.config';
import type { RouteEntry } from '../routes.registry';

function StatusCard({ icon, title, body, tone }: { icon: React.ReactNode; title: string; body: React.ReactNode; tone: 'warn' | 'info' }) {
  return (
    <div className="grid min-h-[60vh] place-items-center animate-enter">
      <div className="card relative w-full max-w-md overflow-hidden p-8 text-center">
        <div className="grid-dots pointer-events-none absolute inset-0 opacity-60" />
        <div className={`relative mx-auto mb-5 grid size-16 place-items-center rounded-2xl ${tone === 'warn' ? 'bg-warn-soft text-warn' : 'bg-brand-soft text-brand'}`}>
          {icon}
        </div>
        <h1 className="relative font-display text-[22px] font-bold">{title}</h1>
        <p className="relative mt-2 text-[14px] text-muted">{body}</p>
        <Link to="/dashboard" className={`${buttonVariants({ variant: 'primary' })} relative mt-6`}>Back to dashboard</Link>
      </div>
    </div>
  );
}

export function NotAvailablePage({ route }: { route?: RouteEntry }) {
  const s = useSession();
  const wrongPlant = route?.plants && s && !route.plants.includes(s.plant);
  return (
    <StatusCard tone="warn" icon={<ShieldOff className="size-7" />} title="Not available for your role"
      body={wrongPlant
        ? <>{route?.title ?? 'This screen'} exists only at {route!.plants!.map((p) => theme.plants[p].shortName).join(', ')}.</>
        : <>{route?.title ?? 'This screen'} is not part of the {s ? roleName(s.role) : ''} view. Switch role from the top bar to see it.</>} />
  );
}

export function NotFoundPage() {
  return <StatusCard tone="info" icon={<Compass className="size-7" />} title="Page not found" body="The page you are looking for doesn't exist or has moved." />;
}

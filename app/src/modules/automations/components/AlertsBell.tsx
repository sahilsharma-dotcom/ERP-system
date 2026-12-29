import { Link } from 'react-router-dom';
import { BellRing } from 'lucide-react';
import { useApi, useSession } from '@/api';
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from '@/components/ui/menu';
import { formatDateTime } from '@/lib/format';
import { automationsApi } from '../api';

/** Bell for automation alerts (reminders, payment due, tare...). Opening it marks them read. */
export function AlertsBell() {
  const s = useSession();
  const { data } = useApi(() => automationsApi.alerts(), [s?.plant, s?.role]);
  const n = data?.unread ?? 0;
  const items = (data?.items ?? []).slice(0, 8);
  return (
    <Menu onOpenChange={(open) => { if (open && n) void automationsApi.markAlertsRead(); }}>
      <MenuTrigger data-testid="automation-alerts" data-count={String(n)} aria-label={`Alerts: ${n} unread`}
        className="relative grid size-10 shrink-0 place-items-center rounded-xl border border-line bg-surface text-ink-2 shadow-[var(--shadow-card)] outline-none transition hover:border-line-strong hover:text-ink">
        <BellRing className="size-[18px]" />
        {n > 0 && (
          <span className="num absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-bad px-1 text-[11px] font-bold text-white ring-2 ring-surface">
            {n > 99 ? '99+' : n}
          </span>
        )}
      </MenuTrigger>
      <MenuContent label="Alerts" className="w-80">
        <MenuLabel>Alerts</MenuLabel>
        {items.length === 0 && <div className="px-2.5 py-3 text-[13px] text-muted">No alerts yet.</div>}
        {items.map((a) => (
          <MenuItem key={a.id} asChild>
            <Link to={a.link ?? '/automations'} className="flex flex-col items-start gap-0.5">
              <span className={a.readAt ? 'text-[13px] text-ink-2' : 'text-[13px] font-semibold text-ink'}>{a.message}</span>
              <span className="text-[11.5px] text-muted">{a.ruleTitle} · {formatDateTime(a.at)}</span>
            </Link>
          </MenuItem>
        ))}
        <MenuSeparator />
        <MenuItem asChild><Link to="/automations">Open automations</Link></MenuItem>
      </MenuContent>
    </Menu>
  );
}

import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Bell, Building2, CalendarClock, ChevronDown, Compass, LogOut, RotateCcw, Search, Sparkles, UserRound } from 'lucide-react';
import { api, useApi, useDataMode, useSession } from '@/api';
import { Menu, MenuContent, MenuItem, MenuLabel, MenuRadioGroup, MenuRadioItem, MenuSeparator, MenuTrigger } from '@/components/ui/menu';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { BrandLogo } from '@/components/BrandLogo';
import { listShellSlots } from '@/app/shell.registry';
import { ROLES, roleName, rolePerson } from '@/app/roles';
import { matchRoute } from '@/app/routes.registry';
import { theme } from '@/theme/theme.config';
import { shiftFor } from '@/lib/time';
import { formatDate } from '@/lib/format';
import { notify } from '@/lib/notify';
import { cn } from '@/lib/utils';
import type { PlantCode, RoleCode } from '@/types';

const triggerCls = 'flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-line bg-surface px-3 text-[13.5px] font-semibold text-ink shadow-[var(--shadow-card)] outline-none transition hover:border-line-strong focus-visible:ring-4 focus-visible:ring-brand/15 data-[state=open]:border-brand-line';

function PlantSwitcher({ compact }: { compact?: boolean }) {
  const s = useSession()!;
  const p = theme.plants[s.plant];
  return (
    <Menu>
      <MenuTrigger data-testid="plant-switcher" className={cn(triggerCls, compact && 'min-w-0 shrink gap-1.5 px-2')} aria-label={`Plant: ${p.shortName}`}>
        <span className={cn('grid size-6 place-items-center rounded-lg', s.plant === 'PLX' ? 'bg-brand-soft text-brand' : 'bg-accent/15 text-accent')}>
          <Building2 className="size-3.5" />
        </span>
        <span className={cn(compact && 'max-w-[96px] truncate')}>{p.shortName}</span>
        {!compact && <ChevronDown className="size-4 text-muted" />}
      </MenuTrigger>
      <MenuContent align="start" label="Switch plant" className="w-72">
        <MenuLabel>Switch plant</MenuLabel>
        <MenuRadioGroup value={s.plant} onValueChange={(v) => {
          api.session.switchPlant(v as PlantCode);
          notify.success(`Switched to ${theme.plants[v as PlantCode].shortName}`);
        }}>
          {(['PLX', 'PLM'] as const).map((code) => (
            <MenuRadioItem key={code} value={code}>
              <span className="flex flex-col">
                <span className="font-semibold text-ink">{theme.plants[code].shortName}</span>
                <span className="text-[12px] text-muted">{theme.plants[code].tagline}</span>
              </span>
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  );
}

function RoleSwitcher({ compact }: { compact?: boolean }) {
  const s = useSession()!;
  return (
    <Menu>
      <MenuTrigger data-testid="role-switcher" className={cn(triggerCls, compact && 'shrink-0 gap-1.5 px-2')} aria-label={`Role: ${roleName(s.role)}`}>
        <span className="grid size-6 place-items-center rounded-lg bg-violet-soft text-violet"><UserRound className="size-3.5" /></span>
        {!compact && <span>{roleName(s.role)}</span>}
        {!compact && <ChevronDown className="size-4 text-muted" />}
      </MenuTrigger>
      <MenuContent label="Switch role" className="w-72">
        <MenuLabel>View the app as</MenuLabel>
        <MenuRadioGroup value={s.role} onValueChange={(v) => api.session.switchRole(v as RoleCode)}>
          {ROLES.map((r) => (
            <MenuRadioItem key={r.code} value={r.code}>
              <span className="font-medium text-ink">{r.name}</span>
              <span className="text-[12px] text-muted"> · {r.person}</span>
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  );
}

function ApprovalsBell() {
  const s = useSession()!;
  const { data } = useApi(() => api.approvals.pendingCount(), [s.plant, s.role]);
  const count = data ?? 0;
  return (
    <Link to="/approvals" data-testid="approvals-bell" data-count={String(count)} aria-label={`Approvals: ${count} pending`}
      className="relative grid size-10 shrink-0 place-items-center rounded-xl border border-line bg-surface text-ink-2 shadow-[var(--shadow-card)] transition hover:border-line-strong hover:text-ink">
      <Bell className="size-[18px]" />
      {count > 0 && (
        <span className="num absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-[11px] font-bold text-white ring-2 ring-surface">
          {count > 99 ? '99+' : count}
        </span>
      )}
    </Link>
  );
}

type DataAction = 'reset' | 'demo' | 'fresh';

/** Confirm copy for each data action. `reset` re-loads the current mode. */
function dataConfirm(action: DataAction, mode: 'demo' | 'fresh') {
  const target = action === 'reset' ? mode : action;
  if (action === 'reset' && mode === 'demo') return {
    target, title: 'Reset demo data?', confirmLabel: 'Reset demo', done: 'Demo data reset',
    description: "This clears everything saved in this browser and re-loads the demo plant. You'll return to the plant picker.",
  };
  if (action === 'reset') return {
    target, title: 'Clear all entries?', confirmLabel: 'Clear entries', done: 'Entries cleared',
    description: "This deletes everything you entered. Plants, items, machines, dealers, customers and the price list stay. You'll return to the plant picker.",
  };
  if (target === 'fresh') return {
    target, title: 'Start fresh?', confirmLabel: 'Start fresh', done: 'Fresh start: no stock, documents or history',
    description: "This deletes the demo history and everything saved in this browser. You keep plants, items, machines, dealers, customers and the price list, with empty zones and document numbers back at 0001. You'll return to the plant picker.",
  };
  return {
    target, title: 'Load demo data?', confirmLabel: 'Load demo data', done: 'Demo data loaded',
    description: "This deletes everything you entered and loads the demo plant with 30 days of history. You'll return to the plant picker.",
  };
}

/** Small top-bar badge so nobody mistakes the empty fresh start for missing data. */
function DataModeBadge() {
  const mode = useDataMode();
  if (mode !== 'fresh') return null;
  return (
    <span data-testid="data-mode-badge" title="Fresh start: masters only, no demo history"
      className="flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-violet-soft px-2.5 text-[12px] font-semibold text-violet ring-1 ring-violet/20">
      <Sparkles className="size-3.5" /> Fresh start
    </span>
  );
}

function UserMenu() {
  const s = useSession()!;
  const nav = useNavigate();
  const mode = useDataMode();
  const [action, setAction] = useState<DataAction | null>(null);
  const [busy, setBusy] = useState(false);
  const c = dataConfirm(action ?? 'reset', mode);
  const person = rolePerson(s.role);
  const initials = person.split(' ').map((w) => w[0]).slice(0, 2).join('');
  return (
    <>
      <Menu>
        <MenuTrigger data-testid="user-menu" aria-label="User menu"
          className="grid size-10 shrink-0 place-items-center rounded-full brand-gradient text-[13px] font-bold text-white shadow-[var(--shadow-brand)] outline-none ring-offset-2 focus-visible:ring-4 focus-visible:ring-brand/20">
          {initials}
        </MenuTrigger>
        <MenuContent className="w-64">
          <div className="px-2.5 pb-2 pt-1.5">
            <div className="text-[14px] font-semibold text-ink">{person}</div>
            <div className="text-[12px] text-muted">{roleName(s.role)} · {theme.plants[s.plant].shortName}</div>
          </div>
          <MenuSeparator />
          <MenuLabel>Data</MenuLabel>
          <MenuRadioGroup value={mode} onValueChange={(v) => { if (v !== mode) setAction(v as DataAction); }}>
            <MenuRadioItem value="demo">
              <span className="flex flex-col">
                <span className="font-medium text-ink">Demo data</span>
                <span className="text-[12px] text-muted">30 days of seeded history</span>
              </span>
            </MenuRadioItem>
            <MenuRadioItem value="fresh">
              <span className="flex flex-col">
                <span className="font-medium text-ink">Fresh start</span>
                <span className="text-[12px] text-muted">Masters only, empty zones</span>
              </span>
            </MenuRadioItem>
          </MenuRadioGroup>
          <MenuSeparator />
          {mode === 'demo' && <MenuItem onSelect={() => { void api.demo.guide.start(); }}><Compass /> Start demo guide</MenuItem>}
          <MenuItem onSelect={() => setAction('reset')}><RotateCcw /> {mode === 'demo' ? 'Reset demo data' : 'Clear all entries'}</MenuItem>
          <MenuItem onSelect={() => { api.session.logout(); nav('/login'); }}><LogOut /> Sign out</MenuItem>
        </MenuContent>
      </Menu>
      <ConfirmDialog open={action !== null} onOpenChange={(o) => { if (!o) setAction(null); }} tone="danger" title={c.title}
        description={c.description} confirmLabel={c.confirmLabel} loading={busy}
        onConfirm={async () => {
          setBusy(true);
          await Promise.resolve(c.target === 'fresh' ? api.session.startFresh() : api.session.resetDemo());
          setBusy(false);
          setAction(null);
          nav('/login', { replace: true });
          notify.success(c.done);
        }} />
    </>
  );
}

function ShiftChip() {
  const { shift, shiftDate } = shiftFor();
  return (
    <div className="hidden shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-canvas px-3 py-2 text-[12.5px] font-medium text-ink-2 xl:flex">
      <CalendarClock className="size-4 text-muted" />
      <span>{formatDate(shiftDate)}</span>
      <span className="rounded-md bg-surface px-1.5 py-0.5 text-[11.5px] font-bold text-brand ring-1 ring-line">Shift {shift}</span>
    </div>
  );
}

export function Topbar({ mobile }: { mobile?: boolean }) {
  const loc = useLocation();
  const route = matchRoute(loc.pathname);
  const search = listShellSlots('topbar-search');
  return (
    <header data-testid="topbar" className="app-chrome glass sticky top-0 z-30 border-b border-line/70">
      <div className={cn('mx-auto flex h-16 max-w-[1480px] items-center px-4 md:px-8', mobile ? 'gap-2' : 'gap-2.5')}>
        {mobile ? <BrandLogo size={32} /> : (
          <div className="mr-auto min-w-0">
            <div className="truncate font-display text-[15px] font-bold text-ink">{route?.title ?? 'Pashupati ERP'}</div>
          </div>
        )}
        {mobile && <div className="mr-auto" />}
        {!mobile && (search.length ? search.map((sl) => <sl.component key={sl.id} />) : (
          <button type="button" disabled title="Global search arrives with S-B3"
            className="hidden h-10 w-64 items-center gap-2 rounded-xl border border-line bg-surface/70 px-3 text-[13px] text-faint lg:flex">
            <Search className="size-4" /> Search…
            <kbd className="ml-auto rounded-md border border-line px-1.5 text-[11px]">Ctrl K</kbd>
          </button>
        ))}
        {!mobile && <DataModeBadge />}
        <ShiftChip />
        <PlantSwitcher compact={mobile} />
        <RoleSwitcher compact={mobile} />
        {listShellSlots('topbar-actions').map((sl) => <sl.component key={sl.id} />)}
        <ApprovalsBell />
        <UserMenu />
      </div>
    </header>
  );
}

import { useEffect, useState, type ComponentType } from 'react';
import { useNavigate } from 'react-router-dom';
import * as D from '@radix-ui/react-dialog';
import { Command } from 'cmdk';
import {
  ArrowDown, ArrowUp, Boxes, Building2, ClipboardList, CornerDownLeft, DoorOpen, FileSignature, FileText, LayoutGrid, Loader2,
  PackageCheck, Receipt, ReceiptText, Scale, Search, SearchX, ShoppingBag, Users,
} from 'lucide-react';
import { api, useApi, useSession } from '@/api';
import { StatusChip } from '@/components/StatusChip';
import { theme } from '@/theme/theme.config';
import { cn } from '@/lib/utils';
import { highlight } from './logic';
import type { SearchGroupId, SearchHit } from './service';

const ICONS: Record<SearchGroupId, { icon: ComponentType<{ className?: string }>; tint: string }> = {
  receipts: { icon: ClipboardList, tint: 'bg-brand-soft text-brand' },
  gatePasses: { icon: DoorOpen, tint: 'bg-info-soft text-info' },
  lots: { icon: Boxes, tint: 'bg-violet-soft text-violet' },
  salesOrders: { icon: ShoppingBag, tint: 'bg-accent/15 text-accent' },
  invoices: { icon: ReceiptText, tint: 'bg-ok-soft text-ok' },
  parties: { icon: Users, tint: 'bg-ink/[0.06] text-ink-2' },
  purchaseOrders: { icon: FileText, tint: 'bg-brand-soft text-brand' },
  grns: { icon: PackageCheck, tint: 'bg-brand-soft text-brand' },
  bills: { icon: Receipt, tint: 'bg-warn-soft text-warn' },
  quotes: { icon: FileSignature, tint: 'bg-accent/15 text-accent' },
  screens: { icon: LayoutGrid, tint: 'bg-ink/[0.06] text-ink-2' },
  weighSlips: { icon: Scale, tint: 'bg-info-soft text-info' },
  vouchers: { icon: ReceiptText, tint: 'bg-brand-soft text-brand' },
};

const isMac = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return <kbd className={cn('inline-grid h-5 min-w-5 place-items-center rounded-md border border-line bg-surface px-1 font-sans text-[11px] font-semibold text-muted shadow-[0_1px_0_rgb(16_24_40/0.06)]', className)}>{children}</kbd>;
}

function Highlighted({ text, query, className }: { text: string; query: string; className?: string }) {
  const [a, b, c] = highlight(text, query);
  return <span className={className}>{a}{b && <mark className="rounded-[3px] bg-accent/25 px-px text-ink">{b}</mark>}{c}</span>;
}

/** Top-bar launcher + Ctrl/Cmd+K command palette (S-B3). Registered into the shell's 'topbar-search' slot. */
export function SearchLauncher() {
  const [open, setOpen] = useState(false);
  const mac = isMac();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      <button type="button" data-testid="global-search" onClick={() => setOpen(true)} aria-label="Search" aria-keyshortcuts="Control+K Meta+K"
        className="group hidden h-10 w-72 items-center gap-2 rounded-xl border border-line bg-surface/70 px-3 text-[13px] text-muted shadow-[var(--shadow-card)] outline-none transition hover:border-line-strong hover:bg-surface hover:text-ink-2 focus-visible:ring-4 focus-visible:ring-brand/15 lg:flex">
        <Search className="size-4 text-faint transition group-hover:text-brand" />
        <span className="truncate">Search docs, vehicles, parties…</span>
        <span className="ml-auto flex items-center gap-0.5"><Kbd>{mac ? '⌘' : 'Ctrl'}</Kbd><Kbd>K</Kbd></span>
      </button>
      <CommandPalette open={open} onOpenChange={setOpen} />
    </>
  );
}

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const nav = useNavigate();
  const session = useSession();
  const [q, setQ] = useState('');
  const { data } = useApi(() => (open ? api.search.query(q) : Promise.resolve(undefined)), [q, open, session?.plant, session?.role]);
  const pending = open && (!data || data.query !== q);
  const groups = data?.groups ?? [];

  const [sel, setSel] = useState('');
  useEffect(() => {
    if (!open) setQ('');
  }, [open]);
  // New results: highlight the best (first) hit so Enter always opens something sensible.
  const firstKey = groups[0]?.hits[0] ? `${groups[0].hits[0].group}:${groups[0].hits[0].id}` : '';
  useEffect(() => {
    setSel(firstKey);
  }, [data, firstKey]);

  const go = (h: SearchHit) => {
    if (pending) return; // never open a stale hit from the previous query
    onOpenChange(false);
    nav(h.path);
  };

  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-[60] bg-ink/25 backdrop-blur-[3px] animate-enter" />
        <D.Content data-testid="command-palette" aria-describedby={undefined}
          className="fixed left-1/2 top-[10vh] z-[61] w-[calc(100%-2rem)] max-w-[680px] -translate-x-1/2 overflow-hidden rounded-2xl border border-white/60 bg-white/80 shadow-[0_32px_80px_-20px_rgb(16_24_40/0.45),0_0_0_1px_rgb(16_24_40/0.06)] backdrop-blur-xl backdrop-saturate-150 animate-pop focus:outline-none">
          <D.Title className="sr-only">Search</D.Title>
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-brand/[0.07] to-transparent" />
          <Command shouldFilter={false} loop label="Global search" className="relative" value={sel} onValueChange={setSel}>
            <div className="flex items-center gap-3 border-b border-line/70 px-5">
              {pending && q ? <Loader2 className="size-5 shrink-0 animate-spin text-brand" /> : <Search className="size-5 shrink-0 text-brand" />}
              <Command.Input autoFocus value={q} onValueChange={setQ} placeholder="Search vehicle no., document no., party or screen…"
                className="h-16 w-full bg-transparent text-[16px] text-ink outline-none placeholder:text-faint" />
              <Kbd className="shrink-0">Esc</Kbd>
            </div>
            <Command.List data-pending={pending || undefined}
              className={cn('scrollbar-thin max-h-[min(60vh,520px)] overflow-y-auto overscroll-contain px-2 py-2 transition-opacity', pending && q && 'opacity-60')}>
              {!pending && q.trim() && groups.length === 0 && (
                <div className="flex flex-col items-center gap-2 px-6 py-12 text-center" data-testid="search-empty">
                  <div className="grid size-12 place-items-center rounded-2xl bg-gradient-to-b from-brand-soft to-surface text-brand ring-1 ring-brand-line/60"><SearchX className="size-5" /></div>
                  <p className="text-[14px] font-semibold text-ink">No matches for “{q.trim()}”</p>
                  <p className="max-w-xs text-[12.5px] text-muted">Try the last digits of a vehicle or document number, or part of a party name.</p>
                </div>
              )}
              {groups.map((g) => (
                <Command.Group key={g.id} heading={
                  <span className="flex items-center justify-between px-3 pb-1 pt-2.5">
                    <span className="eyebrow">{g.label}</span>
                    <span className="num text-[11px] font-semibold text-faint">{g.hits.length}</span>
                  </span>
                }>
                  {g.hits.map((h) => {
                    const { icon: Icon, tint } = ICONS[h.group];
                    const doc = h.group !== 'parties' && h.group !== 'screens';
                    return (
                      <Command.Item key={`${h.group}:${h.id}`} value={`${h.group}:${h.id}`} onSelect={() => go(h)} data-path={h.path}
                        className="group/item flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 outline-none transition-colors data-[selected=true]:bg-brand-soft data-[selected=true]:shadow-[inset_0_0_0_1px_rgb(15_118_110/0.14)]">
                        <span className={cn('grid size-9 shrink-0 place-items-center rounded-lg ring-1 ring-black/[0.03] [&_svg]:size-[17px]', tint)}><Icon /></span>
                        <span className="min-w-0 flex-1">
                          <Highlighted text={h.title} query={q} className={cn('block truncate text-[14px] font-semibold text-ink', doc && 'font-mono text-[13.5px] tracking-tight')} />
                          {h.subtitle && <Highlighted text={h.subtitle} query={q} className="block truncate text-[12.5px] text-muted" />}
                        </span>
                        {h.badge && <StatusChip status={h.badge} className="shrink-0" />}
                        <CornerDownLeft className="size-4 shrink-0 text-brand opacity-0 transition-opacity group-data-[selected=true]/item:opacity-100" />
                      </Command.Item>
                    );
                  })}
                </Command.Group>
              ))}
            </Command.List>
            <div className="flex items-center gap-4 border-t border-line/70 bg-canvas/60 px-5 py-2.5 text-[12px] text-muted">
              <span className="flex items-center gap-1.5"><Kbd><ArrowUp className="size-3" /></Kbd><Kbd><ArrowDown className="size-3" /></Kbd> navigate</span>
              <span className="flex items-center gap-1.5"><Kbd><CornerDownLeft className="size-3" /></Kbd> open</span>
              <span className="flex items-center gap-1.5"><Kbd>Esc</Kbd> close</span>
              {session && (
                <span className="ml-auto flex items-center gap-1.5 font-medium text-ink-2">
                  <Building2 className="size-3.5 text-brand" /> {theme.plants[session.plant].shortName}
                </span>
              )}
            </div>
          </Command>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

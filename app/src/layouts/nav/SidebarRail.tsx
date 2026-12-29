import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type FocusEvent, type KeyboardEvent } from 'react';
import type { NavGroup } from '@/app/nav.registry';
import { cn } from '@/lib/utils';
import { GroupBadge, NavGroupLinks, groupTone } from './NavGroupSection';
import { useNavGroups, type NavGroupView } from './useNavGroups';

const EDGE = 8;
/** Hover intent: leaving the icon or flyout closes it after this delay, cancelled by coming back. */
export const RAIL_CLOSE_DELAY_MS = 150;

/**
 * The flyout beside a rail icon. Fixed-positioned so the rail's scroll box does not clip it, and
 * kept inside the icon's list item so hover and focus treat icon and flyout as one target.
 * The left padding bridges the gap to the icon, so the pointer can cross without closing it.
 */
function RailFlyout({ group, anchor, id, onNavigate }: { group: NavGroupView; anchor: HTMLElement; id: string; onNavigate: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CSSProperties>({ visibility: 'hidden' });
  useLayoutEffect(() => {
    const a = anchor.getBoundingClientRect();
    const h = ref.current?.offsetHeight ?? 0;
    const top = Math.max(EDGE, Math.min(a.top, window.innerHeight - EDGE - h));
    setStyle({ top, left: a.right });
  }, [anchor, group.items.length]);
  return (
    <div ref={ref} style={style} className="fixed z-50 pl-2">
      <div className="scrollbar-thin max-h-[calc(100dvh-1rem)] w-60 overflow-y-auto rounded-2xl border border-line bg-surface p-2 shadow-lg motion-safe:animate-pop">
        <div className="px-3 pb-1.5 pt-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">{group.label}</div>
        <NavGroupLinks id={id} group={group} onNavigate={onNavigate} />
      </div>
    </div>
  );
}

/** One rail icon for a group; hover, focus or a click opens its flyout. */
function RailGroup({ group, open, onOpen, onClose }: { group: NavGroupView; open: boolean; onOpen: () => void; onClose: () => void }) {
  const Icon = group.icon;
  const flyoutId = useId();
  const btn = useRef<HTMLButtonElement>(null);
  // After Escape, focus goes back to the icon without reopening the flyout.
  const quiet = useRef(false);
  const item = useRef<HTMLLIElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Focus moving to another element closes it. A null target (a click on a link the browser does
  // not focus, or leaving the window) does not: that click must still reach the link.
  const onBlur = (e: FocusEvent) => {
    if (!e.relatedTarget || e.currentTarget.contains(e.relatedTarget as Node)) return;
    quiet.current = false;
    onClose();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || !open) return;
    e.stopPropagation();
    quiet.current = true;
    onClose();
    btn.current?.focus();
  };

  const cancelClose = () => clearTimeout(timer.current);
  const enter = () => { cancelClose(); onOpen(); };
  // The pointer left. Keep it open while focus is inside (keyboard use, or the icon was clicked).
  const leave = () => {
    cancelClose();
    timer.current = setTimeout(() => { if (!item.current?.contains(document.activeElement)) onClose(); }, RAIL_CLOSE_DELAY_MS);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!item.current?.contains(e.target as Node)) onClose(); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open, onClose]);

  return (
    <li ref={item} className="relative" data-nav-group={group.id} onMouseEnter={enter} onMouseLeave={leave} onPointerDown={cancelClose} onBlur={onBlur} onKeyDown={onKeyDown}>
      <button ref={btn} type="button" aria-label={group.label} aria-current={group.active ? 'true' : undefined}
        aria-haspopup="true" aria-expanded={open} aria-controls={open ? flyoutId : undefined}
        onFocus={() => { if (!quiet.current) onOpen(); }}
        onClick={onOpen}
        className={cn(
          'relative grid size-11 place-items-center rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-line',
          group.active ? 'bg-brand-soft/70' : open ? 'bg-canvas' : 'hover:bg-canvas',
        )}>
        {group.active && <span aria-hidden className="absolute -left-3 top-2 bottom-2 w-1 rounded-r-full brand-gradient" />}
        <span aria-hidden className={cn('grid size-8 place-items-center rounded-lg ring-1 ring-inset', groupTone(group))}>
          <Icon className="size-[18px]" />
        </span>
        <GroupBadge group={group} className="absolute -right-1 -top-1 h-4 min-w-4 px-1 text-[10px]" />
      </button>
      {open && btn.current && <RailFlyout group={group} anchor={btn.current} id={flyoutId} onNavigate={onClose} />}
    </li>
  );
}

/** The slim sidebar: one icon per visible group, each opening a flyout of the group's links. */
export function SidebarRail() {
  const { groups } = useNavGroups();
  const [openId, setOpenId] = useState<NavGroup | null>(null);
  return (
    <nav aria-label="Main" className="scrollbar-thin flex-1 overflow-y-auto px-3 pb-6 pt-1">
      <ul className="flex flex-col items-center gap-1.5">
        {groups.map((g) => (
          <RailGroup key={g.id} group={g} open={openId === g.id}
            onOpen={() => setOpenId(g.id)}
            onClose={() => setOpenId((cur) => (cur === g.id ? null : cur))} />
        ))}
      </ul>
    </nav>
  );
}

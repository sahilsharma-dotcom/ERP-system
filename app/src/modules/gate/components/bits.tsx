import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownToLine, ArrowUpFromLine, FileText, Recycle, RotateCcw } from 'lucide-react';
import { useSession } from '@/api';
import { canAccess, matchRoute } from '@/app/routes.registry';
import { roleName } from '@/app/roles';
import { formatDuration, minutesBetween } from '@/lib/time';
import { cn } from '@/lib/utils';
import type { GatePassType, RoleCode, Session } from '@/types';
import type { DocKind, LinkedDoc } from '../service';

/** Tick interval for the live elapsed counters (tests may shorten it). */
export const gateClock = { tickMs: 20000 };

export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), gateClock.tickMs);
    return () => clearInterval(t);
  }, []);
  return now;
}

export function Elapsed({ since, className }: { since: string; className?: string }) {
  const now = useNow();
  return <span data-testid="elapsed" className={cn('num', className)}>{formatDuration(minutesBetween(since, now))}</span>;
}

const TYPE_STYLE: Record<GatePassType, { label: string; cls: string; bar: string; Icon: typeof ArrowDownToLine }> = {
  INWARD: { label: 'Inward', cls: 'bg-info-soft text-info ring-info/20', bar: 'bg-info', Icon: ArrowDownToLine },
  OUTWARD: { label: 'Outward', cls: 'bg-brand-soft text-brand-strong ring-brand/20', bar: 'bg-brand', Icon: ArrowUpFromLine },
  RETURNABLE: { label: 'Returnable', cls: 'bg-violet-soft text-violet ring-violet/20', bar: 'bg-violet', Icon: RotateCcw },
  SCRAP: { label: 'Scrap', cls: 'bg-warn-soft text-warn ring-warn/20', bar: 'bg-warn', Icon: Recycle },
};

export const typeBar = (t: GatePassType) => TYPE_STYLE[t].bar;

/** S-80 AC3: gate pass type badge (Inward / Outward / Returnable / Scrap). */
export function TypeBadge({ type, className }: { type: GatePassType; className?: string }) {
  const s = TYPE_STYLE[type];
  return (
    <span data-testid="type-badge" className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-semibold ring-1 ring-inset [&_svg]:size-3', s.cls, className)}>
      <s.Icon /> {s.label}
    </span>
  );
}

export const TYPE_OPTIONS = (Object.keys(TYPE_STYLE) as GatePassType[]).map((t) => ({ value: t, label: TYPE_STYLE[t].label }));

const DOC_PATHS: Record<DocKind, string[]> = {
  SCRAP_RECEIPT: ['/procurement/receipts/:id'],
  GRN: ['/procurement/grn/:id', '/purchasing/grn/:id', '/purchasing/grns/:id'],
  PO: ['/procurement/po/:id', '/purchasing/po/:id', '/purchasing/pos/:id'],
  DISPATCH: ['/sales/dispatches/:id', '/sales/dispatch/:id'],
  INVOICE: ['/sales/invoices/:id'],
  SCRAP_INVOICE: ['/sales/invoices/:id', '/sales/scrap-invoices/:id'],
  SCRAP_SALE: ['/sales/scrap-sales/:id'],
};

/** The screen that shows a linked document, if one is registered and open to this session. */
export function docPath(doc: LinkedDoc, session: Session | null): string | undefined {
  for (const p of DOC_PATHS[doc.kind]) {
    const path = p.replace(':id', doc.id);
    const r = matchRoute(path);
    if (r && canAccess(r, session)) return path;
  }
  return undefined;
}

export function DocLink({ doc, className }: { doc: LinkedDoc; className?: string }) {
  const session = useSession();
  const to = docPath(doc, session);
  const body = <><FileText className="size-3.5 shrink-0 opacity-60" /><span className="num">{doc.no}</span></>;
  const cls = cn('inline-flex items-center gap-1 text-[12.5px] font-medium', className);
  if (!to) return <span className={cn(cls, 'text-ink-2')} title={doc.label}>{body}</span>;
  return <Link to={to} title={`Open ${doc.label}`} onClick={(e) => e.stopPropagation()} className={cn(cls, 'text-brand hover:underline')}>{body}</Link>;
}

export const approverLabel = (r?: string) => (r ? roleName(r as RoleCode) : '—');

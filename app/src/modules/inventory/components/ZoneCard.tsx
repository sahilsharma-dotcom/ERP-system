import { Factory, Lock, PackageCheck, Recycle, Warehouse, Wrench, Container, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatDate, formatMT, formatNumber } from '@/lib/format';
import type { ZoneSummary } from '../api';
import type { ZoneCode } from '@/types';

const ZONE_LOOK: Record<ZoneCode, { icon: LucideIcon; tint: string; bar: string; glow: string }> = {
  BALE_YARD: { icon: Warehouse, tint: 'bg-info-soft text-info', bar: 'from-info/70 to-info', glow: 'from-info/10' },
  RM_STORE: { icon: Container, tint: 'bg-info-soft text-info', bar: 'from-info/70 to-info', glow: 'from-info/10' },
  WIP: { icon: Factory, tint: 'bg-violet-soft text-violet', bar: 'from-violet/70 to-violet', glow: 'from-violet/10' },
  FG_GODOWN: { icon: PackageCheck, tint: 'bg-ok-soft text-ok', bar: 'from-ok/70 to-ok', glow: 'from-ok/10' },
  SCRAP_YARD: { icon: Recycle, tint: 'bg-warn-soft text-warn', bar: 'from-warn/70 to-warn', glow: 'from-warn/10' },
  STORES: { icon: Wrench, tint: 'bg-brand-soft text-brand', bar: 'from-brand/70 to-brand', glow: 'from-brand/10' },
};

export const zoneLook = (code: ZoneCode) => ZONE_LOOK[code] ?? ZONE_LOOK.STORES;

/** S-40 zone card: total MT, item count and an indicative fill bar. */
export function ZoneCard({ zone, selected, onSelect }: { zone: ZoneSummary; selected?: boolean; onSelect?: () => void }) {
  const look = zoneLook(zone.code);
  const Icon = look.icon;
  const fill = zone.capacityKg ? Math.min(100, (zone.onHandKg / zone.capacityKg) * 100) : 0;
  const heldPct = zone.onHandKg > 0 ? (zone.heldKg / zone.onHandKg) * fill : 0;
  const mt = formatMT(zone.onHandKg);
  return (
    <button
      type="button"
      data-testid={`zone-card-${zone.code}`}
      aria-pressed={!!selected}
      aria-label={`${zone.name}: ${mt} · ${zone.items} items`}
      onClick={onSelect}
      className={cn(
        'card card-hover group relative flex flex-col overflow-hidden p-4 text-left ring-2 ring-transparent transition-all',
        selected && 'ring-brand/70 shadow-[var(--shadow-lift)]',
      )}
    >
      <div className={cn('pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b to-transparent opacity-80', look.glow)} />
      <div className="relative flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="eyebrow text-muted">Zone</p>
          <h3 className="mt-0.5 truncate font-display text-[15px] font-semibold text-ink">{zone.name}</h3>
        </div>
        <div className={cn('grid size-9 shrink-0 place-items-center rounded-xl [&_svg]:size-[18px]', look.tint)}>
          <Icon />
        </div>
      </div>
      <p className="relative mt-3 flex flex-wrap items-baseline gap-x-1.5 text-[13px] text-muted">
        <span className="num font-display text-[26px] font-bold leading-none tracking-tight text-ink">{mt}</span>{' '}
        <span>·</span>{' '}
        <span className="num font-medium text-ink-2">{zone.items} items</span>
      </p>
      <div className="relative mt-4">
        <div className="relative h-2 overflow-hidden rounded-full bg-ink/[0.06]" role="meter" aria-label={`${zone.name} fill`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(fill)}>
          <div className={cn('absolute inset-y-0 left-0 rounded-full bg-gradient-to-r transition-[width] duration-700', look.bar)} style={{ width: `${fill}%` }} />
          {heldPct > 0 && (
            <div className="absolute inset-y-0 rounded-r-full bg-[repeating-linear-gradient(135deg,rgb(217_119_6/0.85)_0_3px,rgb(217_119_6/0.35)_3px_6px)]"
              style={{ left: `${fill - heldPct}%`, width: `${heldPct}%` }} />
          )}
        </div>
        <div className="mt-2 flex items-center justify-between text-[11.5px] text-muted">
          <span className="num">{zone.capacityKg ? `${formatNumber(fill, 0)}% of ~${formatNumber(zone.capacityKg / 1000, 0)} MT` : '—'}</span>
          {zone.heldKg > 0 ? (
            <span className="num inline-flex items-center gap-1 font-semibold text-warn"><Lock className="size-3" /> {formatMT(zone.heldKg)} held</span>
          ) : zone.countLines > 0 ? (
            <span className="num">{zone.countLines} counted lines</span>
          ) : (
            <span>{zone.lastMovementAt ? `Moved ${formatDate(zone.lastMovementAt)}` : 'No movements'}</span>
          )}
        </div>
      </div>
    </button>
  );
}

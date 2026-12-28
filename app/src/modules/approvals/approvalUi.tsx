import { BadgePercent, FileCheck2, IndianRupee, Truck, type LucideIcon } from 'lucide-react';
import { formatINR, formatKg, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { ApprovalItem } from '@/types';

const ICONS: Record<string, { icon: LucideIcon; cls: string }> = {
  SCRAP_RATE: { icon: IndianRupee, cls: 'bg-accent-soft text-[color-mix(in_oklab,var(--accent)_70%,black)]' },
  SALES_DISCOUNT: { icon: BadgePercent, cls: 'bg-violet-soft text-violet' },
  GATE_PASS: { icon: Truck, cls: 'bg-info-soft text-info' },
};

export function TypeIcon({ type, className }: { type: string; className?: string }) {
  const m = ICONS[type] ?? { icon: FileCheck2, cls: 'bg-brand-soft text-brand' };
  const I = m.icon;
  return (
    <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl [&_svg]:size-[18px]', m.cls, className)}>
      <I />
    </span>
  );
}

export function formatKeyValue(a: Pick<ApprovalItem, 'keyValue' | 'keyValueKind'>): string {
  const v = a.keyValue;
  if (typeof v === 'string') return v;
  if (a.keyValueKind === 'INR') return formatINR(v);
  if (a.keyValueKind === 'KG') return formatKg(v);
  return formatNumber(v, Number.isInteger(v) ? 0 : 2);
}

/** Age chip tone: fresh (< 2 h), ageing (< 24 h), overdue. */
export const ageTone = (mins: number): string =>
  mins < 120 ? 'bg-ink/[0.05] text-ink-2' : mins < 1440 ? 'bg-warn-soft text-warn' : 'bg-bad-soft text-bad';

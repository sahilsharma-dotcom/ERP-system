import { useEffect, useState, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import { Badge } from '@/components/ui/misc';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { ProStageView } from '../pro.service';

/** Width of an element (recharts without ResponsiveContainer; jsdom-safe fallback). Callback ref, so late-mounted charts are measured. */
export function useWidth<T extends HTMLElement>(fallback = 640): [(el: T | null) => void, number] {
  const [el, setEl] = useState<T | null>(null);
  const [w, setW] = useState(fallback);
  useEffect(() => {
    if (!el) return;
    const measure = () => setW(el.clientWidth || fallback);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el, fallback]);
  return [setEl, w];
}

/** "Normal" PO badge vs the post-facto scrap PO badge (TC-S61-07). */
export function PoKindBadge({ postFacto }: { postFacto: boolean }) {
  return postFacto ? <Badge tone="brand">Post-facto</Badge> : <Badge tone="neutral">Pre-facto</Badge>;
}

export function Stat({ label, value, hint, className }: { label: string; value: ReactNode; hint?: ReactNode; className?: string }) {
  return (
    <div className={cn('rounded-xl border border-line bg-canvas/60 px-3.5 py-2.5', className)}>
      <div className="eyebrow">{label}</div>
      <div className="num mt-0.5 font-display text-[16px] font-bold text-ink">{value}</div>
      {hint && <div className="mt-0.5 text-[12px] text-muted">{hint}</div>}
    </div>
  );
}

/** S-63 AC4: Fabric → Lamination → Printing → Stitching → Baled, each "done / required". */
export function StageProgress({ stages }: { stages: ProStageView[] }) {
  return (
    <ol data-testid="pro-progress" aria-label="Stage progress" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
      {stages.map((s, i) => {
        const started = s.done > 0;
        return (
          <li key={s.stage} data-testid={`progress-${s.stage}`} className={cn('relative rounded-2xl border p-3.5 transition-all',
            s.complete ? 'border-ok/30 bg-ok-soft/50' : started ? 'border-brand-line bg-brand-soft/40' : 'border-line bg-surface')}>
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                <span className={cn('grid size-6 place-items-center rounded-full text-[11px] font-bold',
                  s.complete ? 'bg-ok text-white' : started ? 'brand-gradient text-white' : 'bg-ink/[0.06] text-muted')}>
                  {s.complete ? <Check className="size-3.5" /> : i + 1}
                </span>
                {s.label}
              </span>
              <span className="num text-[12px] font-semibold text-muted">{formatNumber(s.pct, s.pct % 1 ? 1 : 0)}%</span>
            </div>
            <div className="num mt-2.5 text-[13px] text-ink-2">
              <span data-testid={`progress-${s.stage}-text`}>
                <b className="font-display text-[15px] text-ink">{formatNumber(s.done, s.unit === 'kg' ? 1 : 0)}</b> / {formatNumber(s.required, s.unit === 'kg' ? 1 : 0)} {s.unit}
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-ink/[0.07]">
              <div className={cn('h-full rounded-full transition-all duration-700', s.complete ? 'bg-ok' : 'brand-gradient')} style={{ width: `${s.pct}%` }} />
            </div>
            {s.over > 0 && <div className="mt-2"><Badge tone="warn">Over by {formatNumber(s.over)} {s.unit}</Badge></div>}
          </li>
        );
      })}
    </ol>
  );
}

/** Thin labelled progress meter. */
export function Meter({ pct, tone = 'brand', className }: { pct: number; tone?: 'brand' | 'ok' | 'warn'; className?: string }) {
  return (
    <div className={cn('h-1.5 w-full overflow-hidden rounded-full bg-ink/[0.07]', className)} role="meter" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className={cn('h-full rounded-full transition-all duration-700', tone === 'ok' ? 'bg-ok' : tone === 'warn' ? 'bg-warn' : 'brand-gradient')} style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
    </div>
  );
}

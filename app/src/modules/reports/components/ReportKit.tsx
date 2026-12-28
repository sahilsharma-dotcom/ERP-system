import { useLayoutEffect, useState, type ReactNode } from 'react';
import { CalendarRange, Download, Printer } from 'lucide-react';
import { useSession } from '@/api';
import type { Column } from '@/components/DataTable';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/tabs';
import { theme } from '@/theme/theme.config';
import { formatDate, formatDateTime } from '@/lib/format';
import { today } from '@/lib/time';
import { cn } from '@/lib/utils';
import { RANGE_PRESETS, rangeForPreset, toCsv, type DateRange, type RangePreset } from '../logic';

/** Chart palette: brand teal first, then the validated categorical order (same as the dashboard). */
export const SERIES = ['#0d9488', '#f59e0b', '#257de0', '#ee7fac', '#6a4ce2', '#008a17', '#ec4647'];
export const INK = '#0b1220';
export const MUTED = '#667085';
export const GRID = '#eef1f5';
export const TARGET = '#2b3445';
export const axisTick = { fontSize: 11, fill: MUTED } as const;

/** Date-range state with presets (default: last 30 days). */
export function useReportRange(initial: Exclude<RangePreset, 'CUSTOM'> = '30D') {
  const t = today();
  const [preset, setPreset] = useState<RangePreset>(initial);
  const [range, setRange] = useState<DateRange>(() => rangeForPreset(initial, t));
  return {
    preset, range,
    choose: (p: RangePreset) => {
      setPreset(p);
      if (p !== 'CUSTOM') setRange(rangeForPreset(p, t));
    },
    set: (r: Partial<DateRange>) => {
      setPreset('CUSTOM');
      setRange((x) => ({ ...x, ...r }));
    },
  };
}

export function RangeBar({ ctl }: { ctl: ReturnType<typeof useReportRange> }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Segmented size="sm" value={ctl.preset} onChange={ctl.choose} options={RANGE_PRESETS} />
      <div className="flex items-center gap-1.5">
        <label htmlFor="rep-from" className="sr-only">From</label>
        <Input id="rep-from" type="date" aria-label="From" className="h-9 w-[150px] text-[13px]" value={ctl.range.from} max={ctl.range.to}
          onChange={(e) => e.target.value && ctl.set({ from: e.target.value })} />
        <span className="text-faint">→</span>
        <label htmlFor="rep-to" className="sr-only">To</label>
        <Input id="rep-to" type="date" aria-label="To" className="h-9 w-[150px] text-[13px]" value={ctl.range.to} min={ctl.range.from}
          onChange={(e) => e.target.value && ctl.set({ to: e.target.value })} />
      </div>
    </div>
  );
}

/** One filter row above the report (hidden in print). */
export function FilterBar({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div data-testid="report-filters" className={cn('no-print card flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3', className)}>
      {children}
    </div>
  );
}

export function FilterField({ label, htmlFor, children }: { label: string; htmlFor: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={htmlFor} className="text-[12.5px] font-medium text-muted">{label}</label>
      {children}
    </div>
  );
}

/** Build and download a CSV from the same column defs the table renders (plus optional extra rows, e.g. totals). */
export function exportCsv<T>(name: string, columns: Column<T>[], rows: T[], extra: (string | number | null | undefined)[][] = []): void {
  const cols = columns.filter((c) => c.csv !== false);
  const text = toCsv(cols.map((c) => c.header), [
    ...rows.map((r) => cols.map((c) => (typeof c.csv === 'function' ? c.csv(r) : c.accessor(r)))),
    ...extra,
  ]);
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function ReportActions({ onCsv, disabled }: { onCsv: () => void; disabled?: boolean }) {
  return (
    <div className="no-print flex items-center gap-2">
      <Button variant="secondary" onClick={onCsv} disabled={disabled}><Download /> Export CSV</Button>
      <Button variant="secondary" onClick={() => window.print()}><Printer /> Print</Button>
    </div>
  );
}

/** Print-only heading: plant, report title and range (the app chrome and filters are hidden in print). */
export function PrintHeading({ title, range, note }: { title: string; range: DateRange; note?: string }) {
  const s = useSession();
  const p = s ? theme.plants[s.plant] : undefined;
  return (
    <div data-testid="print-heading" className="hidden border-b border-line pb-3 print:block">
      <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">{p?.legalName}</div>
      <div className="font-display text-[20px] font-bold text-ink">{title}</div>
      <div className="text-[12px] text-ink-2">{formatDate(range.from)} – {formatDate(range.to)}{note ? ` · ${note}` : ''} · printed {formatDateTime(new Date())}</div>
    </div>
  );
}

export function RangeChip({ range }: { range: DateRange }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-lg bg-brand-soft px-2 py-0.5 text-[12.5px] font-semibold text-brand-strong">
      <CalendarRange className="size-3.5" />{formatDate(range.from)} – {formatDate(range.to)}
    </span>
  );
}

/** Totals row for DataTable's footer, aligned to the given columns. */
export function TotalsRow<T>({ columns, cells, label = 'Total' }: { columns: Column<T>[]; cells: Record<string, ReactNode>; label?: string }) {
  return (
    <tr data-testid="totals-row">
      {columns.map((c, i) => (
        <td key={c.key} className={cn('px-4 py-3 text-[13.5px]', c.align === 'right' && 'num text-right', c.className)}>
          {cells[c.key] ?? (i === 0 ? label : '')}
        </td>
      ))}
    </tr>
  );
}

/** Measure a container's width for fixed-size recharts (works in jsdom with a fallback). */
export function useChartWidth(fallback = 640) {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    if (!el) return;
    const read = () => setW(el.getBoundingClientRect().width);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return [setEl, w > 0 ? Math.floor(w) : fallback] as const;
}

export function ChartTooltipBox({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-surface/95 px-3 py-2 shadow-[var(--shadow-pop)] backdrop-blur">
      <div className="text-[12px] font-semibold text-ink">{title}</div>
      <div className="num mt-0.5 space-y-0.5 text-[12px] text-ink-2">{children}</div>
    </div>
  );
}

export function LegendDot({ color, label }: { color: string; label: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] text-ink-2">
      <span className="size-2.5 rounded-[3px]" style={{ background: color }} />{label}
    </span>
  );
}

export type StatTone = 'brand' | 'ok' | 'warn' | 'bad' | 'info' | 'violet' | 'accent';
const toneCls: Record<StatTone, string> = {
  brand: 'bg-brand-soft text-brand', ok: 'bg-ok-soft text-ok', warn: 'bg-warn-soft text-warn', bad: 'bg-bad-soft text-bad',
  info: 'bg-info-soft text-info', violet: 'bg-violet-soft text-violet', accent: 'bg-accent/15 text-accent',
};

/** KPI summary tile for preformatted values (₹, durations, text). */
export function StatTile({ label, value, sub, icon, tone = 'brand', testId }: { label: string; value: ReactNode; sub?: ReactNode; icon?: ReactNode; tone?: StatTone; testId?: string }) {
  return (
    <div data-testid={testId ?? 'stat-tile'} className="card relative overflow-hidden p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[12.5px] font-medium text-muted">{label}</p>
        {icon && <div className={cn('grid size-8 place-items-center rounded-lg [&_svg]:size-4', toneCls[tone])}>{icon}</div>}
      </div>
      <div className="num mt-2 truncate font-display text-[26px] font-bold leading-none tracking-tight text-ink">{value}</div>
      {sub && <div className="mt-2.5 min-h-5 text-[12px] text-muted">{sub}</div>}
    </div>
  );
}

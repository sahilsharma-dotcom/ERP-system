// Day Book, GST input register and RCM register screens (ticket 09). Each exports exactly what it shows.
import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BookOpen, Receipt, Scale } from 'lucide-react';
import { api, useApi } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { EmptyState, ErrorState } from '@/components/EmptyState';
import { downloadCsv } from '@/components/DataTable';
import { Card } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';
import { Badge, Skeleton } from '@/components/ui/misc';
import { Button } from '@/components/ui/button';
import { formatDate, formatNumber } from '@/lib/format';
import { today } from '@/lib/time';
import { cn } from '@/lib/utils';
import { dayBookCsv, docTypeLabel, gstInputCsv, rcmCsv, type CsvTable } from '../registers.csv';
import type { GstRow } from '../registers.service';

const n2 = (n: number) => formatNumber(n, 2);
const thisMonth = () => today().slice(0, 7);

function useParam(key: string, fallback: () => string): [string, (v: string) => void] {
  const [search, setSearch] = useSearchParams();
  const value = search.get(key) || fallback();
  return [value, (v) => {
    const next = new URLSearchParams(search);
    if (v) next.set(key, v); else next.delete(key);
    setSearch(next, { replace: true });
  }];
}

const exportTable = (t: CsvTable) => downloadCsv(t.name, t.header, t.lines);

interface Col<T> { header: string; cell: (r: T) => ReactNode; right?: boolean; testId?: string }

function RegisterTable<T extends { key: string }>({ cols, rows, foot, struck, empty }: {
  cols: Col<T>[]; rows: T[]; foot: ReactNode; struck?: (r: T) => boolean; empty: ReactNode;
}) {
  return (
    <Card className="overflow-hidden">
      <div className="scrollbar-thin overflow-x-auto">
        <table className="w-full border-collapse text-[13.5px]">
          <thead>
            <tr className="border-b border-line bg-canvas/60 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted">
              {cols.map((c) => <th key={c.header} scope="col" className={cn('whitespace-nowrap px-4 py-2.5', c.right ? 'text-right' : 'text-left')}>{c.header}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} data-testid="register-row" data-cancelled={struck?.(r) ? 'true' : undefined}
                className={cn('border-b border-line/70 hover:bg-brand-soft/40', struck?.(r) && 'text-muted line-through opacity-60')}>
                {cols.map((c) => <td key={c.header} data-testid={c.testId} className={cn('px-4 py-2.5', c.right ? 'num text-right' : 'text-ink-2')}>{c.cell(r)}</td>)}
              </tr>
            ))}
          </tbody>
          {rows.length > 0 && <tfoot>{foot}</tfoot>}
        </table>
      </div>
      {rows.length === 0 && empty}
    </Card>
  );
}

const DocLink = ({ href, label }: { href?: string; label: string }) =>
  href ? <Link to={href} className="num whitespace-nowrap font-medium text-brand hover:underline">{label}</Link> : <span className="num whitespace-nowrap">{label}</span>;

const footCls = 'border-t border-line-strong bg-canvas/60 font-semibold text-ink';

// ───────────────────────────── Day Book ─────────────────────────────

export function DayBookPage() {
  const [date, setDate] = useParam('date', today);
  const q = useApi(() => api.accounts.dayBook(date), [date]);
  const b = q.data;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Accounts" title="Day Book" subtitle="Every voucher and automatic posting of the day"
        actions={<Button variant="secondary" onClick={() => b && exportTable(dayBookCsv(b))} disabled={!b?.rows.length}>Export CSV</Button>} />
      <Card className="flex flex-wrap items-end gap-4 p-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="daybook-date">Date</Label>
          <Input id="daybook-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
      </Card>
      {q.error && <ErrorState message={q.error.message} onRetry={q.reload} />}
      {!b ? <Skeleton className="h-48 rounded-2xl" /> : (
        <RegisterTable rows={b.rows} struck={(r) => r.cancelled}
          cols={[
            { header: 'Type', cell: (r) => <Badge tone={r.auto ? 'info' : 'brand'}>{docTypeLabel(r.type)}</Badge> },
            { header: 'No.', cell: (r) => <DocLink href={r.href} label={r.no ?? r.sourceId} /> },
            { header: 'Party', cell: (r) => r.party ?? '' },
            { header: 'Narration', cell: (r) => r.narration ?? '' },
            { header: 'Entry', cell: (r) => (r.cancelled ? 'Cancelled' : r.auto ? 'Automatic' : 'Voucher') },
            { header: 'Amount', right: true, testId: 'daybook-amount', cell: (r) => n2(r.amount) },
          ]}
          foot={<tr className={footCls}><td className="px-4 py-3" colSpan={5}>Total for {formatDate(b.date)}</td><td data-testid="daybook-total" className="num px-4 py-3 text-right">{n2(b.total)}</td></tr>}
          empty={<EmptyState icon={<BookOpen />} message="No entries on this date" className="border-0" />} />
      )}
    </div>
  );
}

// ───────────────────────────── GST registers ─────────────────────────────

const gstCols = (): Col<GstRow>[] => [
  { header: 'Date', cell: (r) => <span className="num whitespace-nowrap">{formatDate(r.date)}</span> },
  { header: 'Doc', cell: (r) => <div className="flex flex-col"><DocLink href={r.href} label={r.no ?? r.sourceId} /><span className="text-[11.5px] text-muted">{docTypeLabel(r.sourceType)}</span></div> },
  { header: 'Party', cell: (r) => r.party },
  { header: 'GSTIN', cell: (r) => <span className="num">{r.gstin ?? '—'}</span> },
  { header: 'Bill no / date', cell: (r) => <span className="whitespace-nowrap">{r.billNo} · {formatDate(r.billDate)}</span> },
  { header: 'Taxable', right: true, cell: (r) => n2(r.taxable) },
  { header: 'CGST', right: true, cell: (r) => n2(r.cgst) },
  { header: 'SGST', right: true, cell: (r) => n2(r.sgst) },
  { header: 'IGST', right: true, cell: (r) => n2(r.igst) },
];

function MonthBar({ month, setMonth, children }: { month: string; setMonth: (v: string) => void; children?: ReactNode }) {
  return (
    <Card className="flex flex-wrap items-end gap-6 p-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="register-month">Month</Label>
        <Input id="register-month" type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
      </div>
      {children}
    </Card>
  );
}

const Stat = ({ label, value, testId }: { label: string; value: number; testId: string }) => (
  <div className="flex flex-col"><span className="eyebrow">{label}</span><span data-testid={testId} className="num text-lg font-semibold text-ink">{n2(value)}</span></div>
);

export function GstInputRegisterPage() {
  const [month, setMonth] = useParam('month', thisMonth);
  const q = useApi(() => api.accounts.gstInputRegister(month), [month]);
  const g = q.data;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Accounts" title="GST input register" subtitle="Purchase bills, Self-invoices and Direct expenses booked in the month"
        actions={<Button variant="secondary" onClick={() => g && exportTable(gstInputCsv(g))} disabled={!g?.rows.length}>Export CSV</Button>} />
      <MonthBar month={month} setMonth={setMonth}>
        {g && <><Stat label="Eligible input credit" value={g.totals.eligibleTax} testId="gst-eligible" /><Stat label="Not eligible" value={g.totals.ineligibleTax} testId="gst-ineligible" /><Stat label="Under RCM" value={g.totals.rcmTax} testId="gst-rcm" /></>}
      </MonthBar>
      {q.error && <ErrorState message={q.error.message} onRetry={q.reload} />}
      {!g ? <Skeleton className="h-48 rounded-2xl" /> : (
        <RegisterTable rows={g.rows}
          cols={[...gstCols(),
            { header: 'RCM', cell: (r) => (r.rcm ? <Badge tone="warn">Y</Badge> : 'N') },
            { header: 'Eligible', testId: 'gst-eligible-flag', cell: (r) => (r.eligible ? <Badge tone="ok">Y</Badge> : <Badge tone="bad">N</Badge>) }]}
          foot={<tr className={footCls}><td className="px-4 py-3" colSpan={5}>Total</td>
            {[g.totals.taxable, g.totals.cgst, g.totals.sgst, g.totals.igst].map((v, i) => <td key={i} data-testid="gst-total" className="num px-4 py-3 text-right">{n2(v)}</td>)}
            <td colSpan={2} /></tr>}
          empty={<EmptyState icon={<Receipt />} message="No GST input booked in this month" className="border-0" />} />
      )}
    </div>
  );
}

export function RcmRegisterPage() {
  const [month, setMonth] = useParam('month', thisMonth);
  const q = useApi(() => api.accounts.rcmRegister(month), [month]);
  const g = q.data;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Accounts" title="RCM register" subtitle="Reverse-charge tax to pay in cash for the month"
        actions={<Button variant="secondary" onClick={() => g && exportTable(rcmCsv(g))} disabled={!g?.rows.length}>Export CSV</Button>} />
      <MonthBar month={month} setMonth={setMonth}>
        {g && <Stat label="RCM liability" value={g.totals.tax} testId="rcm-liability" />}
      </MonthBar>
      {q.error && <ErrorState message={q.error.message} onRetry={q.reload} />}
      {!g ? <Skeleton className="h-48 rounded-2xl" /> : (
        <RegisterTable rows={g.rows}
          cols={[...gstCols(), { header: 'RCM liability', right: true, testId: 'rcm-tax', cell: (r) => n2(r.tax) }]}
          foot={<tr className={footCls}><td className="px-4 py-3" colSpan={5}>Total</td>
            {[g.totals.taxable, g.totals.cgst, g.totals.sgst, g.totals.igst, g.totals.tax].map((v, i) => <td key={i} data-testid="rcm-total" className="num px-4 py-3 text-right">{n2(v)}</td>)}</tr>}
          empty={<EmptyState icon={<Scale />} message="No reverse-charge tax in this month" className="border-0" />} />
      )}
    </div>
  );
}

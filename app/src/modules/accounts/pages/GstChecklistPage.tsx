// Month-end GST checklist screen (ticket 22, story 72).
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, CircleAlert } from 'lucide-react';
import { api, useApi } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { ErrorState } from '@/components/EmptyState';
import { Card } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';
import { Badge, Skeleton } from '@/components/ui/misc';
import { formatDate, formatNumber } from '@/lib/format';
import { today } from '@/lib/time';
import type { GstCheck } from '../gstChecklist.service';

const n2 = (n: number) => formatNumber(n, 2);

function Total({ testId, label, value, sub, href, linkLabel }: { testId: string; label: string; value: number; sub?: string; href: string; linkLabel: string }) {
  return (
    <Card data-testid={testId} className="flex flex-col gap-1 p-5">
      <span className="eyebrow">{label}</span>
      <span data-testid={testId.replace('gst-total-', 'gst-check-')} className="num text-2xl font-semibold text-ink">{n2(value)}</span>
      {sub && <span className="text-[12.5px] text-muted">{sub}</span>}
      <Link to={href} className="mt-1 text-[13px] font-medium text-brand hover:underline">Open {linkLabel}</Link>
    </Card>
  );
}

function CheckRow({ c }: { c: GstCheck }) {
  return (
    <li data-testid={`gst-check-${c.id}`} data-clear={String(c.clear)} className="flex flex-col gap-2 border-b border-line/70 px-5 py-4 last:border-0">
      <div className="flex items-center gap-3">
        {c.clear
          ? <CheckCircle2 aria-label="Clear" className="size-5 text-ok" />
          : <CircleAlert aria-label="Needs attention" className="size-5 text-warn" />}
        <span className="font-medium text-ink">{c.label}</span>
        {!c.clear && <Badge tone="warn"><span data-testid="gst-check-count" className="num">{c.count}</span></Badge>}
      </div>
      {!c.clear && (
        <ul className="ml-8 flex flex-col gap-1 text-[13px]">
          {c.items.map((i) => (
            <li key={i.id} className="flex gap-3">
              <span className="num w-24 shrink-0 text-muted">{formatDate(i.date)}</span>
              <Link to={i.href} className="font-medium text-brand hover:underline">{i.label}</Link>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

export function GstChecklistPage() {
  const [search, setSearch] = useSearchParams();
  const month = search.get('month') || today().slice(0, 7);
  const setMonth = (v: string) => {
    const next = new URLSearchParams(search);
    if (v) next.set('month', v); else next.delete('month');
    setSearch(next, { replace: true });
  };
  const q = useApi(() => api.accounts.gstChecklist(month), [month]);
  const c = q.data;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Accounts" title="Month-end GST checklist" subtitle="Close the month: tax to pay, input booked and what is still outstanding" />
      <Card className="flex flex-wrap items-end gap-4 p-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="checklist-month">Month</Label>
          <Input id="checklist-month" type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
        </div>
      </Card>
      {q.error && <ErrorState message={q.error.message} onRetry={q.reload} />}
      {!c ? <Skeleton className="h-48 rounded-2xl" /> : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Total testId="gst-total-rcm" label="RCM payable" value={c.rcmPayable} href={c.rcmHref} linkLabel="RCM register" />
            <Total testId="gst-total-input" label="GST input booked" value={c.gstInput.eligible} sub={`Total tax on bills ${n2(c.gstInput.total)}`}
              href={c.gstInputHref} linkLabel="GST input register" />
          </div>
          <Card className="overflow-hidden">
            <ul>{c.checks.map((x) => <CheckRow key={x.id} c={x} />)}</ul>
          </Card>
        </>
      )}
    </div>
  );
}

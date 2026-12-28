import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowRightLeft, CheckCircle2, Clock, FilePen, Printer, Send, Undo2 } from 'lucide-react';
import { api, useApi } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { ErrorState } from '@/components/EmptyState';
import { StatusChip } from '@/components/StatusChip';
import { Stepper } from '@/components/Stepper';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/misc';
import { formatDate } from '@/lib/format';
import { addDays, daysBetween, today } from '@/lib/time';
import { notify } from '@/lib/notify';
import { cn } from '@/lib/utils';
import { salesApi } from './api';
import { DEFAULT_QUOTE_TERMS } from './quotes.logic';
import type { QuoteView } from './quotes.service';
import { DocEditor, type DocEditorValues } from './components/DocEditor';
import { blankLine, fromSalesLine, toLineInput } from './components/LinesEditor';
import { CustomerCard } from './components/CustomerCard';
import { TotalsPanel } from './components/TotalsPanel';
import { DocLinesTable } from './components/DocLinesTable';

const toInput = (v: DocEditorValues) => ({ customerId: v.customerId, date: v.date, validUntil: v.until, lines: v.lines.map(toLineInput), terms: v.terms });

/** S-71: /sales/quotes/new and /sales/quotes/:id */
export function QuotePage() {
  const { id = 'new' } = useParams();
  return id === 'new' ? <NewQuote /> : <QuoteDetail id={id} />;
}

function NewQuote() {
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const t = today();
  return (
    <div data-testid="page-quote-new" className="flex flex-col gap-6">
      <PageHeader eyebrow="Sales · Quotes" title="New quotation" subtitle="Price it from the list, adjust if needed, and send a PDF the same day."
        breadcrumbs={[{ label: 'Quotes', to: '/sales/quotes' }, { label: 'New' }]} />
      <DocEditor kind="quote" submitLabel="Save draft"
        initial={{ customerId: sp.get('customer') ?? '', date: t, until: addDays(t, 15), lines: [blankLine()], terms: DEFAULT_QUOTE_TERMS }}
        onSubmit={async (v) => {
          const q = await salesApi.createQuote(toInput(v));
          notify.success(`Quote ${q.quoteNo} saved`, 'Saved as draft');
          nav(`/sales/quotes/${q.id}`, { replace: true });
        }} />
    </div>
  );
}

const STEPS = [{ label: 'Draft' }, { label: 'Sent' }, { label: 'Accepted' }, { label: 'Sales order' }];

function QuoteDetail({ id }: { id: string }) {
  const nav = useNavigate();
  const v = useApi(() => salesApi.quoteView(id), [id]);
  const plant = useApi(() => api.masters.plant(), []);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<string>();

  const act = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key);
    try {
      await fn();
      notify.success(ok);
    } catch (e) {
      notify.error(e, 'Could not update the quote');
    } finally {
      setBusy(undefined);
    }
  };

  if (v.error) return <ErrorState message={v.error.message} onRetry={v.reload} />;
  if (!v.data) return <div className="flex flex-col gap-6"><Skeleton className="h-20 w-1/2" /><Skeleton className="h-80 w-full rounded-2xl" /></div>;
  const { quote: q, customer, lines, totals, placeOfSupply } = v.data as QuoteView;

  if (editing && q.status === 'DRAFT') {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader eyebrow="Sales · Quotes" title={`Edit ${q.quoteNo}`} breadcrumbs={[{ label: 'Quotes', to: '/sales/quotes' }, { label: q.quoteNo, to: `/sales/quotes/${q.id}` }, { label: 'Edit' }]} />
        <DocEditor kind="quote" submitLabel="Save changes"
          initial={{ customerId: q.customerId, date: q.date, until: q.validUntil, lines: q.lines.map(fromSalesLine), terms: q.terms }}
          extraActions={<Button variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>}
          onSubmit={async (val) => {
            await salesApi.updateQuote(q.id, toInput(val));
            notify.success('Quote updated');
            setEditing(false);
          }} />
      </div>
    );
  }

  const step = q.soId ? 4 : q.status === 'ACCEPTED' ? 3 : q.status === 'SENT' ? 2 : 1;
  const daysLeft = daysBetween(today(), q.validUntil);
  const convert = async () => {
    setBusy('convert');
    try {
      const so = await salesApi.convertQuote(q.id);
      if (so.status === 'PENDING_APPROVAL') notify.info(`${so.soNo} sent for discount approval`, 'A line is priced below the allowed discount. The Plant Head will review it.');
      else notify.success(`${so.soNo} confirmed`);
      nav(`/sales/orders/${so.id}`);
    } catch (e) {
      notify.error(e, 'Could not convert');
    } finally {
      setBusy(undefined);
    }
  };

  return (
    <div data-testid="page-quote" className="flex flex-col gap-6">
      <PageHeader eyebrow="Sales · Quotation" title={<span className="num">{q.quoteNo}</span>}
        subtitle={<>{customer.name} · {formatDate(q.date)}</>}
        breadcrumbs={[{ label: 'Quotes', to: '/sales/quotes' }, { label: q.quoteNo }]}
        actions={<>
          <Button variant="secondary" asChild><Link to={`/sales/quotes/${q.id}/print`}><Printer /> Print preview</Link></Button>
          {q.status === 'DRAFT' && <Button variant="secondary" onClick={() => setEditing(true)}><FilePen /> Edit</Button>}
          {q.status === 'SENT' && <Button variant="ghost" loading={busy === 'draft'} onClick={() => void act('draft', () => salesApi.markDraft(q.id), 'Back to draft')}><Undo2 /> Back to draft</Button>}
          {q.status === 'DRAFT' && <Button variant="soft" loading={busy === 'sent'} onClick={() => void act('sent', () => salesApi.markSent(q.id), 'Marked as sent')}><Send /> Mark sent</Button>}
          {(q.status === 'DRAFT' || q.status === 'SENT') && <Button variant="success" loading={busy === 'acc'} onClick={() => void act('acc', () => salesApi.markAccepted(q.id), 'Quote accepted')}><CheckCircle2 /> Mark accepted</Button>}
          {q.status === 'ACCEPTED' && !q.soId && <Button loading={busy === 'convert'} onClick={() => void convert()}><ArrowRightLeft /> Convert to SO</Button>}
          {q.soId && <Button variant="soft" asChild><Link to={`/sales/orders/${q.soId}`}><ArrowRightLeft /> View sales order</Link></Button>}
        </>} />

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line bg-gradient-to-r from-brand-soft/60 via-surface to-surface px-6 py-4">
          <div className="flex items-center gap-3">
            <StatusChip status={q.status} />
            <span className={cn('inline-flex items-center gap-1.5 text-[13px]', q.status === 'EXPIRED' ? 'text-bad' : daysLeft <= 3 && q.status !== 'ACCEPTED' ? 'text-warn' : 'text-muted')}>
              <Clock className="size-3.5" />
              {q.status === 'EXPIRED' ? `Expired on ${formatDate(q.validUntil)}` : q.status === 'ACCEPTED' ? `Accepted · was valid until ${formatDate(q.validUntil)}` : `Valid until ${formatDate(q.validUntil)} · ${daysLeft} day${daysLeft === 1 ? '' : 's'} left`}
            </span>
          </div>
          <Stepper steps={STEPS} current={step} allDone={!!q.soId} className="max-w-xl" />
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0 border-line xl:border-r">
            <CardHeader title="Lines" subtitle={`${lines.length} line${lines.length === 1 ? '' : 's'}`} />
            <DocLinesTable lines={lines} />
            {q.terms && (
              <div className="border-t border-line px-5 py-4">
                <div className="eyebrow mb-2">Terms</div>
                <ol className="list-decimal space-y-1 pl-5 text-[12.5px] text-ink-2">{q.terms.split('\n').filter(Boolean).map((t, i) => <li key={i}>{t}</li>)}</ol>
              </div>
            )}
          </div>
          <div className="flex flex-col gap-4 p-5">
            <CustomerCard customer={customer} ourState={plant.data?.stateCode} />
            <TotalsPanel totals={totals} placeOfSupply={placeOfSupply} />
          </div>
        </div>
      </Card>
    </div>
  );
}

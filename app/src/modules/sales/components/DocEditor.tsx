import { useMemo, useState, type ReactNode } from 'react';
import { AlertCircle, CalendarDays, FileText, ListPlus, Save } from 'lucide-react';
import { api, useApi } from '@/api';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Field } from '@/components/FormField';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { stateName } from '@/lib/gstin';
import { isAppError, toErrorInfo } from '@/lib/errors';
import { salesApi } from '../api';
import { salesTotals } from '../quotes.logic';
import { CustomerCard } from './CustomerCard';
import { LinesEditor, useSalesCatalogue, type EditorLine } from './LinesEditor';
import { TotalsPanel } from './TotalsPanel';

export interface DocEditorValues {
  customerId: string;
  date: string;
  /** validUntil (quote) or dueDate (order). */
  until: string;
  lines: EditorLine[];
  terms?: string;
}

/** Shared editor for quotes and direct sales orders: customer, dates, lines, live GST totals. */
export function DocEditor({ kind, initial, submitLabel, onSubmit, extraActions }: {
  kind: 'quote' | 'order';
  initial: DocEditorValues;
  submitLabel: string;
  onSubmit: (v: DocEditorValues) => Promise<unknown>;
  extraActions?: ReactNode;
}) {
  const [customerId, setCustomerId] = useState(initial.customerId);
  const [date, setDate] = useState(initial.date);
  const [until, setUntil] = useState(initial.until);
  const [lines, setLines] = useState<EditorLine[]>(initial.lines);
  const [terms, setTerms] = useState(initial.terms ?? '');
  const [err, setErr] = useState<{ message: string; field?: string }>();
  const [pending, setPending] = useState(false);

  const customers = useApi(() => salesApi.customers(), []);
  const plant = useApi(() => api.masters.plant(), []);
  const settings = useApi(() => api.masters.settings(), []);
  const cat = useSalesCatalogue();
  const customer = customers.data?.find((c) => c.id === customerId);
  const ourState = plant.data?.stateCode ?? '05';
  const pos = customer ? customer.shippingAddress?.stateCode || customer.stateCode : ourState;

  const totals = useMemo(() => salesTotals(
    lines.filter((l) => cat.itemMap.get(l.itemId)).map((l) => ({ qty: Number(l.qty) || 0, rate: Number(l.rate) || 0, discountPct: Number(l.discountPct) || 0, gstRate: cat.itemMap.get(l.itemId)!.gstRate })),
    pos, ourState,
  ), [lines, cat.itemMap, pos, ourState]);

  const submit = async () => {
    setErr(undefined);
    if (!customerId) {
      setErr({ message: 'Select a customer', field: 'customerId' });
      return;
    }
    setPending(true);
    try {
      await onSubmit({ customerId, date, until, lines, terms });
    } catch (e) {
      const d = isAppError(e) ? (e.details as { field?: string } | undefined) : undefined;
      setErr({ message: toErrorInfo(e).message, field: d?.field });
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="flex min-w-0 flex-col gap-6">
        <Card>
          <CardHeader title={kind === 'quote' ? 'Customer & validity' : 'Customer & delivery'} icon={<CalendarDays />} />
          <CardBody className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <Field label="Customer" htmlFor="doc-customer" required error={err?.field === 'customerId' ? err.message : undefined}>
              <Select id="doc-customer" value={customerId} onChange={(e) => setCustomerId(e.target.value)} placeholder="Select customer"
                aria-invalid={err?.field === 'customerId' || undefined}
                options={(customers.data ?? []).map((c) => ({ value: c.id, label: `${c.name} · ${stateName(c.shippingAddress?.stateCode || c.stateCode)}` }))} />
            </Field>
            <Field label={kind === 'quote' ? 'Quote date' : 'Order date'} htmlFor="doc-date" required>
              <Input id="doc-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Field label={kind === 'quote' ? 'Valid until' : 'Due date'} htmlFor="doc-until" required error={err?.field === 'validUntil' || err?.field === 'dueDate' ? err.message : undefined}>
              <Input id="doc-until" type="date" value={until} onChange={(e) => setUntil(e.target.value)} />
            </Field>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Lines" subtitle="Rates pre-fill from the price list effective on the document date — edit if needed." icon={<ListPlus />} />
          <CardBody>
            <LinesEditor lines={lines} onChange={setLines} date={date} thresholdPct={settings.data?.discountThresholdPct} errorField={err?.field} />
          </CardBody>
        </Card>

        {kind === 'quote' && (
          <Card>
            <CardHeader title="Terms & conditions" subtitle="Printed on the quotation." icon={<FileText />} />
            <CardBody>
              <Textarea aria-label="Terms" value={terms} onChange={(e) => setTerms(e.target.value)} className="min-h-36 text-[13px] leading-relaxed" />
            </CardBody>
          </Card>
        )}
      </div>

      <aside className="flex flex-col gap-4 xl:sticky xl:top-4">
        {customer && <CustomerCard customer={customer} ourState={ourState} />}
        <Card className="p-5">
          <div className="eyebrow mb-3">Summary</div>
          <TotalsPanel totals={totals} placeOfSupply={customer ? pos : undefined} />
        </Card>
        {err && err.field !== 'customerId' && (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-bad/20 bg-bad-soft/70 px-4 py-3 text-[13px] text-bad">
            <AlertCircle className="mt-px size-4 shrink-0" />{err.message}
          </div>
        )}
        <div className="flex flex-col gap-2">
          <Button size="lg" loading={pending} onClick={() => void submit()}><Save /> {submitLabel}</Button>
          {extraActions}
        </div>
      </aside>
    </div>
  );
}

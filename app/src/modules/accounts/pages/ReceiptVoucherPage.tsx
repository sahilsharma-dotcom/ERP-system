import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Inbox } from 'lucide-react';
import { api, useApi } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { EmptyState } from '@/components/EmptyState';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Label, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { formatDate, formatNumber } from '@/lib/format';
import { today } from '@/lib/time';
import { notify } from '@/lib/notify';
import type { PaymentMode } from '@/types';

const MODES: { value: PaymentMode; label: string }[] = [
  { value: 'CASH', label: 'Cash' }, { value: 'UPI', label: 'UPI' }, { value: 'NEFT', label: 'NEFT / RTGS' }, { value: 'CHEQUE', label: 'Cheque' },
];
const toPaise = (s: string) => Math.round((Number(s) || 0) * 100);

/** Receipt voucher (story 35): money in from a customer or scrap buyer, adjusted against open invoices or kept on account. */
export function ReceiptVoucherPage() {
  const navigate = useNavigate();
  const debtors = useApi(() => api.accounts.list({ head: 'SUNDRY_DEBTORS' }), []);
  const [partyId, setPartyId] = useState('');
  const open = useApi(() => (partyId ? api.accounts.openInvoices(partyId) : Promise.resolve([])), [partyId]);
  const [date, setDate] = useState(today());
  const [mode, setMode] = useState<PaymentMode>('CASH');
  const [reference, setReference] = useState('');
  const [amount, setAmount] = useState('');
  const [narration, setNarration] = useState('');
  const [adjust, setAdjust] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string>();
  const [pending, setPending] = useState(false);

  const partyOptions = useMemo(() => (debtors.data ?? []).filter((a) => a.partyId).map((a) => ({ value: a.partyId!, label: a.name })), [debtors.data]);
  const invoices = open.data ?? [];
  const over = (id: string, outstanding: number) => toPaise(adjust[id] ?? '') > Math.round(outstanding * 100);
  const anyOver = invoices.some((i) => over(i.invoiceId, i.outstanding));
  const adjusted = invoices.reduce((s, i) => s + toPaise(adjust[i.invoiceId] ?? ''), 0);
  const onAccount = toPaise(amount) - adjusted;
  const ready = !!partyId && toPaise(amount) > 0 && !anyOver && onAccount >= 0 && (mode === 'CASH' || !!reference.trim());

  const pickParty = (id: string) => {
    setPartyId(id);
    setAdjust({});
  };

  const post = async () => {
    setPending(true);
    setErr(undefined);
    try {
      const v = await api.accounts.createReceipt({
        partyId, date, mode, reference, amount: Number(amount), narration,
        adjustments: invoices.filter((i) => toPaise(adjust[i.invoiceId] ?? '') > 0).map((i) => ({ invoiceId: i.invoiceId, amount: Number(adjust[i.invoiceId]) })),
      });
      notify.success('Receipt voucher posted', v.no);
      navigate(`/accounts/vouchers/${v.id}`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Accounts" title="Receipt voucher" subtitle="Money received from a customer or scrap buyer. Adjust it against open invoices; the rest stays on account."
        breadcrumbs={[{ label: 'Vouchers', to: '/accounts/vouchers' }, { label: 'New receipt' }]} />

      <Card className="grid grid-cols-1 gap-4 p-4 md:grid-cols-3">
        <div className="flex flex-col gap-1.5 md:col-span-2">
          <Label htmlFor="rv-party">Received from</Label>
          <Select id="rv-party" value={partyId} onChange={(e) => pickParty(e.target.value)} placeholder="Pick a customer or scrap buyer" options={partyOptions} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="rv-date">Doc Date</Label>
          <Input id="rv-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="rv-mode">Mode</Label>
          <Select id="rv-mode" value={mode} onChange={(e) => setMode(e.target.value as PaymentMode)} options={MODES} />
          <p className="text-[12px] text-muted">{mode === 'CASH' ? 'Debits Cash' : 'Debits Bank'}</p>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="rv-ref">UTR / cheque no.</Label>
          <Input id="rv-ref" value={reference} onChange={(e) => setReference(e.target.value)} placeholder={mode === 'CASH' ? 'Optional for cash' : 'Required'} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="rv-amount">Amount</Label>
          <Input id="rv-amount" inputMode="decimal" className="num text-right" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <div className="flex flex-col gap-1.5 md:col-span-3">
          <Label htmlFor="rv-narration">Narration</Label>
          <Textarea id="rv-narration" rows={1} value={narration} onChange={(e) => setNarration(e.target.value)} />
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b border-line px-4 py-3 text-[13.5px] font-semibold text-ink">Open invoices</div>
        {!partyId ? (
          <EmptyState icon={<Inbox />} title="Pick a party" message="Their open Tax invoices and Scrap sales appear here." />
        ) : invoices.length === 0 ? (
          <EmptyState icon={<Inbox />} title="No open invoices" message="The whole receipt stays on account." />
        ) : (
          <div className="scrollbar-thin overflow-x-auto">
            <table className="w-full border-collapse text-[13.5px]">
              <thead>
                <tr className="border-b border-line bg-canvas/60 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted">
                  <th scope="col" className="px-4 py-2.5 text-left">Invoice</th>
                  <th scope="col" className="px-4 py-2.5 text-left">Date</th>
                  <th scope="col" className="px-4 py-2.5 text-right">Total</th>
                  <th scope="col" className="px-4 py-2.5 text-right">Received</th>
                  <th scope="col" className="px-4 py-2.5 text-right">Outstanding</th>
                  <th scope="col" className="w-48 px-4 py-2.5 text-right">Adjust</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((i) => (
                  <tr key={i.invoiceId} className="border-b border-line/70">
                    <td className="num px-4 py-2 font-medium text-ink">{i.invoiceNo}</td>
                    <td className="num px-4 py-2 text-ink-2">{formatDate(i.date)}</td>
                    <td className="num px-4 py-2 text-right">{formatNumber(i.total, 2)}</td>
                    <td className="num px-4 py-2 text-right">{formatNumber(i.received, 2)}</td>
                    <td className="num px-4 py-2 text-right" data-testid="rv-outstanding">{formatNumber(i.outstanding, 2)}</td>
                    <td className="px-4 py-2">
                      <Input aria-label={`Adjust ${i.invoiceNo}`} inputMode="decimal" className="num text-right" value={adjust[i.invoiceId] ?? ''}
                        onChange={(e) => setAdjust((a) => ({ ...a, [i.invoiceId]: e.target.value }))} />
                      {over(i.invoiceId, i.outstanding) && <p className="mt-1 text-right text-[12px] text-bad">More than outstanding</p>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="flex flex-wrap items-center justify-end gap-4">
        <p className="text-[13.5px] text-ink-2">Adjusted <span className="num font-semibold text-ink">{formatNumber(adjusted / 100, 2)}</span></p>
        <p className={`text-[13.5px] ${onAccount < 0 ? 'text-bad' : 'text-ink-2'}`}>
          {onAccount < 0 ? 'Adjusted more than received by ' : 'On account '}
          <span data-testid="rv-on-account" className="num font-semibold">{formatNumber(Math.abs(onAccount) / 100, 2)}</span>
        </p>
        {err && <p role="alert" className="text-[13.5px] font-medium text-bad">{err}</p>}
        <Button onClick={post} disabled={!ready || pending}>Post receipt</Button>
      </div>
    </div>
  );
}

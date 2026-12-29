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
import { Segmented } from '@/components/ui/tabs';
import { formatDate, formatNumber } from '@/lib/format';
import { today } from '@/lib/time';
import { notify } from '@/lib/notify';
import { useSession } from '@/api/session';
import type { PaymentMode } from '@/types';
import type { OpenItem } from '../types';

const MODES: { value: PaymentMode; label: string }[] = [
  { value: 'CASH', label: 'Cash' }, { value: 'UPI', label: 'UPI' }, { value: 'NEFT', label: 'NEFT' }, { value: 'CHEQUE', label: 'Cheque' },
];
const REF_LABEL: Record<PaymentMode, string> = { CASH: 'Reference', UPI: 'UTR no', NEFT: 'UTR no', CHEQUE: 'Cheque no' };
const toPaise = (s: string) => Math.round((Number(s) || 0) * 100);
const key = (x: OpenItem) => `${x.type}:${x.id}`;

/** Payment voucher (story 33): pay a supplier / service vendor, adjusted against open bills or on account. */
export function PaymentVoucherPage() {
  const navigate = useNavigate();
  const plant = useSession()?.plant ?? 'PLX';
  const parties = useApi(() => api.accounts.list({ head: 'SUNDRY_CREDITORS' }), []);
  const cashBank = useApi(() => api.accounts.list({ head: 'BANK_CASH' }), []);
  const [partyAcc, setPartyAcc] = useState('');
  const partyId = (parties.data ?? []).find((a) => a.id === partyAcc)?.partyId;
  const items = useApi(() => (partyId ? api.accounts.openItems(partyId) : Promise.resolve([] as OpenItem[])), [partyId]);

  const [date, setDate] = useState(today());
  const [mode, setMode] = useState<PaymentMode>('CASH');
  const [accountId, setAccountId] = useState('');
  const [reference, setReference] = useState('');
  const [amount, setAmount] = useState('');
  const [narration, setNarration] = useState('');
  const [adj, setAdj] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string>();
  const [pending, setPending] = useState(false);

  const paidFrom = accountId || api.accounts.std(plant, mode === 'CASH' ? 'CASH' : 'BANK');
  const open = partyId ? items.data ?? [] : [];
  const over = open.filter((x) => toPaise(adj[key(x)] ?? '') > Math.round(x.outstanding * 100));
  const adjusted = open.reduce((s, x) => s + toPaise(adj[key(x)] ?? ''), 0);
  const total = toPaise(amount);
  const onAccount = total - adjusted;
  const problem = over.length
    ? `${over[0].no}: adjustment is more than its outstanding ${formatNumber(over[0].outstanding, 2)}`
    : onAccount < 0 ? 'Adjustments are more than the voucher amount' : undefined;
  const ready = !!partyId && total > 0 && !problem && (mode === 'CASH' || !!reference.trim());

  const options = useMemo(() => (parties.data ?? []).map((a) => ({ value: a.id, label: a.name })), [parties.data]);
  const pickParty = (v: string) => { setPartyAcc(v); setAdj({}); };
  const pickMode = (m: PaymentMode) => { setMode(m); setAccountId(''); };

  const post = async () => {
    if (!partyId) return;
    setPending(true);
    setErr(undefined);
    try {
      const v = await api.accounts.createPayment({
        partyId, date, mode, reference, accountId: paidFrom, amount: total / 100, narration,
        adjustments: open.filter((x) => toPaise(adj[key(x)] ?? '') > 0).map((x) => ({ type: x.type, id: x.id, amount: toPaise(adj[key(x)]) / 100 })),
      });
      notify.success('Payment voucher posted', v.no);
      navigate(`/accounts/vouchers/${v.id}`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Accounts" title="Payment voucher" subtitle="Money out to a supplier or service vendor, adjusted against open bills or kept on account."
        breadcrumbs={[{ label: 'Vouchers', to: '/accounts/vouchers' }, { label: 'New payment' }]} />

      <Card className="grid grid-cols-1 gap-4 p-4 md:grid-cols-3">
        <div className="flex flex-col gap-1.5 md:col-span-2">
          <Label htmlFor="pv-party">Party</Label>
          <Select id="pv-party" value={partyAcc} onChange={(e) => pickParty(e.target.value)} placeholder="Pick a supplier or vendor" options={options} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="pv-date">Doc Date</Label>
          <Input id="pv-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Mode</Label>
          <Segmented value={mode} onChange={pickMode} options={MODES} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="pv-account">Cash / Bank</Label>
          <Select id="pv-account" value={paidFrom} onChange={(e) => setAccountId(e.target.value)} options={(cashBank.data ?? []).map((a) => ({ value: a.id, label: a.name }))} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="pv-ref">{REF_LABEL[mode]}</Label>
          <Input id="pv-ref" value={reference} onChange={(e) => setReference(e.target.value)} placeholder={mode === 'CASH' ? 'Optional' : undefined} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="pv-amount">Amount</Label>
          <Input id="pv-amount" inputMode="decimal" className="num text-right" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <div className="flex flex-col gap-1.5 md:col-span-2">
          <Label htmlFor="pv-narration">Narration</Label>
          <Textarea id="pv-narration" rows={1} value={narration} onChange={(e) => setNarration(e.target.value)} />
        </div>
      </Card>

      {partyId && (
        <Card className="overflow-hidden">
          {items.data && open.length === 0 ? (
            <EmptyState icon={<Inbox />} title="No open bills or expense vouchers" message="The whole amount stays on the party's account." />
          ) : (
            <div className="scrollbar-thin overflow-x-auto">
              <table className="w-full border-collapse text-[13.5px]">
                <thead>
                  <tr className="border-b border-line bg-canvas/60 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted">
                    <th scope="col" className="px-4 py-2.5 text-left">Doc No</th>
                    <th scope="col" className="px-4 py-2.5 text-left">Date</th>
                    <th scope="col" className="px-4 py-2.5 text-left">Bill No</th>
                    <th scope="col" className="px-4 py-2.5 text-left">Due</th>
                    <th scope="col" className="px-4 py-2.5 text-right">Amount</th>
                    <th scope="col" className="px-4 py-2.5 text-right">Outstanding</th>
                    <th scope="col" className="w-56 px-4 py-2.5 text-right">Adjust</th>
                  </tr>
                </thead>
                <tbody>
                  {open.map((x) => (
                    <tr key={key(x)} className="border-b border-line/70">
                      <td className="num px-4 py-2 font-medium">{x.no}</td>
                      <td className="num px-4 py-2 text-ink-2">{formatDate(x.date)}</td>
                      <td className="px-4 py-2 text-ink-2">{x.billRef ?? ''}</td>
                      <td className="num px-4 py-2 text-ink-2">{x.dueDate ? formatDate(x.dueDate) : ''}</td>
                      <td className="num px-4 py-2 text-right">{formatNumber(x.total, 2)}</td>
                      <td className="num px-4 py-2 text-right font-medium">{formatNumber(x.outstanding, 2)}</td>
                      <td className="px-4 py-2">
                        <div className="flex items-center justify-end gap-2">
                          <Input aria-label={`Adjust ${x.no}`} inputMode="decimal" className="num w-32 text-right" value={adj[key(x)] ?? ''}
                            aria-invalid={over.includes(x) || undefined} onChange={(e) => setAdj((a) => ({ ...a, [key(x)]: e.target.value }))} />
                          <Button size="sm" variant="soft" aria-label={`Adjust full ${x.no}`} onClick={() => setAdj((a) => ({ ...a, [key(x)]: String(x.outstanding) }))}>Full</Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      <div className="flex flex-wrap items-center justify-end gap-x-6 gap-y-3">
        <p className="text-[13.5px] text-ink-2">Adjusted <span className="num font-semibold text-ink">{formatNumber(adjusted / 100, 2)}</span></p>
        <p className="text-[13.5px] text-ink-2">On account <span data-testid="pv-on-account" className="num font-semibold text-ink">{formatNumber(Math.max(onAccount, 0) / 100, 2)}</span></p>
        {(problem || err) && <p role="alert" className="text-[13.5px] font-medium text-bad">{problem ?? err}</p>}
        <Button onClick={post} disabled={!ready || pending}>Post voucher</Button>
      </div>
    </div>
  );
}

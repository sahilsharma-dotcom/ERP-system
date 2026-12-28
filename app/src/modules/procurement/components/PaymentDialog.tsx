import { useEffect, useState } from 'react';
import { api } from '@/api';
import { useSubmit } from './useSubmit';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/tabs';
import { Field } from '@/components/FormField';
import { formatINR } from '@/lib/format';
import { today } from '@/lib/time';
import { notify } from '@/lib/notify';
import type { PaymentMode } from '@/types';
import { num } from './bits';

const MODES: { value: PaymentMode; label: string }[] = [
  { value: 'CASH', label: 'Cash' }, { value: 'UPI', label: 'UPI' }, { value: 'NEFT', label: 'NEFT' }, { value: 'CHEQUE', label: 'Cheque' },
];

/** S-17 AC2: amount, mode, reference and date. Part payments allowed. */
export function PaymentDialog({ open, onOpenChange, billId, billNo, balance, dealerName }: {
  open: boolean; onOpenChange: (o: boolean) => void; billId: string; billNo: string; balance: number; dealerName: string;
}) {
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState<PaymentMode>('UPI');
  const [reference, setReference] = useState('');
  const [date, setDate] = useState(today());
  const [err, setErr] = useState<string>();
  const pay = useSubmit();

  useEffect(() => {
    if (open) { setAmount(String(balance)); setMode('UPI'); setReference(''); setDate(today()); setErr(undefined); }
  }, [open, balance]);

  const submit = async () => {
    const a = num(amount);
    if (!a || a <= 0) return setErr('Enter an amount');
    if (a > balance + 0.001) return setErr(`More than the balance ${formatINR(balance)}`);
    if (mode !== 'CASH' && !reference.trim()) return setErr('Enter the UTR / cheque no.');
    const res = await pay.submit(() => api.procurement.recordPayment(billId, { amount: a, mode, reference, date }));
    if (res.ok) {
      notify.success(res.value.paymentStatus === 'PAID' ? 'Bill fully paid' : 'Part payment recorded', `${formatINR(a)} · ${billNo}`);
      onOpenChange(false);
    } else setErr(res.error.message);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm" title="Record payment" description={`${billNo} · ${dealerName}`}
        footer={<><Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button><Button onClick={() => void submit()} loading={pay.pending}>Save payment</Button></>}>
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between rounded-xl bg-canvas px-4 py-3 text-[13px]">
            <span className="text-muted">Balance due</span>
            <span className="num font-display text-[18px] font-bold text-ink">{formatINR(balance)}</span>
          </div>
          <Field label="Amount (₹)" htmlFor="pay-amt" error={err}>
            <Input id="pay-amt" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="num text-right" />
          </Field>
          <Field label="Mode">
            <Segmented value={mode} onChange={setMode} options={MODES} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={mode === 'CASH' ? 'Reference (optional)' : 'Reference'} htmlFor="pay-ref">
              <Input id="pay-ref" value={reference} onChange={(e) => setReference(e.target.value)} placeholder={mode === 'CHEQUE' ? 'Cheque no.' : 'UTR / txn id'} />
            </Field>
            <Field label="Date" htmlFor="pay-date">
              <Input id="pay-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

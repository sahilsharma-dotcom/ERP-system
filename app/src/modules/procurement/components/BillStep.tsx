import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, FileText, Printer, ReceiptIndianRupee, Wallet } from 'lucide-react';
import { api, useApi } from '@/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge, Skeleton } from '@/components/ui/misc';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Field } from '@/components/FormField';
import { StatusChip } from '@/components/StatusChip';
import { formatDate, formatINR } from '@/lib/format';
import { gstSplit, round2 } from '@/lib/gst';
import { today } from '@/lib/time';
import { notify } from '@/lib/notify';
import type { PurchaseBill, ScrapReceipt } from '@/types';
import { PanelShell } from './steps';
import { PaymentDialog } from './PaymentDialog';
import { BucketBadge } from './DuesTable';
import { num } from './bits';
import { useSubmit } from './useSubmit';
import { duesBucket } from '../logic';

/** S-16/S-17 in the receipt: create the bill (or self-invoice), then track payments. */
export function BillStep({ receipt, bill, dealerName }: { receipt: ScrapReceipt; bill?: PurchaseBill; dealerName: string }) {
  const [open, setOpen] = useState(false);
  const [pay, setPay] = useState(false);
  if (!bill) {
    if (receipt.status !== 'APPROVED') {
      return <PanelShell title="Bill" icon={<ReceiptIndianRupee />}><p className="text-[13.5px] text-muted">The bill can be created once the Plant Head approves the rate.</p></PanelShell>;
    }
    return (
      <PanelShell title="Bill" subtitle="Record the dealer's invoice, or generate a self-invoice for an unregistered dealer" icon={<ReceiptIndianRupee />}>
        <div className="flex flex-col items-start gap-4 rounded-2xl border border-dashed border-brand-line bg-brand-soft/40 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="font-display text-[17px] font-bold text-ink">Ready to bill</div>
            <p className="text-[13px] text-muted">The amount is pre-filled from the GRN. Payment is due {formatDate(today())} + plant payment days.</p>
          </div>
          <Button size="lg" onClick={() => setOpen(true)}><FileText /> Create Bill</Button>
        </div>
        <BillDialog open={open} onOpenChange={setOpen} receiptId={receipt.id} />
      </PanelShell>
    );
  }
  const paid = round2(bill.payments.reduce((a, p) => a + (p.reversed ? 0 : p.amount), 0));
  const balance = round2(bill.total - paid);
  return (
    <PanelShell title="Bill" icon={<ReceiptIndianRupee />} actions={<StatusChip status={bill.paymentStatus} />}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Link to={`/procurement/bills/${bill.id}`} className="num font-display text-[18px] font-bold text-ink hover:text-brand">{bill.billNo}</Link>
            <Badge tone={bill.kind === 'SELF_INVOICE' ? 'violet' : 'brand'}>{bill.kind === 'SELF_INVOICE' ? 'Self-invoice' : 'Dealer invoice'}</Badge>
            {bill.rcm && <Badge tone="warn">RCM applicable</Badge>}
          </div>
          <p className="mt-1 text-[13px] text-muted">{bill.supplierInvoiceNo ? `Dealer invoice ${bill.supplierInvoiceNo} · ` : ''}Dated {formatDate(bill.date)} · Due {formatDate(bill.dueDate)}</p>
          {bill.note && <p className="mt-1 text-[12.5px] italic text-warn">{bill.note}</p>}
          {bill.differsBy !== undefined && <p className="mt-1 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-warn"><AlertTriangle className="size-3.5" /> Differs from GRN by {formatINR(Math.abs(bill.differsBy))}</p>}
        </div>
        <Button asChild variant="secondary" size="sm"><Link to={`/procurement/bills/${bill.id}`}><Printer /> Print</Link></Button>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-4">
        {[['Taxable', bill.taxable], ['GST', round2(bill.cgst + bill.sgst + bill.igst)], [bill.rcm ? 'Payable to dealer' : 'Total', bill.total], ['Balance', balance]].map(([l, v]) => (
          <div key={l as string} className="rounded-2xl bg-canvas px-4 py-3 ring-1 ring-inset ring-line"><div className="text-[12px] text-muted">{l}</div><div className="num font-display text-[18px] font-bold">{formatINR(v as number)}</div></div>
        ))}
      </div>
      <div className="mt-5 flex items-center justify-between">
        <div className="eyebrow">Payments</div>
        <div className="flex items-center gap-2">
          {bill.paymentStatus !== 'PAID' && <BucketBadge bucket={duesBucket(bill.dueDate, today())} />}
          {bill.paymentStatus !== 'PAID' && <Button size="sm" onClick={() => setPay(true)}><Wallet /> Record payment</Button>}
        </div>
      </div>
      {bill.payments.length === 0 ? <p className="mt-2 text-[13px] text-muted">No payments yet.</p> : (
        <ul className="mt-2 flex flex-col gap-2">
          {bill.payments.map((p, i) => (
            <li key={i} className="flex items-center justify-between rounded-xl border border-line px-3 py-2 text-[13px]">
              <span className="flex items-center gap-2">
                <Badge tone={p.reversed ? 'neutral' : 'ok'}>{p.mode}</Badge>
                <span className="text-muted">{formatDate(p.date)}{p.reference ? ` · ${p.reference}` : ''}{p.reversed ? ' · Reversed' : ''}</span>
              </span>
              <span className={`num font-semibold ${p.reversed ? 'text-muted line-through' : 'text-ink'}`}>{formatINR(p.amount)}</span>
            </li>
          ))}
        </ul>
      )}
      <PaymentDialog open={pay} onOpenChange={setPay} billId={bill.id} billNo={bill.billNo} balance={balance} dealerName={dealerName} />
    </PanelShell>
  );
}

function BillDialog({ open, onOpenChange, receiptId }: { open: boolean; onOpenChange: (o: boolean) => void; receiptId: string }) {
  const pv = useApi(() => api.procurement.billPreview(receiptId), [receiptId]);
  const [invNo, setInvNo] = useState('');
  const [invDate, setInvDate] = useState(today());
  const [amount, setAmount] = useState('');
  const [errors, setErrors] = useState<{ invNo?: string; invDate?: string; amount?: string }>({});
  const save = useSubmit();
  useEffect(() => {
    if (open && pv.data) { setAmount(String(pv.data.grnAmount)); setInvNo(''); setInvDate(today()); setErrors({}); }
  }, [open, pv.data]);

  const d = pv.data;
  const a = num(amount) ?? 0;
  const taxable = d?.registered ? a : (d?.grnAmount ?? 0);
  const split = d ? gstSplit(taxable, d.gstRate, d.stateCode, d.plantState) : undefined;
  const diff = d ? round2(taxable - d.grnAmount) : 0;

  const submit = async () => {
    if (!d) return;
    if (d.registered) {
      const e: typeof errors = {};
      if (!invNo.trim()) e.invNo = 'Enter the dealer invoice no.';
      if (!invDate) e.invDate = 'Enter the invoice date';
      if (!(a > 0)) e.amount = 'Enter the bill amount';
      setErrors(e);
      if (Object.keys(e).length) return;
    }
    const res = await save.submit(() => api.procurement.createBill(receiptId, d.registered ? { supplierInvoiceNo: invNo, supplierInvoiceDate: invDate, amount: a } : {}));
    if (res.ok) { notify.success(d.registered ? 'Bill recorded' : 'Self-invoice generated', res.value.billNo); onOpenChange(false); }
    else notify.error(res.error);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={d?.registered === false ? 'Generate self-invoice' : 'Record dealer bill'} description={d ? `${d.dealer.name}, ${d.dealer.town} · ${d.registered ? `GSTIN ${d.dealer.gstin}` : 'Unregistered dealer'}` : undefined}
        footer={<><Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button><Button onClick={() => void submit()} loading={save.pending} disabled={!d}>{d?.registered === false ? 'Generate self-invoice' : 'Save bill'}</Button></>}>
        {!d ? <Skeleton className="h-40" /> : (
          <div className="flex flex-col gap-4">
            {d.registered ? (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field label="Dealer invoice no." htmlFor="bill-inv" error={errors.invNo} required>
                    <Input id="bill-inv" value={invNo} onChange={(e) => setInvNo(e.target.value)} aria-invalid={!!errors.invNo || undefined} placeholder="e.g. SP/0778" />
                  </Field>
                  <Field label="Invoice date" htmlFor="bill-date" error={errors.invDate} required>
                    <Input id="bill-date" type="date" value={invDate} onChange={(e) => setInvDate(e.target.value)} aria-invalid={!!errors.invDate || undefined} />
                  </Field>
                </div>
                <Field label="Bill amount before GST (₹)" htmlFor="bill-amt" error={errors.amount} hint={`GRN value ${formatINR(d.grnAmount)}`}>
                  <Input id="bill-amt" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} className="num text-right font-semibold" />
                </Field>
                {diff !== 0 && <p role="alert" className="flex items-center gap-2 rounded-xl bg-warn-soft px-3 py-2 text-[13px] font-medium text-warn"><AlertTriangle className="size-4" /> Differs from GRN by {formatINR(Math.abs(diff))}</p>}
              </>
            ) : (
              <div className="rounded-2xl bg-warn-soft/60 p-4 ring-1 ring-inset ring-warn/20">
                <div className="flex items-center gap-2"><Badge tone="warn">RCM applicable</Badge><span className="text-[13px] font-semibold text-ink">Self-invoice / purchase voucher</span></div>
                <p className="mt-2 text-[13px] text-ink-2">The dealer has no GSTIN, so the plant issues the voucher for the GRN value. Tax is payable by the plant under reverse charge.</p>
                <p className="mt-1 text-[12.5px] italic text-warn">Treatment to be confirmed by CA</p>
              </div>
            )}
            {split && (
              <div className="num rounded-2xl bg-canvas p-4 text-[13px] ring-1 ring-inset ring-line">
                <div className="flex justify-between"><span className="text-muted">Taxable</span><span className="font-semibold">{formatINR(taxable)}</span></div>
                {split.igst ? <div className="flex justify-between"><span className="text-muted">IGST {d.gstRate}%</span><span>{formatINR(split.igst)}</span></div> : (
                  <><div className="flex justify-between"><span className="text-muted">CGST {d.gstRate / 2}%</span><span>{formatINR(split.cgst)}</span></div>
                    <div className="flex justify-between"><span className="text-muted">SGST {d.gstRate / 2}%</span><span>{formatINR(split.sgst)}</span></div></>
                )}
                <div className="mt-1 flex justify-between border-t border-line pt-1.5 font-semibold text-ink">
                  <span>{d.registered ? 'Bill total' : 'Payable to dealer (tax under RCM)'}</span><span>{formatINR(d.registered ? round2(taxable + split.total) : taxable)}</span>
                </div>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

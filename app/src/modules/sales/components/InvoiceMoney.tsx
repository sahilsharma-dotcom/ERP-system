/** Ticket 07: what has been received against an invoice, and cancelling a Tax invoice. */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Ban } from 'lucide-react';
import { api, useApi } from '@/api';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Label, Textarea } from '@/components/ui/input';
import { formatDate, formatNumber } from '@/lib/format';
import { notify } from '@/lib/notify';
import type { Invoice } from '@/types';

/** Received and outstanding amounts with the Receipt vouchers behind them (read from Accounts). */
export function InvoiceReceiptsCard({ invoice }: { invoice: Invoice }) {
  const b = useApi(() => api.accounts.invoiceBalance(invoice.id), [invoice.id, invoice.status]);
  if (!b.data) return null;
  const x = b.data;
  return (
    <Card className="p-4">
      <div className="eyebrow mb-3">Money received</div>
      <div className="grid grid-cols-2 gap-3 text-[13px]">
        <div className="rounded-xl bg-canvas px-3 py-2">
          <div className="text-muted">Received</div>
          <div data-testid="invoice-received" className="num font-semibold text-ink">{formatNumber(x.received, 2)}</div>
        </div>
        <div className="rounded-xl bg-canvas px-3 py-2">
          <div className="text-muted">Outstanding</div>
          <div data-testid="invoice-outstanding" className={`num font-semibold ${x.outstanding > 0 ? 'text-warn' : 'text-ok'}`}>{formatNumber(x.outstanding, 2)}</div>
        </div>
      </div>
      {x.receipts.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1.5 text-[13px]">
          {x.receipts.map((r) => (
            <li key={r.voucherId} className="flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Link to={`/accounts/vouchers/${r.voucherId}`} className="num font-medium text-brand hover:underline">{r.no ?? r.voucherId}</Link>
                <span className="text-muted">{formatDate(r.date)}</span>
              </span>
              <span className="num">{formatNumber(r.amount, 2)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** "Cancel invoice" with a reason: Accounts writes the reversing postings. Tax invoices only. */
export function CancelInvoiceButton({ invoice, onDone }: { invoice: Invoice; onDone?: () => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [err, setErr] = useState<string>();
  const [pending, setPending] = useState(false);
  if (invoice.kind !== 'TAX' || invoice.status !== 'ACTIVE') return null;
  const confirm = async () => {
    setPending(true);
    setErr(undefined);
    try {
      await api.sales.cancelInvoice(invoice.id, reason);
      notify.success('Invoice cancelled', invoice.invoiceNo);
      setOpen(false);
      onDone?.();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setPending(false);
    }
  };
  return (
    <>
      <Button variant="danger-soft" onClick={() => setOpen(true)}><Ban /> Cancel invoice</Button>
      <ConfirmDialog open={open} onOpenChange={setOpen} title={`Cancel ${invoice.invoiceNo}?`} tone="danger" confirmLabel="Cancel invoice" cancelLabel="Keep"
        description="The posting is reversed in the books and the dispatch can be invoiced again." loading={pending} onConfirm={confirm}>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="inv-cancel-reason">Reason</Label>
          <Textarea id="inv-cancel-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
          {err && <p role="alert" className="text-[13px] font-medium text-bad">{err}</p>}
        </div>
      </ConfirmDialog>
    </>
  );
}

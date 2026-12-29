import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Hourglass } from 'lucide-react';
import { api, useApi } from '@/api';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { EmptyState } from '@/components/EmptyState';
import { formatDate, formatDateTime, formatNumber } from '@/lib/format';

/** "List of Pending Approval" (ticket 03): this plant's Direct expenses waiting for the Plant Head. */
export function PendingApprovalButton() {
  const [open, setOpen] = useState(false);
  const rows = useApi(() => api.accounts.pendingExpenses(), []);
  const n = rows.data?.length ?? 0;
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}><Hourglass /> List of Pending Approval{n ? ` (${n})` : ''}</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent size="lg" title="List of Pending Approval" description="Direct expenses above the approval threshold, waiting for the Plant Head.">
          {n === 0 ? (
            <EmptyState icon={<Hourglass />} title="Nothing waiting" message="No expense vouchers are pending approval." />
          ) : (
            <div className="scrollbar-thin overflow-x-auto">
              <table className="w-full border-collapse text-[13px]" aria-label="Pending approval">
                <thead>
                  <tr className="border-b border-line text-[11px] font-semibold uppercase tracking-[0.05em] text-muted">
                    {['Bill No', 'Doc Date', 'Bill From', 'Exps of Emp', 'Aprov by Emp', 'Sent', 'Net amount'].map((h) => (
                      <th key={h} scope="col" className={`px-2 py-2 ${h === 'Net amount' ? 'text-right' : 'text-left'}`}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.data!.map((r) => (
                    <tr key={r.voucherId} className="border-b border-line/70">
                      <td className="px-2 py-2"><Link to={`/accounts/vouchers/${r.voucherId}`} onClick={() => setOpen(false)} className="num font-medium text-brand hover:underline">{r.billNo}</Link></td>
                      <td className="num px-2 py-2">{formatDate(r.date)}</td>
                      <td className="px-2 py-2">{r.billFrom}</td>
                      <td className="px-2 py-2">{r.expsOfEmp ?? ''}</td>
                      <td className="px-2 py-2">{r.aprovByEmp ?? ''}</td>
                      <td className="num px-2 py-2 text-ink-2">{r.sentAt ? formatDateTime(r.sentAt) : ''}</td>
                      <td className="num px-2 py-2 text-right">{formatNumber(r.net, 2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

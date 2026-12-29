// "Copy From" on a Direct expense (ticket 05, story 21): pick an earlier voucher of the same party.
import { api, useApi } from '@/api';
import { StatusChip } from '@/components/StatusChip';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { formatDate, formatNumber } from '@/lib/format';
import { notify } from '@/lib/notify';
import type { ExpenseTemplate } from '../voucher.actions.service';

export function CopyFromDialog({ open, onOpenChange, partyId, partyName, onPick }: {
  open: boolean; onOpenChange: (o: boolean) => void; partyId: string; partyName?: string; onPick: (t: ExpenseTemplate) => void;
}) {
  const list = useApi(() => (open && partyId ? api.accounts.copyCandidates(partyId) : Promise.resolve([])), [open, partyId]);
  const pick = async (id: string) => {
    try {
      onPick(await api.accounts.copyFrom(id));
      onOpenChange(false);
    } catch (e) {
      notify.error(e);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Copy From" description={`Earlier vouchers of ${partyName ?? 'this party'}. Lines and accounts are copied; Bill No and dates are not.`} size="lg">
        {(list.data ?? []).length === 0 ? (
          <p className="text-[13.5px] text-muted">{list.data ? 'No earlier vouchers for this party.' : 'Loading…'}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line rounded-xl border border-line">
            {list.data!.map((v) => (
              <li key={v.id}>
                <button type="button" onClick={() => void pick(v.id)}
                  className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left text-[13.5px] hover:bg-brand-soft/40">
                  <span>
                    <span className="num font-medium text-ink">{v.no ?? 'Open voucher'}</span>
                    <span className="ml-2 text-ink-2">Bill {v.expense?.billNo} · {formatDate(v.date)}</span>
                    {v.narration && <span className="block text-[12px] text-muted">{v.narration}</span>}
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="num">{formatNumber(v.expense?.totals.net ?? 0, 2)}</span>
                    <StatusChip status={v.status} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}

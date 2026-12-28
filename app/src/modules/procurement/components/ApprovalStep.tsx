import { useState } from 'react';
import { CheckCircle2, Hourglass, ShieldCheck, XCircle } from 'lucide-react';
import { api, useSession } from '@/api';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { StatusChip } from '@/components/StatusChip';
import { formatDateTime, formatINR } from '@/lib/format';
import { notify } from '@/lib/notify';
import { roleName } from '@/app/roles';
import type { ApprovalItem } from '@/types';
import { PanelShell } from './steps';
import { ScrapRateApprovalDetail } from './ScrapRateApprovalDetail';
import { useSubmit } from './useSubmit';

/** S-15 inside the receipt: the PH can approve / modify / reject here as well as from the inbox. */
export function ApprovalStep({ approvals }: { approvals: ApprovalItem[] }) {
  const session = useSession();
  const pending = approvals.find((a) => a.status === 'PENDING');
  const isPH = session?.role === 'PH';
  const [final, setFinal] = useState<{ rates: Record<string, number> } | undefined>();
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonErr, setReasonErr] = useState<string>();
  const act = useSubmit();
  const latest = pending ?? approvals[approvals.length - 1];

  const approve = async () => {
    if (!pending) return;
    const res = await act.submit(() => api.procurement.approveScrapRate(pending.id, final?.rates));
    if (res.ok) notify.success('Rate approved', 'Post-facto PO and GRN created · stock posted to the Bale Yard');
    else notify.error(res.error, 'Could not approve');
  };
  const reject = async () => {
    if (!pending) return;
    if (!reason.trim()) return setReasonErr('A reason is required');
    const res = await act.submit(() => api.procurement.rejectScrapRate(pending.id, reason));
    if (res.ok) { setRejectOpen(false); notify.info('Rate rejected', 'The purchase officer can re-rate and resubmit'); }
    else setReasonErr(res.error.message);
  };

  return (
    <PanelShell title="Approval" subtitle="The Plant Head approves, modifies or rejects the proposed rates" icon={<ShieldCheck />}
      actions={latest && <StatusChip status={latest.status} />}>
      {pending && !isPH && (
        <div className="mb-4 flex items-center gap-3 rounded-2xl bg-warn-soft px-4 py-3 text-[13.5px] text-warn ring-1 ring-inset ring-warn/20">
          <Hourglass className="size-4" /> Waiting for the Plant Head · raised {formatDateTime(pending.raisedAt)}
        </div>
      )}
      {latest ? <ScrapRateApprovalDetail key={latest.id} item={latest} readOnly={!pending || !isPH} setFinalValues={(v) => setFinal(v as { rates: Record<string, number> })} /> : <p className="text-[13.5px] text-muted">Not submitted yet.</p>}
      {pending && isPH && (
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Button variant="danger-soft" onClick={() => { setReason(''); setReasonErr(undefined); setRejectOpen(true); }}><XCircle /> Reject</Button>
          <Button variant="success" onClick={() => void approve()} loading={act.pending}><CheckCircle2 /> {final ? 'Approve with changes' : 'Approve'}</Button>
        </div>
      )}
      {approvals.length > 0 && (
        <div className="mt-5">
          <div className="eyebrow mb-2">History</div>
          <ol className="flex flex-col gap-2">
            {approvals.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-3 py-2 text-[13px]">
                <span className="flex items-center gap-2"><StatusChip status={a.status} /><span className="num text-ink-2">{formatINR(Number(a.keyValue))}</span></span>
                <span className="text-muted">{a.decidedAt ? `${roleName(a.decidedBy!)} · ${formatDateTime(a.decidedAt)}` : `Raised ${formatDateTime(a.raisedAt)}`}{a.reason && <span className="ml-1 italic text-bad">“{a.reason}”</span>}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
      <ConfirmDialog open={rejectOpen} onOpenChange={setRejectOpen} title="Reject the scrap rate" description="The purchase officer will re-rate and resubmit." tone="danger" confirmLabel="Reject" loading={act.pending} onConfirm={reject}>
        <label htmlFor="reject-reason" className="text-[13px] font-medium text-ink-2">Reason</label>
        <Textarea id="reject-reason" value={reason} onChange={(e) => setReason(e.target.value)} aria-invalid={!!reasonErr || undefined} className="mt-1" placeholder="e.g. Clear rate too high vs market" />
        {reasonErr && <p className="mt-1 text-[12.5px] font-medium text-bad">{reasonErr}</p>}
      </ConfirmDialog>
    </PanelShell>
  );
}

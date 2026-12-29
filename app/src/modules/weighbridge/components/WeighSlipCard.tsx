// Owned by the weighbridge module (ticket 12): a document's linked weigh slip, shown on its detail page.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Link2, Scale } from 'lucide-react';
import { useApi, useSession } from '@/api';
import { StatusChip } from '@/components/StatusChip';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Label } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { toErrorInfo } from '@/lib/errors';
import { formatDate, formatKg } from '@/lib/format';
import { notify } from '@/lib/notify';
import { weighbridgeApi } from '../api';
import type { SlipView } from '../service';
import type { WeighDocType } from '../types';
import { TareAlertNote } from './TareAlert';

const LINK_ROLES = ['WB', 'PH', 'SD'];
const PRINT_ROLES = ['WB', 'PH'];

const slipNet = (s: SlipView) => (s.net !== undefined ? formatKg(s.net) : `1st ${formatKg(s.firstWeight)}`);

/** Card with the document's weigh slip; offers "Link weigh slip" when none is linked (not for Scrap receipts: they make their own). */
export function WeighSlipCard({ docType, docId, vehicleNo }: { docType: WeighDocType; docId: string; vehicleNo?: string }) {
  const session = useSession();
  const { data: slip, loading } = useApi(() => weighbridgeApi.slipFor(docType, docId), [docType, docId]);
  const [linking, setLinking] = useState(false);
  const canLink = !!session && LINK_ROLES.includes(session.role) && docType !== 'SCRAP_RECEIPT';
  return (
    <section className="card p-5" aria-label="Weigh slip" data-testid="weigh-slip-card">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="eyebrow flex items-center gap-1.5"><Scale className="size-3.5" /> Weigh slip</div>
        {slip && <StatusChip status={slip.status} tone={slip.status === 'OPEN' ? 'warn' : 'ok'} label={slip.status === 'OPEN' ? 'Open' : 'Complete'} />}
      </div>
      {slip ? (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[13px] font-semibold text-ink">{slip.slipNo}</span>
            {session && PRINT_ROLES.includes(session.role) && (
              <Link to={`/weighbridge/slips/${slip.id}/print`} className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-brand hover:underline">Open slip <ArrowUpRight className="size-3.5" /></Link>
            )}
          </div>
          <dl className="num grid grid-cols-3 gap-2 text-[12.5px]">
            <div><dt className="text-muted">Gross</dt><dd className="font-semibold text-ink">{slip.gross !== undefined ? formatKg(slip.gross) : '—'}</dd></div>
            <div><dt className="text-muted">Tare</dt><dd className="font-semibold text-ink">{slip.tare !== undefined ? formatKg(slip.tare) : '—'}</dd></div>
            <div><dt className="text-muted">Net</dt><dd className="font-semibold text-ink">{slipNet(slip)}</dd></div>
          </dl>
          <TareAlertNote alert={slip.tareAlert} />
          <div className="text-[12px] text-muted">
            <span className="font-mono">{slip.vehicleNo}</span> · {formatDate(slip.firstAt)}{slip.gatePassNo ? <> · Gate pass <span className="num">{slip.gatePassNo}</span></> : null}
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-start gap-3">
          <p className="text-[13px] text-muted">{loading ? 'Loading…' : docType === 'SCRAP_RECEIPT' ? 'The weigh slip is created at the gross weighing.' : 'No weigh slip linked yet.'}</p>
          {canLink && !loading && <Button size="sm" variant="soft" onClick={() => setLinking(true)}><Link2 /> Link weigh slip</Button>}
        </div>
      )}
      {linking && <PickSlipDialog docType={docType} docId={docId} vehicleNo={vehicleNo} onClose={() => setLinking(false)} />}
    </section>
  );
}

function PickSlipDialog({ docType, docId, vehicleNo, onClose }: { docType: WeighDocType; docId: string; vehicleNo?: string; onClose: () => void }) {
  const { data } = useApi(() => weighbridgeApi.unlinkedSlips(), []);
  const slips = [...(data ?? [])].sort((a, b) => Number(b.vehicleNo === vehicleNo) - Number(a.vehicleNo === vehicleNo));
  const [slipId, setSlipId] = useState('');
  const [pending, setPending] = useState(false);
  const [serverError, setServerError] = useState<string>();
  const chosen = slipId || slips[0]?.id || '';

  const save = async () => {
    if (!chosen) return;
    setPending(true);
    setServerError(undefined);
    try {
      const s = await weighbridgeApi.link(chosen, { doc: { type: docType, id: docId } });
      notify.success(`Weigh slip ${s.slipNo} linked`, s.docNo);
      onClose();
    } catch (e) {
      setServerError(toErrorInfo(e).message);
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Link weigh slip" description="Pick the weighbridge slip of this truck."
        footer={<>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={() => void save()} disabled={!chosen} loading={pending}><Link2 /> Link slip</Button>
        </>}>
        <div className="grid gap-4">
          {data && slips.length === 0 ? <p className="text-[13px] text-muted">No unlinked weigh slips at this plant.</p> : (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="ws-pick">Weigh slip</Label>
              <Select id="ws-pick" value={chosen} onChange={(e) => setSlipId(e.target.value)}
                options={slips.map((s) => ({ value: s.id, label: `${s.slipNo} · ${s.vehicleNo} · ${s.purposeLabel} · ${slipNet(s)}` }))} />
            </div>
          )}
          {serverError && <p role="alert" className="rounded-xl bg-bad-soft px-3 py-2 text-[13px] font-medium text-bad">{serverError}</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** One-line note for print documents (GRN): the linked slip's number and net weight. */
export function WeighSlipNote({ docType, docId }: { docType: WeighDocType; docId: string }) {
  const { data: slip } = useApi(() => weighbridgeApi.slipFor(docType, docId), [docType, docId]);
  if (!slip) return null;
  return (
    <p className="mt-2 text-[12px] text-ink-2" data-testid="weigh-slip-note">
      Weigh slip <span className="num font-semibold">{slip.slipNo}</span> · {slip.vehicleNo} · Net <span className="num font-semibold">{slipNet(slip)}</span>
    </p>
  );
}

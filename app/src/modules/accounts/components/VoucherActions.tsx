// Voucher actions on the voucher screen (ticket 05): Delete (Open), Cancel with reason (Posted),
// the Attachment tab and the Cr/Dr Note tab.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Ban, Paperclip, Trash2 } from 'lucide-react';
import { api, useApi } from '@/api';
import { roleName } from '@/app/roles';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Field } from '@/components/FormField';
import { StatusChip } from '@/components/StatusChip';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatDate, formatDateTime, formatNumber } from '@/lib/format';
import { notify } from '@/lib/notify';
import { today } from '@/lib/time';
import type { Voucher } from '../types';
import type { NoteType } from '../voucher.actions.types';

const money = (x: number) => formatNumber(x, 2);
const fileSize = (b: number) => (b >= 1024 * 1024 ? `${formatNumber(b / 1024 / 1024, 1)} MB` : `${formatNumber(Math.max(1, Math.round(b / 1024)))} KB`);
const isNote = (v: Voucher) => v.type === 'DBN' || v.type === 'CRN';
/**
 * Vouchers raised from another document are corrected there, not cancelled here. A Payment voucher raised by a bill
 * payment can be cancelled: that reverses the bill payment too.
 */
const EXTERNAL = (v: Voucher) => !!v.origin && !['JV', 'DE', 'PV', 'RV', 'DBN', 'CRN'].includes(v.origin.type)
  && !(v.type === 'PV' && ['PB', 'SIV'].includes(v.origin.type));

export function VoucherActions({ v }: { v: Voucher }) {
  const navigate = useNavigate();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [err, setErr] = useState<string>();
  const [pending, setPending] = useState(false);

  const del = async () => {
    setPending(true);
    try {
      await api.accounts.deleteVoucher(v.id);
      notify.success('Open voucher deleted');
      navigate('/accounts/vouchers');
    } catch (e) {
      notify.error(e);
    } finally {
      setPending(false);
    }
  };
  const cancel = async () => {
    setPending(true);
    setErr(undefined);
    try {
      const c = await api.accounts.cancelVoucher(v.id, reason);
      notify.success('Voucher cancelled', `${c.no}: reversing entries posted`);
      setCancelOpen(false);
      setReason('');
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setPending(false);
    }
  };

  const canCancel = v.status === 'POSTED' && !EXTERNAL(v);
  const showNotes = !isNote(v) && (v.status === 'POSTED' || v.status === 'CANCELLED');
  return (
    <>
      {v.cancelled && (
        <Card className="border-bad/40 bg-bad-soft p-4 text-[13.5px]" data-testid="voucher-cancelled">
          <p className="font-semibold text-bad">Cancelled on {formatDateTime(v.cancelled.at)} by {roleName(v.cancelled.by)}</p>
          <p className="text-ink-2">Reason: {v.cancelled.reason}. Reversing entries were posted; the original entries stay on the statement.</p>
        </Card>
      )}
      {(v.status === 'OPEN' || canCancel) && (
        <div className="flex flex-wrap gap-2">
          {v.status === 'OPEN' && <Button variant="danger-soft" onClick={() => setConfirmDelete(true)}><Trash2 /> Delete</Button>}
          {canCancel && <Button variant="danger-soft" onClick={() => setCancelOpen(true)}><Ban /> Cancel voucher</Button>}
        </div>
      )}

      <Tabs defaultValue="attachment">
        <TabsList>
          <TabsTrigger value="attachment" count={v.attachments?.length ?? 0}>Attachment</TabsTrigger>
          {showNotes && <TabsTrigger value="notes">Cr/Dr Note</TabsTrigger>}
        </TabsList>
        <TabsContent value="attachment" className="mt-3"><AttachmentTab v={v} /></TabsContent>
        {showNotes && <TabsContent value="notes" className="mt-3"><NotesTab v={v} /></TabsContent>}
      </Tabs>

      <ConfirmDialog open={confirmDelete} onOpenChange={setConfirmDelete} title="Delete this Open voucher?" tone="danger" confirmLabel="Delete"
        description="It has no postings, so nothing else changes." loading={pending} onConfirm={del} />
      <ConfirmDialog open={cancelOpen} onOpenChange={(o) => { setCancelOpen(o); if (!o) setErr(undefined); }} title={`Cancel ${v.no}?`} tone="danger" confirmLabel="Cancel voucher" cancelLabel="Keep it"
        description="Reversing entries are posted on the voucher date. Nothing is deleted." loading={pending} onConfirm={cancel}>
        <Field label="Reason" htmlFor="cancel-reason" required error={err}>
          <Textarea id="cancel-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </ConfirmDialog>
    </>
  );
}

function AttachmentTab({ v }: { v: Voucher }) {
  const list = v.attachments ?? [];
  const attach = async (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    try {
      await api.accounts.addAttachment(v.id, { fileName: f.name, size: f.size });
      notify.success('Attached', f.name);
    } catch (e) {
      notify.error(e);
    }
  };
  const remove = async (id: string) => {
    try {
      await api.accounts.removeAttachment(v.id, id);
    } catch (e) {
      notify.error(e);
    }
  };
  return (
    <Card className="overflow-hidden">
      {list.length === 0 ? (
        <p className="p-4 text-[13.5px] text-muted">No scanned bill attached yet.</p>
      ) : (
        <table className="w-full border-collapse text-[13.5px]">
          <thead>
            <tr className="border-b border-line bg-canvas/60 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted">
              <th scope="col" className="px-4 py-2.5 text-left">File</th>
              <th scope="col" className="px-4 py-2.5 text-right">Size</th>
              <th scope="col" className="px-4 py-2.5 text-left">Uploaded by</th>
              <th scope="col" className="px-4 py-2.5 text-left">At</th>
              <th scope="col" className="w-10 px-4 py-2.5" />
            </tr>
          </thead>
          <tbody>
            {list.map((a) => (
              <tr key={a.id} className="border-b border-line/70">
                <td className="px-4 py-2.5 font-medium"><Paperclip className="mr-1.5 inline size-3.5 text-muted" />{a.fileName}</td>
                <td className="num px-4 py-2.5 text-right">{fileSize(a.size)}</td>
                <td className="px-4 py-2.5 text-ink-2">{roleName(a.uploadedBy)}</td>
                <td className="num px-4 py-2.5 text-ink-2">{formatDateTime(a.uploadedAt)}</td>
                <td className="px-4 py-2.5">
                  {v.status === 'OPEN' && <Button size="icon-sm" variant="ghost" aria-label={`Remove ${a.fileName}`} onClick={() => void remove(a.id)}><Trash2 /></Button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {v.status !== 'CANCELLED' && (
        <div className="border-t border-line p-3">
          <label className="inline-flex cursor-pointer items-center gap-2 text-[13.5px] font-medium text-brand">
            <Paperclip className="size-4" /> Attach scanned bill
            <input type="file" aria-label="Attach scanned bill" className="sr-only" onChange={(e) => { void attach(e.target.files); e.target.value = ''; }} />
          </label>
          <p className="mt-1 text-[12px] text-muted">Only the file name and size are recorded.</p>
        </div>
      )}
    </Card>
  );
}

const NOTE_TYPES: { value: NoteType; label: string }[] = [{ value: 'DBN', label: 'Debit note' }, { value: 'CRN', label: 'Credit note' }];

function NotesTab({ v }: { v: Voucher }) {
  const s = useApi(() => api.accounts.notesOf(v.id), [v.id]);
  const [type, setType] = useState<NoteType>('DBN');
  const [date, setDate] = useState(today() < v.date ? v.date : today());
  const [amount, setAmount] = useState('');
  const [narration, setNarration] = useState('');
  const [err, setErr] = useState<string>();
  const [pending, setPending] = useState(false);
  const raise = async () => {
    setPending(true);
    setErr(undefined);
    try {
      const n = await api.accounts.raiseNote(v.id, { type, date, amount: Number(amount), narration });
      notify.success(`${type === 'DBN' ? 'Debit' : 'Credit'} note posted`, n.no);
      setAmount('');
      setNarration('');
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setPending(false);
    }
  };
  const d = s.data;
  return (
    <Card className="flex flex-col gap-4 p-4">
      <dl className="grid grid-cols-3 gap-4 text-[13.5px]">
        <div><dt className="eyebrow">Voucher amount</dt><dd className="num font-medium" data-testid="notes-amount">{d ? money(d.amount) : ''}</dd></div>
        <div><dt className="eyebrow">Notes</dt><dd className="num font-medium" data-testid="notes-total">{d ? money(d.notesTotal) : ''}</dd></div>
        <div><dt className="eyebrow">Net after notes</dt><dd className="num font-semibold text-ink" data-testid="notes-net">{d ? money(d.net) : ''}</dd></div>
      </dl>
      {d && d.notes.length > 0 && (
        <table className="w-full border-collapse text-[13.5px]" aria-label="Notes">
          <thead>
            <tr className="border-b border-line text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted">
              <th scope="col" className="py-2 text-left">Doc No</th>
              <th scope="col" className="py-2 text-left">Date</th>
              <th scope="col" className="py-2 text-left">Narration</th>
              <th scope="col" className="py-2 text-right">Amount</th>
              <th scope="col" className="py-2 pl-4 text-left">Status</th>
            </tr>
          </thead>
          <tbody>
            {d.notes.map((n) => (
              <tr key={n.id} className="border-b border-line/70">
                <td className="py-2"><Link to={`/accounts/vouchers/${n.id}`} className="num font-medium text-brand hover:underline">{n.no}</Link></td>
                <td className="num py-2 text-ink-2">{formatDate(n.date)}</td>
                <td className="py-2 text-ink-2">{n.narration ?? ''}</td>
                <td className="num py-2 text-right">{money(n.lines.reduce((t, l) => t + l.debit, 0))}</td>
                <td className="py-2 pl-4"><StatusChip status={n.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {v.status === 'POSTED' && (
        <div className="grid grid-cols-1 items-end gap-3 border-t border-line pt-4 md:grid-cols-5">
          <Field label="Note type" htmlFor="note-type"><Select id="note-type" value={type} onChange={(e) => setType(e.target.value as NoteType)} options={NOTE_TYPES} /></Field>
          <Field label="Note date" htmlFor="note-date"><Input id="note-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Note amount" htmlFor="note-amount" required><Input id="note-amount" inputMode="decimal" className="num text-right" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
          <Field label="Note narration" htmlFor="note-narration"><Input id="note-narration" value={narration} onChange={(e) => setNarration(e.target.value)} /></Field>
          <Button onClick={() => void raise()} disabled={pending}>Raise note</Button>
          {err && <p role="alert" className="col-span-full text-[13.5px] font-medium text-bad">{err}</p>}
        </div>
      )}
    </Card>
  );
}

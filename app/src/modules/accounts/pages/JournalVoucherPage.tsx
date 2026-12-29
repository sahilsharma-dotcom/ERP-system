import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import { api, useApi } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Label, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { formatNumber } from '@/lib/format';
import { today } from '@/lib/time';
import { notify } from '@/lib/notify';
import { HEAD_LABELS } from '../components/bits';

interface LineState { accountId: string; debit: string; credit: string }
const blank = (): LineState => ({ accountId: '', debit: '', credit: '' });
const toPaise = (s: string) => Math.round((Number(s) || 0) * 100);

/** Journal voucher: any number of debit and credit lines that must balance (story 36). */
export function JournalVoucherPage() {
  const navigate = useNavigate();
  const accounts = useApi(() => api.accounts.list(), []);
  const [date, setDate] = useState(today());
  const [narration, setNarration] = useState('');
  const [lines, setLines] = useState<LineState[]>([blank(), blank()]);
  const [err, setErr] = useState<string>();
  const [pending, setPending] = useState(false);

  const options = useMemo(() => (accounts.data ?? []).map((a) => ({ value: a.id, label: `${a.name} · ${HEAD_LABELS[a.head]}` })), [accounts.data]);
  const dr = lines.reduce((s, l) => s + toPaise(l.debit), 0);
  const cr = lines.reduce((s, l) => s + toPaise(l.credit), 0);
  const diff = dr - cr;
  const filled = lines.filter((l) => l.accountId && (toPaise(l.debit) || toPaise(l.credit)));
  const ready = dr > 0 && diff === 0 && filled.length >= 2;

  const set = (i: number, patch: Partial<LineState>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  const post = async () => {
    setPending(true);
    setErr(undefined);
    try {
      const v = await api.accounts.createJournal({
        date, narration,
        lines: filled.map((l) => ({ accountId: l.accountId, debit: Number(l.debit) || 0, credit: Number(l.credit) || 0 })),
      });
      notify.success('Journal voucher posted', v.no);
      navigate(`/accounts/vouchers/${v.id}`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Accounts" title="Journal voucher" subtitle="Provisions, transfers and corrections. Debits must equal credits."
        breadcrumbs={[{ label: 'Vouchers', to: '/accounts/vouchers' }, { label: 'New journal' }]} />

      <Card className="grid grid-cols-1 gap-4 p-4 md:grid-cols-[200px_1fr]">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="jv-date">Doc Date</Label>
          <Input id="jv-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="jv-narration">Narration</Label>
          <Textarea id="jv-narration" rows={1} value={narration} onChange={(e) => setNarration(e.target.value)} />
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="scrollbar-thin overflow-x-auto">
          <table className="w-full border-collapse text-[13.5px]">
            <thead>
              <tr className="border-b border-line bg-canvas/60 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted">
                <th scope="col" className="w-10 px-4 py-2.5 text-left">#</th>
                <th scope="col" className="px-4 py-2.5 text-left">Account</th>
                <th scope="col" className="w-40 px-4 py-2.5 text-right">Debit</th>
                <th scope="col" className="w-40 px-4 py-2.5 text-right">Credit</th>
                <th scope="col" className="w-12 px-2 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {lines.map((l, i) => (
                <tr key={i} className="border-b border-line/70">
                  <td className="num px-4 py-2 text-muted">{i + 1}</td>
                  <td className="px-4 py-2">
                    <Select aria-label={`Account line ${i + 1}`} value={l.accountId} onChange={(e) => set(i, { accountId: e.target.value })} placeholder="Pick an account" options={options} />
                  </td>
                  <td className="px-4 py-2">
                    <Input aria-label={`Debit line ${i + 1}`} inputMode="decimal" className="num text-right" value={l.debit} onChange={(e) => set(i, { debit: e.target.value, credit: e.target.value ? '' : l.credit })} />
                  </td>
                  <td className="px-4 py-2">
                    <Input aria-label={`Credit line ${i + 1}`} inputMode="decimal" className="num text-right" value={l.credit} onChange={(e) => set(i, { credit: e.target.value, debit: e.target.value ? '' : l.debit })} />
                  </td>
                  <td className="px-2 py-2">
                    {lines.length > 2 && (
                      <Button size="icon-sm" variant="ghost" aria-label={`Remove line ${i + 1}`} onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}><Trash2 /></Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-line-strong bg-canvas/60 font-semibold text-ink">
                <td className="px-4 py-3" colSpan={2}>
                  <Button size="sm" variant="soft" onClick={() => setLines((ls) => [...ls, blank()])}><Plus /> Add line</Button>
                </td>
                <td className="num px-4 py-3 text-right">{formatNumber(dr / 100, 2)}</td>
                <td className="num px-4 py-3 text-right">{formatNumber(cr / 100, 2)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>

      <div className="flex flex-wrap items-center justify-end gap-3">
        {diff !== 0 && (
          <p className="text-[13.5px] text-warn">Difference <span data-testid="jv-difference" className="num font-semibold">{formatNumber(Math.abs(diff) / 100, 2)}</span> {diff > 0 ? 'more debit' : 'more credit'}</p>
        )}
        {err && <p role="alert" className="text-[13.5px] font-medium text-bad">{err}</p>}
        <Button onClick={post} disabled={!ready || pending}>Post voucher</Button>
      </div>
    </div>
  );
}

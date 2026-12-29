import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookUser, Plus, Search } from 'lucide-react';
import { api, useApi, useSession } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { EmptyState, ErrorState } from '@/components/EmptyState';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge, Skeleton } from '@/components/ui/misc';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Field } from '@/components/FormField';
import { notify } from '@/lib/notify';
import { HEAD_LABELS } from '../components/bits';
import type { AccountHead, AccountView } from '../types';

const ADDABLE_HEADS: AccountHead[] = ['EXPENSES', 'INCOME', 'ASSETS', 'LIABILITIES', 'BANK_CASH', 'DUTIES_TAXES'];

function AddAccountDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [name, setName] = useState('');
  const [head, setHead] = useState<AccountHead | ''>('EXPENSES');
  const [hsnSac, setHsnSac] = useState('');
  const [gstRate, setGstRate] = useState('');
  const [err, setErr] = useState<string>();
  const [pending, setPending] = useState(false);

  const save = async () => {
    if (!head) return setErr('Pick a head');
    setPending(true);
    try {
      const a = await api.accounts.create({ name, head, hsnSac: hsnSac || undefined, gstRate: gstRate ? Number(gstRate) : undefined });
      notify.success('Account added', a.name);
      setName(''); setHsnSac(''); setGstRate(''); setErr(undefined);
      onOpenChange(false);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Add account" description="Parties appear automatically under Sundry Debtors / Creditors."
        footer={<><Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button><Button onClick={save} disabled={pending}>Save account</Button></>}>
        <div className="grid gap-4">
          <Field label="Account name" htmlFor="acc-name" required error={err}>
            <Input id="acc-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Hotel Boarding & Lodging" />
          </Field>
          <Field label="Head" htmlFor="acc-head" required>
            <Select id="acc-head" value={head} onChange={(e) => setHead(e.target.value as AccountHead)} options={ADDABLE_HEADS.map((h) => ({ value: h, label: HEAD_LABELS[h] }))} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Default HSN/SAC" htmlFor="acc-hsn"><Input id="acc-hsn" value={hsnSac} onChange={(e) => setHsnSac(e.target.value)} /></Field>
            <Field label="Default GST %" htmlFor="acc-gst"><Input id="acc-gst" type="number" inputMode="decimal" value={gstRate} onChange={(e) => setGstRate(e.target.value)} /></Field>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function AccountRow({ a, canEdit }: { a: AccountView; canEdit: boolean }) {
  const deactivate = async () => {
    try {
      await api.accounts.deactivate(a.id);
      notify.success('Account deactivated', a.name);
    } catch (e) {
      notify.error(e);
    }
  };
  return (
    <tr data-testid={`account-row-${a.name}`} className="border-b border-line/70 last:border-0 hover:bg-brand-soft/40">
      <td className="px-4 py-2.5">
        <Link to={`/accounts/statement/${a.id}`} className="font-medium text-ink hover:text-brand hover:underline">{a.name}</Link>
      </td>
      <td className="px-4 py-2.5 text-ink-2">
        <div className="flex flex-wrap gap-1.5">
          {a.kind === 'PARTY' && <Badge tone="info">Party</Badge>}
          {a.system && <Badge tone="neutral">Standard</Badge>}
          {!a.active && <Badge tone="bad">Inactive</Badge>}
        </div>
      </td>
      <td className="num px-4 py-2.5 text-ink-2">{a.hsnSac ?? ''}{a.gstRate != null ? ` · ${a.gstRate}%` : ''}</td>
      <td className="px-4 py-2.5 text-right">
        {canEdit && a.kind === 'LEDGER' && !a.system && a.active && (
          <Button size="sm" variant="ghost" onClick={deactivate}>Deactivate</Button>
        )}
      </td>
    </tr>
  );
}

export function ChartOfAccountsPage() {
  const session = useSession();
  const [q, setQ] = useState('');
  const [head, setHead] = useState('');
  const [showInactive, setShowInactive] = useState(true);
  const [adding, setAdding] = useState(false);
  const heads = useApi(() => api.accounts.heads(), []);
  const list = useApi(() => api.accounts.list({ q, head: (head || undefined) as AccountHead | undefined, includeInactive: showInactive }), [q, head, showInactive]);
  const canEdit = !!session && ['AC', 'PH'].includes(session.role);

  const grouped = useMemo(() => {
    const rows = list.data ?? [];
    // Unfiltered, every head shows (even empty) so the chart reads complete; filtered, only heads with matches.
    const filtered = !!(q.trim() || head);
    return (heads.data ?? []).map((h) => ({ ...h, rows: rows.filter((r) => r.head === h.id) })).filter((g) => !filtered || g.rows.length > 0);
  }, [list.data, heads.data, q, head]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Accounts" title="Chart of accounts" subtitle="Every ledger grouped under its head. Parties appear automatically."
        actions={canEdit && <Button onClick={() => setAdding(true)}><Plus /> Add account</Button>} />

      <Card className="grid grid-cols-1 gap-3 p-4 md:grid-cols-[1fr_220px_auto] md:items-center">
        <Input aria-label="Search accounts" placeholder="Search by name or head" leading={<Search className="size-4" />} value={q} onChange={(e) => setQ(e.target.value)} />
        <Select aria-label="Head" value={head} onChange={(e) => setHead(e.target.value)} placeholder="All heads" options={(heads.data ?? []).map((h) => ({ value: h.id, label: h.label }))} />
        <label className="flex items-center gap-2 text-[13.5px] text-ink-2">
          <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} /> Show inactive
        </label>
      </Card>

      {list.error && <ErrorState message={list.error.message} onRetry={list.reload} />}
      {!list.data && list.loading ? (
        <Skeleton className="h-64 rounded-2xl" />
      ) : grouped.length === 0 ? (
        <Card><EmptyState icon={<BookUser />} message="No accounts match this search" /></Card>
      ) : (
        grouped.map((g) => (
          <Card key={g.id} className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-line bg-canvas/60 px-4 py-2.5">
              <h2 className="text-[14px] font-semibold text-ink">{g.label}</h2>
              <span className="num text-[12.5px] text-muted">{g.rows.length}</span>
            </div>
            {g.rows.length === 0 ? (
              <p className="px-4 py-3 text-[13px] text-muted">No accounts under this head yet.</p>
            ) : (
              <div className="scrollbar-thin overflow-x-auto">
                <table className="w-full border-collapse text-[13.5px]">
                  <tbody>{g.rows.map((a) => <AccountRow key={a.id} a={a} canEdit={canEdit} />)}</tbody>
                </table>
              </div>
            )}
          </Card>
        ))
      )}

      <AddAccountDialog open={adding} onOpenChange={setAdding} />
    </div>
  );
}

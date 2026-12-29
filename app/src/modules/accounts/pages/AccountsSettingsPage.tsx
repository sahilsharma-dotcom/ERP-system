import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { api, useApi, useSession } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { Field } from '@/components/FormField';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatINR } from '@/lib/format';
import { notify } from '@/lib/notify';

/** Plant settings for Accounts (ticket 03): the Direct expense approval threshold. Plant Head edits; Accountant reads. */
export function AccountsSettingsPage() {
  const session = useSession();
  const canEdit = session?.role === 'PH';
  const threshold = useApi(() => api.accounts.expenseApprovalThreshold(), []);
  const [value, setValue] = useState('');
  const [err, setErr] = useState<string>();
  const [pending, setPending] = useState(false);
  useEffect(() => { if (threshold.data !== undefined) setValue(String(threshold.data)); }, [threshold.data]);

  const save = async () => {
    setPending(true);
    setErr(undefined);
    try {
      const n = value.trim() === '' ? NaN : Number(value);
      const s = await api.accounts.setExpenseApprovalThreshold(n);
      notify.success('Threshold saved', formatINR(s.expenseApprovalThreshold ?? n));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Accounts" title="Accounts settings" subtitle="Plant settings used by vouchers at this plant." />
      <Card className="max-w-xl">
        <CardHeader title="Expense voucher approval" icon={<ShieldCheck />}
          subtitle={canEdit ? 'A Direct expense whose net amount is above this goes to your approvals inbox instead of posting.' : 'Only the Plant Head can change this.'} />
        <CardBody className="flex flex-wrap items-end gap-3">
          <Field label="Approval threshold (₹)" htmlFor="exp-threshold" error={err}>
            <Input id="exp-threshold" inputMode="decimal" className="num w-48 text-right" value={value} readOnly={!canEdit}
              onChange={(e) => setValue(e.target.value.replace(/[^\d.]/g, ''))} />
          </Field>
          {canEdit && <Button onClick={() => void save()} disabled={pending}>Save</Button>}
        </CardBody>
      </Card>
    </div>
  );
}

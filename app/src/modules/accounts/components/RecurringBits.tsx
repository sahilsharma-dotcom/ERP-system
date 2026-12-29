import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Repeat } from 'lucide-react';
import { api, useApi } from '@/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Field } from '@/components/FormField';
import { notify } from '@/lib/notify';
import { periodLabel } from '../recurring.logic';
import type { RecurringFrequency } from '../recurring.types';
import type { Voucher } from '../types';

/** "Drafted from recurring voucher Office rent for Jan 2027": shown on a voucher the sweep drafted. */
export function RecurringOrigin({ voucherId }: { voucherId: string }) {
  const r = useApi(() => api.accounts.recurringFor(voucherId), [voucherId]);
  if (!r.data) return null;
  const { definition, period } = r.data;
  return (
    <Card className="flex items-center gap-2 p-4 text-[13.5px] text-ink-2" data-testid="recurring-origin">
      <Repeat className="size-4 text-brand" aria-hidden />
      <span>
        Drafted from recurring voucher <Link to="/accounts/recurring" className="font-medium text-brand hover:underline">{definition.name}</Link> for {periodLabel(period)}.
        {' '}Enter the Bill No from the vendor bill, check and post.
      </span>
    </Card>
  );
}

/** Set up a recurring voucher from a Direct expense. */
export function MakeRecurringDialog({ v, open, onOpenChange }: { v: Voucher; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [name, setName] = useState(v.narration ?? v.expense?.billFrom.name ?? '');
  const [frequency, setFrequency] = useState<RecurringFrequency>('MONTHLY');
  const [day, setDay] = useState(String(Number(v.date.slice(8, 10))));
  const [err, setErr] = useState<string>();
  const [pending, setPending] = useState(false);
  const save = async () => {
    setPending(true);
    try {
      const r = await api.accounts.createRecurring({ fromVoucherId: v.id, name, frequency, day: Number(day) });
      notify.success('Recurring voucher set up', `${r.name}: first draft ${periodLabel(r.startMonth)}`);
      setErr(undefined);
      onOpenChange(false);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setPending(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Make recurring" description="Party, accounts, lines and allocation are copied. Each due date the voucher is drafted as Open for you to enter the Bill No and post."
        footer={<><Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button><Button onClick={save} disabled={pending}>Set up</Button></>}>
        <div className="grid gap-4">
          <Field label="Name" htmlFor="rc-name" required error={err}><Input id="rc-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Office rent" /></Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Frequency" htmlFor="rc-freq" required>
              <Select id="rc-freq" value={frequency} onChange={(e) => setFrequency(e.target.value as RecurringFrequency)}
                options={[{ value: 'MONTHLY', label: 'Monthly' }, { value: 'QUARTERLY', label: 'Quarterly' }]} />
            </Field>
            <Field label="Day of month" htmlFor="rc-day" required><Input id="rc-day" type="number" inputMode="numeric" min={1} max={31} value={day} onChange={(e) => setDay(e.target.value)} /></Field>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** On a Direct expense: where it came from (if drafted) and a "Make recurring" action. */
export function RecurringBar({ v }: { v: Voucher }) {
  const [open, setOpen] = useState(false);
  if (v.type !== 'DE' || !v.expense) return null;
  return (
    <>
      <RecurringOrigin voucherId={v.id} />
      {v.status !== 'CANCELLED' && (
        <div className="flex justify-end">
          <Button variant="secondary" size="sm" onClick={() => setOpen(true)}><Repeat /> Make recurring</Button>
          {open && <MakeRecurringDialog v={v} open={open} onOpenChange={setOpen} />}
        </div>
      )}
    </>
  );
}

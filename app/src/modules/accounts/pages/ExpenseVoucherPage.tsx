import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import { api, useApi } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { ErrorState } from '@/components/EmptyState';
import { Field } from '@/components/FormField';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Input, Label, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/misc';
import { formatNumber } from '@/lib/format';
import { stateName } from '@/lib/gstin';
import { notify } from '@/lib/notify';
import { today } from '@/lib/time';
import { HEAD_LABELS } from '../components/bits';
import { computeExpense } from '../expense.logic';
import { CopyFromDialog } from '../components/CopyFromDialog';
import type { ExpenseTemplate } from '../voucher.actions.service';
import { CostAllocationPanel, allocationFromVoucher, allocationInput, emptyAllocation } from '../components/CostAllocation';
import { RecurringOrigin } from '../components/RecurringBits';
import type { ExpenseInputType, ExpenseLineInput, Voucher } from '../types';
import { PendingApprovalButton } from '../components/PendingApprovalList';
import { MistakeNote, SmartDefaultsNote, SuggestedTag, suggestedProps } from '../components/SmartDefaults';
import { mistakeWarnings, type SmartDefaults } from '../smartDefaults.logic';

const INPUT_TYPES: { value: ExpenseInputType; label: string }[] = [
  { value: 'GST_INPUT', label: 'GST Input' },
  { value: 'NO_INPUT', label: 'No Input' },
  { value: 'INELIGIBLE', label: 'Ineligible' },
];
const YN = [{ value: 'Y', label: 'Y' }, { value: 'N', label: 'N' }];

interface LineState {
  item: string; hsnSac: string; unit: string; nos: string; recQty: string; billQty: string; rate: string;
  rcm: 'Y' | 'N'; input: 'Y' | 'N'; gstRate: string; packPct: string; discPct: string;
  /** Fields filled in by smart defaults (ticket 19), until the user changes them. */
  sug?: ('hsnSac' | 'gstRate')[];
}
type LineDefaults = { hsnSac?: string; gstRate?: number };
const started = (l: LineState) => !!(l.item || l.billQty || l.rate);
/** A not-yet-started line takes the suggested HSN/SAC and GST rate, marked as suggested. */
const withDefaults = (l: LineState, d: LineDefaults): LineState => {
  const sug: NonNullable<LineState['sug']> = [];
  const next = { ...l };
  if (d.hsnSac) { next.hsnSac = d.hsnSac; sug.push('hsnSac'); }
  if (d.gstRate) { next.gstRate = String(d.gstRate); sug.push('gstRate'); }
  return { ...next, sug };
};
const blank = (d: { hsnSac: string; gstRate: number } = { hsnSac: '', gstRate: 0 }): LineState => ({
  item: '', hsnSac: d.hsnSac, unit: '', nos: '', recQty: '', billQty: '', rate: '', rcm: 'N', input: 'Y', gstRate: d.gstRate ? String(d.gstRate) : '', packPct: '', discPct: '',
});
const n = (s: string): number | undefined => (s.trim() === '' ? undefined : Number(s));
const toInput = (l: LineState): ExpenseLineInput => ({
  item: l.item, hsnSac: l.hsnSac || undefined, unit: l.unit || undefined, nos: n(l.nos), recQty: n(l.recQty),
  billQty: n(l.billQty) ?? 0, rate: n(l.rate) ?? 0, gstRate: n(l.gstRate) ?? 0, packPct: n(l.packPct), discPct: n(l.discPct),
  rcm: l.rcm === 'Y', input: l.input === 'Y',
});
const fromVoucher = (l: ExpenseLineInput): LineState => ({
  item: l.item, hsnSac: l.hsnSac ?? '', unit: l.unit ?? '', nos: l.nos?.toString() ?? '', recQty: l.recQty?.toString() ?? '',
  billQty: String(l.billQty), rate: String(l.rate), rcm: l.rcm ? 'Y' : 'N', input: l.input ? 'Y' : 'N', gstRate: String(l.gstRate),
  packPct: l.packPct?.toString() ?? '', discPct: l.discPct?.toString() ?? '',
});
const money = (x: number) => formatNumber(x, 2);

/** "+ Add vendor": a new service vendor (Party kind SERVICE) from inside the voucher (story 10). */
function AddVendorDialog({ open, onOpenChange, initialName, onAdded }: { open: boolean; onOpenChange: (o: boolean) => void; initialName: string; onAdded: (id: string) => void }) {
  const [name, setName] = useState(initialName);
  const [town, setTown] = useState('');
  const [gstin, setGstin] = useState('');
  const [err, setErr] = useState<string>();
  useEffect(() => { if (open) setName(initialName); }, [open, initialName]);
  const save = async () => {
    try {
      const p = await api.parties.create({ name, town, type: 'supplier', kind: 'SERVICE', gstRegistered: !!gstin.trim(), gstin: gstin.trim() || undefined });
      notify.success('Service vendor added', p.name);
      setErr(undefined); setTown(''); setGstin('');
      onAdded(p.id);
      onOpenChange(false);
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Add service vendor" description="Added to Parties as a service vendor (Sundry Creditors)."
        footer={<><Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button><Button onClick={save}>Save vendor</Button></>}>
        <div className="grid gap-4">
          <Field label="Vendor name" htmlFor="ven-name" required error={err}><Input id="ven-name" value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Town" htmlFor="ven-town"><Input id="ven-town" value={town} onChange={(e) => setTown(e.target.value)} /></Field>
          <Field label="GSTIN" htmlFor="ven-gstin" hint="Leave blank for an unregistered vendor"><Input id="ven-gstin" value={gstin} onChange={(e) => setGstin(e.target.value)} /></Field>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Detail({ label, value, testId }: { label: string; value?: string; testId: string }) {
  return (
    <div>
      <p className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted">{label}</p>
      <p data-testid={testId} className="text-[13.5px] text-ink">{value || '—'}</p>
    </div>
  );
}

/** Direct Expenses Entry (ticket 02): a vendor bill that isn't a stock purchase. Save as Open or post. */
export function ExpenseVoucherPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const existing = useApi(() => (id ? api.accounts.voucher(id) : Promise.resolve(undefined as Voucher | undefined)), [id]);
  const accounts = useApi(() => api.accounts.list(), []);
  const parties = useApi(() => api.parties.list({ type: 'supplier' }), []);
  const plant = useApi(() => api.masters.plant(), []);

  const [date, setDate] = useState(today());
  const [billNo, setBillNo] = useState('');
  const [billDate, setBillDate] = useState(today());
  const [partyId, setPartyId] = useState('');
  const [shipFromId, setShipFromId] = useState('');
  const [debitId, setDebitId] = useState('');
  const [creditId, setCreditId] = useState('');
  const [inputType, setInputType] = useState<ExpenseInputType>('GST_INPUT');
  const [narration, setNarration] = useState('');
  const [expsOfEmp, setExpsOfEmp] = useState('');
  const [aprovByEmp, setAprovByEmp] = useState('');
  const [lines, setLines] = useState<LineState[]>([blank()]);
  const [allocation, setAllocation] = useState(emptyAllocation);
  const [vendorDialog, setVendorDialog] = useState<string | null>(null);
  const [err, setErr] = useState<string>();
  const [pending, setPending] = useState(false);
  const [loadedId, setLoadedId] = useState<string>();
  // Smart defaults (ticket 19): what was suggested from the party's last voucher, and which fields still hold it.
  const [partyDefaults, setPartyDefaults] = useState<SmartDefaults>();
  const [sugDebit, setSugDebit] = useState(false);
  const [sugAlloc, setSugAlloc] = useState(false);

  // Load an Open voucher into the form once.
  const x = existing.data;
  useEffect(() => {
    if (!x?.expense || loadedId === x.id) return;
    const e = x.expense;
    setLoadedId(x.id);
    setDate(x.date); setBillNo(e.billNo); setBillDate(e.billDate); setPartyId(e.billFrom.partyId); setShipFromId(e.shipFrom?.partyId ?? '');
    setDebitId(e.debitAccountId); setCreditId(e.creditAccountId); setInputType(e.inputType); setNarration(x.narration ?? '');
    setLines(e.lines.map(fromVoucher));
    setExpsOfEmp(e.expsOfEmp ?? ''); setAprovByEmp(e.aprovByEmp ?? '');
    setAllocation(allocationFromVoucher(x.costAllocation));
  }, [x, loadedId]);

  const party = useMemo(() => (parties.data ?? []).find((p) => p.id === partyId), [parties.data, partyId]);
  const billFrom = useApi(() => (partyId ? api.accounts.billFromDetails(partyId) : Promise.resolve(undefined)), [partyId]);
  const expenseOptions = useMemo(() => (accounts.data ?? []).filter((a) => a.head === 'EXPENSES').map((a) => ({ value: a.id, label: a.name })), [accounts.data]);
  const allOptions = useMemo(() => (accounts.data ?? []).map((a) => ({ value: a.id, label: `${a.name} · ${HEAD_LABELS[a.head]}` })), [accounts.data]);
  const partyOptions = useMemo(() => (parties.data ?? []).map((p) => ({ value: p.id, label: p.name, hint: [p.town, p.gstin].filter(Boolean).join(' · ') })), [parties.data]);

  const plantState = plant.data?.stateCode ?? '05';
  const calc = useMemo(() => computeExpense(lines.map(toInput), party?.stateCode ?? plantState, plantState, inputType), [lines, party, plantState, inputType]);

  const hints = useApi(() => (partyId ? api.accounts.expenseHints(partyId) : Promise.resolve(undefined)), [partyId]);
  const pickParty = async (pid: string) => {
    setPartyId(pid);
    setCreditId(api.accounts.partyAccountId(pid));
    if (!pid) return;
    // Smart defaults from the party's most recent posted voucher; with no history the expense account's defaults apply.
    const d = (await api.accounts.expenseHints(pid)).defaults;
    setPartyDefaults(d);
    if (!d) return;
    if (d.debitAccountId && (!debitId || sugDebit)) { setDebitId(d.debitAccountId); setSugDebit(true); }
    setLines((ls) => ls.map((l) => (started(l) ? l : withDefaults(l, d))));
    if (d.costAllocation && (!allocation.lines.length || sugAlloc)) {
      setAllocation({ mode: d.costAllocation.mode, lines: d.costAllocation.lines.map((l) => ({ costCentreId: l.costCentreId, value: String(l.value) })) });
      setSugAlloc(true);
    }
  };
  const pickDebit = async (aid: string) => {
    setDebitId(aid);
    setSugDebit(false);
    if (!aid) return;
    const d = await api.accounts.expenseLineDefaults(aid);
    // Lines not yet started take the account's HSN/SAC and GST rate.
    setLines((ls) => ls.map((l) => (started(l) ? l : withDefaults({ ...l, hsnSac: '', gstRate: '' }, d))));
  };
  const addLine = async () => {
    const d: LineDefaults | undefined = partyDefaults && (partyDefaults.hsnSac || partyDefaults.gstRate) ? partyDefaults
      : debitId ? await api.accounts.expenseLineDefaults(debitId) : undefined;
    setLines((ls) => [...ls, d ? withDefaults(blank(), d) : blank()]);
  };
  const changeAllocation = (a: typeof allocation) => { setAllocation(a); setSugAlloc(false); };
  // Copy From (ticket 05): lines, accounts and narration of an earlier voucher; Bill No and dates stay as entered.
  const [copyOpen, setCopyOpen] = useState(false);
  const applyCopy = (t: ExpenseTemplate) => {
    setShipFromId(t.shipFromPartyId ?? ''); setDebitId(t.debitAccountId); setCreditId(t.creditAccountId ?? api.accounts.partyAccountId(t.partyId));
    setInputType(t.inputType); setNarration(t.narration ?? ''); setLines(t.lines.map(fromVoucher));
    setExpsOfEmp(t.expsOfEmp ?? ''); setAprovByEmp(t.aprovByEmp ?? '');
    setSugDebit(false); setSugAlloc(false); setPartyDefaults(undefined);
    setAllocation(t.costAllocation ? { mode: t.costAllocation.mode, lines: t.costAllocation.lines.map((l) => ({ costCentreId: l.costCentreId, value: String(l.value) })) } : emptyAllocation());
  };
  // Editing a field clears its Suggested mark.
  const set = (i: number, patch: Partial<LineState>) => setLines((ls) => ls.map((l, j) => (j === i
    ? { ...l, ...patch, sug: l.sug?.filter((k) => !(k in patch)) } : l)));

  const submit = async (post: boolean) => {
    setPending(true);
    setErr(undefined);
    try {
      const v = await api.accounts.saveExpense({
        id: loadedId, date, billNo, billDate, partyId, shipFromPartyId: shipFromId || undefined, debitAccountId: debitId,
        creditAccountId: creditId || undefined, inputType, narration, expsOfEmp, aprovByEmp, lines: lines.filter((l) => l.item || l.billQty || l.rate).map(toInput),
        costAllocation: allocationInput(allocation),
      });
      if (post) {
        const p = await api.accounts.postExpense(v.id);
        if (p.status === 'PENDING_APPROVAL') notify.info('Sent for Plant Head approval', 'Above the plant\'s approval threshold');
        else notify.success('Direct expense posted', p.no);
      } else {
        notify.success('Saved as Open', `Bill ${v.expense?.billNo}`);
      }
      navigate(`/accounts/vouchers/${v.id}`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setPending(false);
    }
  };

  if (existing.error) return <ErrorState message={existing.error.message} onRetry={existing.reload} />;
  if (id && !x) return <Skeleton className="h-64 rounded-2xl" />;
  if (x && x.status !== 'OPEN') return <ErrorState message={`${x.no ?? 'This voucher'} is ${x.status.toLowerCase()} and can no longer be edited`} />;

  const t = calc.totals;
  // Mistake catcher (ticket 19): warnings only, saving is never blocked by them.
  const warnings = partyId ? mistakeWarnings({ net: t.net, billDate, today: today(), usualNet: hints.data?.usualNet, gstin: hints.data?.gstin, addressStateCode: hints.data?.addressStateCode }) : [];
  const th = 'px-2 py-2.5 text-left';
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Accounts" title="Direct expense" subtitle="Vendor bills that aren't stock purchases: hotel, freight, repairs and similar spends."
        breadcrumbs={[{ label: 'Vouchers', to: '/accounts/vouchers' }, { label: id ? 'Open voucher' : 'New direct expense' }]} actions={<PendingApprovalButton />} />
      {id && <RecurringOrigin voucherId={id} />}

      <Card className="grid grid-cols-1 gap-4 p-4 md:grid-cols-4">
        <Field label="Doc No" htmlFor="de-docno"><Input id="de-docno" value="Auto (on posting)" readOnly disabled /></Field>
        <Field label="Doc Date" htmlFor="de-date" required><Input id="de-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Bill No" htmlFor="de-billno" required><Input id="de-billno" value={billNo} onChange={(e) => setBillNo(e.target.value)} /></Field>
        <Field label="Bill Date" htmlFor="de-billdate" required><Input id="de-billdate" type="date" value={billDate} onChange={(e) => setBillDate(e.target.value)} /><MistakeNote warnings={warnings} field="billDate" /></Field>
      </Card>

      <Card className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="de-billfrom">Bill From<span className="ml-0.5 text-bad">*</span></Label>
            <Combobox id="de-billfrom" aria-label="Bill From" options={partyOptions} value={partyId} onChange={(pid) => void pickParty(pid)} placeholder="Search parties…"
              footer={(q, close) => (
                <Button variant="ghost" size="sm" className="w-full justify-start" onClick={() => { close(); setVendorDialog(q); }}><Plus /> Add service vendor</Button>
              )} />
            <Button variant="soft" size="sm" className="self-start" disabled={!partyId} onClick={() => setCopyOpen(true)}>Copy From</Button>
          </div>
          {partyDefaults && <SmartDefaultsNote voucherNo={partyDefaults.voucherNo} />}
          <MistakeNote warnings={warnings} field="partyId" />
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-line bg-canvas/60 p-3">
            <div className="col-span-2"><Detail label="Address" value={billFrom.data?.address} testId="billfrom-address" /></div>
            <Detail label="GSTIN" value={billFrom.data?.gstin} testId="billfrom-gstin" />
            <Detail label="PAN" value={billFrom.data?.pan} testId="billfrom-pan" />
            <Detail label="State" value={billFrom.data ? `${billFrom.data.stateName} (${billFrom.data.stateCode})` : undefined} testId="billfrom-state" />
            <Detail label="Tax type" value={party ? (party.stateCode === plantState ? 'CGST + SGST' : 'IGST') : undefined} testId="billfrom-taxtype" />
          </div>
        </div>
        <div className="flex flex-col gap-3">
          <Field label="Ship From" htmlFor="de-shipfrom">
            <Select id="de-shipfrom" value={shipFromId} onChange={(e) => setShipFromId(e.target.value)} placeholder="Same as Bill From"
              options={(parties.data ?? []).filter((p) => p.id !== partyId).map((p) => ({ value: p.id, label: `${p.name} · ${stateName(p.stateCode)}` }))} />
          </Field>
          <Field label={<>Debit A/c{sugDebit && <SuggestedTag testId="suggested-debit" />}</>} htmlFor="de-debit" required>
            <Select id="de-debit" value={debitId} onChange={(e) => void pickDebit(e.target.value)} placeholder="Pick the expense account" options={expenseOptions} />
          </Field>
          <Field label="Credit A/c" htmlFor="de-credit" required hint="Defaults to the Bill From party">
            <Select id="de-credit" value={creditId} onChange={(e) => setCreditId(e.target.value)} placeholder="Pick Bill From first" options={allOptions} />
          </Field>
          <Field label="Input type" htmlFor="de-inputtype">
            <Select id="de-inputtype" value={inputType} onChange={(e) => setInputType(e.target.value as ExpenseInputType)} options={INPUT_TYPES} />
          </Field>
        </div>
      </Card>

      <Tabs defaultValue="items">
        <TabsList>
          <TabsTrigger value="items" count={lines.length}>Item Details</TabsTrigger>
          <TabsTrigger value="total">Item Total</TabsTrigger>
          <TabsTrigger value="allocation">Cost Allocation</TabsTrigger>
        </TabsList>
        <TabsContent value="items" className="mt-3">
          <Card className="overflow-hidden">
            <div className="scrollbar-thin overflow-x-auto">
              <table className="w-full min-w-[1400px] border-collapse text-[13px]">
                <thead>
                  <tr className="border-b border-line bg-canvas/60 text-[11px] font-semibold uppercase tracking-[0.05em] text-muted">
                    <th scope="col" className={th}>#</th>
                    <th scope="col" className={th}>Item/Service</th>
                    <th scope="col" className={th}>HSN/SAC</th>
                    <th scope="col" className={th}>Unit</th>
                    <th scope="col" className={th}>Nos</th>
                    <th scope="col" className={th}>Rec Qty</th>
                    <th scope="col" className={th}>Bill Qty</th>
                    <th scope="col" className={th}>Rate</th>
                    <th scope="col" className={th}>Pack %</th>
                    <th scope="col" className={th}>Disc %</th>
                    <th scope="col" className="px-2 py-2.5 text-right">Amount</th>
                    <th scope="col" className={th}>GST %</th>
                    <th scope="col" className={th}>RCM Y/N</th>
                    <th scope="col" className={th}>Input Y/N</th>
                    <th scope="col" className={th}>Tax type</th>
                    <th scope="col" className="px-2 py-2.5 text-right">Taxable</th>
                    <th scope="col" className="px-2 py-2.5 text-right">Tax</th>
                    <th scope="col" className="w-10 px-2 py-2.5" />
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l, i) => {
                    const c = calc.lines[i];
                    const cell = (k: Exclude<keyof LineState, 'sug'>, label: string, cls = 'w-20', mode: 'text' | 'decimal' = 'decimal') => {
                      const { className: sugCls, ...sug } = suggestedProps(!!l.sug?.includes(k as 'hsnSac'));
                      return (
                        <td className="px-2 py-2">
                          <Input aria-label={`${label} line ${i + 1}`} inputMode={mode} className={`${cls} ${mode === 'decimal' ? 'num text-right' : ''} ${sugCls}`} value={l[k]} onChange={(e) => set(i, { [k]: e.target.value })} {...sug} />
                        </td>
                      );
                    };
                    return (
                      <tr key={i} className="border-b border-line/70">
                        <td className="num px-2 py-2 text-muted">{i + 1}</td>
                        {cell('item', 'Item/Service', 'w-48', 'text')}
                        {cell('hsnSac', 'HSN/SAC', 'w-24', 'text')}
                        {cell('unit', 'Unit', 'w-16', 'text')}
                        {cell('nos', 'Nos', 'w-16')}
                        {cell('recQty', 'Rec Qty')}
                        {cell('billQty', 'Bill Qty')}
                        {cell('rate', 'Rate', 'w-24')}
                        {cell('packPct', 'Pack %', 'w-16')}
                        {cell('discPct', 'Disc %', 'w-16')}
                        <td data-testid={`amount-line-${i + 1}`} className="num px-2 py-2 text-right">{money(c.amount)}</td>
                        {cell('gstRate', 'GST %', 'w-16')}
                        <td className="px-2 py-2"><Select aria-label={`RCM Y/N line ${i + 1}`} value={l.rcm} onChange={(e) => set(i, { rcm: e.target.value as 'Y' | 'N' })} options={YN} /></td>
                        <td className="px-2 py-2"><Select aria-label={`Input Y/N line ${i + 1}`} value={l.input} onChange={(e) => set(i, { input: e.target.value as 'Y' | 'N' })} options={YN} /></td>
                        <td className="whitespace-nowrap px-2 py-2 text-ink-2">{c.taxType === 'IGST' ? 'IGST' : 'CGST+SGST'}</td>
                        <td className="num px-2 py-2 text-right">{money(c.taxable)}</td>
                        <td className="num px-2 py-2 text-right">{money(c.tax)}</td>
                        <td className="px-2 py-2">
                          {lines.length > 1 && <Button size="icon-sm" variant="ghost" aria-label={`Remove line ${i + 1}`} onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}><Trash2 /></Button>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="border-t border-line p-3"><Button size="sm" variant="soft" onClick={() => void addLine()}><Plus /> Add line</Button></div>
          </Card>
        </TabsContent>
        <TabsContent value="total" className="mt-3">
          <Card className="max-w-md p-4">
            <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-2 text-[14px]">
              {([
                ['Taxable value', t.taxable, 'total-taxable'],
                ['CGST', t.cgst, 'total-cgst'],
                ['SGST', t.sgst, 'total-sgst'],
                ['IGST', t.igst, 'total-igst'],
                ['RCM liability', t.rcmLiability, 'total-rcm'],
              ] as const).map(([label, v, tid]) => (
                <div key={tid} className="contents"><dt className="text-ink-2">{label}</dt><dd data-testid={tid} className="num text-right">{money(v)}</dd></div>
              ))}
              <dt className="border-t border-line-strong pt-2 font-semibold text-ink">Net amount</dt>
              <dd data-testid="total-net" className="num border-t border-line-strong pt-2 text-right font-semibold">{money(t.net)}</dd>
            </dl>
          </Card>
        </TabsContent>
        <TabsContent value="allocation" className="mt-3">
          {sugAlloc && <p className="mb-2 text-[12.5px] text-ink-2">Cost split<SuggestedTag testId="suggested-allocation" /></p>}
          <CostAllocationPanel value={allocation} onChange={changeAllocation} taxable={t.taxable} />
        </TabsContent>
      </Tabs>

      <Card className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2">
        <Field label="Exps of Emp" htmlFor="de-expsofemp" hint="The employee whose expense this is"><Input id="de-expsofemp" value={expsOfEmp} onChange={(e) => setExpsOfEmp(e.target.value)} /></Field>
        <Field label="Aprov by Emp" htmlFor="de-aprovbyemp" hint="The employee who approved it"><Input id="de-aprovbyemp" value={aprovByEmp} onChange={(e) => setAprovByEmp(e.target.value)} /></Field>
      </Card>

      <Card className="p-4">
        <Field label="Narration" htmlFor="de-narration"><Textarea id="de-narration" rows={1} value={narration} onChange={(e) => setNarration(e.target.value)} /></Field>
      </Card>

      <div className="flex flex-wrap items-center justify-end gap-3">
        <MistakeNote warnings={warnings} field="net" />
        <p className="text-[13.5px] text-ink-2">Net amount <span className="num font-semibold text-ink">{money(t.net)}</span></p>
        {err && <p role="alert" className="text-[13.5px] font-medium text-bad">{err}</p>}
        <Button variant="secondary" onClick={() => void submit(false)} disabled={pending}>Save as Open</Button>
        <Button onClick={() => void submit(true)} disabled={pending}>Post voucher</Button>
      </div>

      <CopyFromDialog open={copyOpen} onOpenChange={setCopyOpen} partyId={partyId} partyName={party?.name} onPick={applyCopy} />
      <AddVendorDialog open={vendorDialog !== null} onOpenChange={(o) => !o && setVendorDialog(null)} initialName={vendorDialog ?? ''} onAdded={(pid) => void pickParty(pid)} />
    </div>
  );
}

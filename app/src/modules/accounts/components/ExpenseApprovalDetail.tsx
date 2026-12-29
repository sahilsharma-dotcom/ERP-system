import { useMemo, useState } from 'react';
import { Input } from '@/components/ui/input';
import { formatDate, formatINR, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { ApprovalItem } from '@/types';
import { computeExpense } from '../expense.logic';
import { rateFor, rateKey } from '../expense.approval.logic';
import type { ExpenseApprovalPayload } from '../expense.approval.service';

const money = (x: number) => formatNumber(x, 2);

/** Inbox card for an Expense voucher approval (ticket 03). Editing a line's rate is "Modify". */
export function ExpenseApprovalDetail({ item, readOnly, setFinalValues }: { item: ApprovalItem; readOnly: boolean; setFinalValues: (v: unknown) => void }) {
  const p = item.payload as ExpenseApprovalPayload | undefined;
  const [rates, setRates] = useState<string[]>(() => (p?.lines ?? []).map((l, i) => String(rateFor(item.finalValues, i, l.rate))));
  const calc = useMemo(() => {
    if (!p) return undefined;
    const lines = p.lines.map((l, i) => ({ ...l, rate: rateFor({ [rateKey(i)]: Number(rates[i]) }, i, l.rate) }));
    return computeExpense(lines, p.partyStateCode, p.plantStateCode, p.inputType);
  }, [p, rates]);
  if (!p || !calc) return <p className="text-[13px] text-muted">No details recorded for this approval.</p>;

  const change = (i: number, v: string) => {
    const next = rates.map((r, j) => (j === i ? v.replace(/[^\d.]/g, '') : r));
    setRates(next);
    setFinalValues(Object.fromEntries(p.lines.map((l, j) => [rateKey(j), rateFor({ [rateKey(j)]: Number(next[j]) }, j, l.rate)])));
  };
  const net = calc.totals.net;
  const modified = net !== p.totals.net;

  return (
    <div data-testid="expense-approval-detail" className="flex flex-col gap-4">
      <dl className="grid grid-cols-2 gap-3 rounded-2xl bg-canvas px-4 py-3 text-[13px] sm:grid-cols-3">
        <div><dt className="text-[11.5px] font-medium text-muted">Bill From</dt><dd className="font-semibold text-ink">{p.billFrom}</dd></div>
        <div><dt className="text-[11.5px] font-medium text-muted">Bill</dt><dd className="num text-ink">{p.billNo} · {formatDate(p.billDate)}</dd></div>
        <div><dt className="text-[11.5px] font-medium text-muted">Debit A/c</dt><dd className="text-ink">{p.debitAccount}</dd></div>
        <div><dt className="text-[11.5px] font-medium text-muted">Exps of Emp</dt><dd data-testid="ap-exps-of-emp" className="text-ink">{p.expsOfEmp || '—'}</dd></div>
        <div><dt className="text-[11.5px] font-medium text-muted">Aprov by Emp</dt><dd data-testid="ap-aprov-by-emp" className="text-ink">{p.aprovByEmp || '—'}</dd></div>
        <div><dt className="text-[11.5px] font-medium text-muted">Threshold</dt><dd className="num text-ink">{formatINR(p.threshold)}</dd></div>
      </dl>
      {p.narration && <p className="text-[13px] italic text-ink-2">{p.narration}</p>}
      <div className="scrollbar-thin overflow-x-auto">
        <table className="w-full min-w-[520px] text-[13.5px]">
          <thead>
            <tr className="border-b border-line text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted">
              <th className="py-2 text-left">Item/Service</th><th className="py-2 text-right">Bill Qty</th><th className="py-2 text-right">Rate</th>
              <th className="py-2 text-right">GST %</th><th className="py-2 text-right">Taxable</th><th className="py-2 text-right">Tax</th>
            </tr>
          </thead>
          <tbody>
            {p.lines.map((l, i) => {
              const c = calc.lines[i];
              const changed = c.rate !== l.rate;
              return (
                <tr key={i} className="border-b border-line/70 last:border-0">
                  <td className="py-2.5 font-medium text-ink">{l.item}</td>
                  <td className="num py-2.5 text-right">{formatNumber(l.billQty)} {l.unit ?? ''}</td>
                  <td className="py-1.5 text-right">
                    {readOnly ? <span className="num font-semibold text-ink">{money(c.rate)}</span> : (
                      <Input aria-label={`${rateKey(i)} approved`} value={rates[i]} onChange={(e) => change(i, e.target.value)} inputMode="decimal"
                        className={cn('num ml-auto h-9 w-28 text-right font-semibold', changed && 'border-brand bg-brand-soft/50')} />
                    )}
                    {changed && <div className="num mt-0.5 text-[11.5px] text-muted line-through">{money(l.rate)}</div>}
                  </td>
                  <td className="num py-2.5 text-right">{l.gstRate}</td>
                  <td className="num py-2.5 text-right">{money(c.taxable)}</td>
                  <td className="num py-2.5 text-right">{money(c.tax)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl brand-gradient px-4 py-3 text-white">
        <span className="text-[13px] font-medium">{modified ? 'Net amount after your changes' : 'Net amount'}</span>
        <span className="flex items-baseline gap-2">
          {modified && <span className="num text-[13px] line-through opacity-70">{formatINR(p.totals.net)}</span>}
          <span data-testid="ap-expense-net" className="num font-display text-[20px] font-bold">{formatINR(net)}</span>
        </span>
      </div>
    </div>
  );
}

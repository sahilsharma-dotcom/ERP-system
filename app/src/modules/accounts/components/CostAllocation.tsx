import { useMemo } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api, useApi } from '@/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Segmented } from '@/components/ui/tabs';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { checkAllocation } from '../costCentre.logic';
import type { CostAllocation, CostAllocationInput, CostAllocationMode } from '../types';

const money = (x: number) => formatNumber(x, 2);

/** Form state of the Cost Allocation tab. Values are kept as typed. */
export interface AllocationState {
  mode: CostAllocationMode;
  lines: { costCentreId: string; value: string }[];
}

export const emptyAllocation = (): AllocationState => ({ mode: 'AMOUNT', lines: [] });

export const allocationFromVoucher = (a?: CostAllocation): AllocationState =>
  a ? { mode: a.mode, lines: a.lines.map((l) => ({ costCentreId: l.costCentreId, value: String(l.value) })) } : emptyAllocation();

/** What `saveExpense` takes. Blank rows are dropped; no rows = Unallocated. */
export const allocationInput = (s: AllocationState): CostAllocationInput | undefined => {
  const lines = s.lines.filter((l) => l.costCentreId || l.value.trim()).map((l) => ({ costCentreId: l.costCentreId, value: Number(l.value || 0) }));
  return lines.length ? { mode: s.mode, lines } : undefined;
};

const MODES = [{ value: 'AMOUNT' as const, label: 'By amount' }, { value: 'PCT' as const, label: 'By %' }];

/** Cost Allocation tab of the Direct expense (stories 30–31): split the taxable value by amount or %. */
export function CostAllocationPanel({ value, onChange, taxable }: { value: AllocationState; onChange: (s: AllocationState) => void; taxable: number }) {
  const centres = useApi(() => api.accounts.costCentres({ includeInactive: true }), []);
  const options = useMemo(() => (centres.data ?? []).filter((c) => c.active || value.lines.some((l) => l.costCentreId === c.id))
    .map((c) => ({ value: c.id, label: c.active ? c.name : `${c.name} (inactive)` })), [centres.data, value.lines]);
  const input = allocationInput(value);
  const check = input ? checkAllocation(input, taxable) : undefined;
  const set = (i: number, patch: Partial<AllocationState['lines'][number]>) =>
    onChange({ ...value, lines: value.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)) });

  return (
    <Card className="flex max-w-2xl flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented size="sm" value={value.mode} onChange={(m) => onChange({ ...value, mode: m as CostAllocationMode })} options={MODES} />
        <p className="text-[13px] text-ink-2">Taxable value <span data-testid="alloc-taxable" className="num font-semibold text-ink">{money(taxable)}</span></p>
      </div>
      {value.lines.length === 0 ? (
        <p className="text-[13px] text-muted">Not allocated. The voucher shows as Unallocated in the cost-centre summary.</p>
      ) : (
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-line text-[11px] font-semibold uppercase tracking-[0.05em] text-muted">
              <th scope="col" className="py-2 text-left">Cost centre</th>
              <th scope="col" className="py-2 text-right">{value.mode === 'PCT' ? '%' : 'Amount'}</th>
              <th scope="col" className="py-2 text-right">Share</th>
              <th scope="col" className="w-10" />
            </tr>
          </thead>
          <tbody>
            {value.lines.map((l, i) => (
              <tr key={i} className="border-b border-line/70">
                <td className="py-2 pr-2">
                  <Select aria-label={`Cost centre line ${i + 1}`} value={l.costCentreId} onChange={(e) => set(i, { costCentreId: e.target.value })}
                    placeholder="Pick a cost centre" options={options} />
                </td>
                <td className="py-2 pr-2">
                  <Input aria-label={`Allocation line ${i + 1}`} inputMode="decimal" className="num ml-auto w-32 text-right" value={l.value}
                    onChange={(e) => set(i, { value: e.target.value })} />
                </td>
                <td data-testid={`alloc-share-${i + 1}`} className="num py-2 text-right">{money(check?.amounts[i] ?? 0)}</td>
                <td className="py-2 pl-2">
                  <Button size="icon-sm" variant="ghost" aria-label={`Remove allocation line ${i + 1}`}
                    onClick={() => onChange({ ...value, lines: value.lines.filter((_, j) => j !== i) })}><Trash2 /></Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button size="sm" variant="soft" onClick={() => onChange({ ...value, lines: [...value.lines, { costCentreId: '', value: '' }] })}><Plus /> Add cost centre</Button>
        {check && (
          <p data-testid="alloc-remaining" className={cn('text-[13px]', check.remaining === 0 ? 'text-ok' : 'text-warn')}>
            Remaining <span className="num font-semibold">{money(check.remaining)}</span>
          </p>
        )}
      </div>
    </Card>
  );
}

/** Read-only Cost Allocation on the voucher view. */
export function CostAllocationView({ allocation }: { allocation?: CostAllocation }) {
  const centres = useApi(() => api.accounts.costCentres({ includeInactive: true }), []);
  const name = (id: string) => centres.data?.find((c) => c.id === id)?.name ?? id;
  return (
    <Card className="p-4 text-[13.5px]">
      <p className="eyebrow mb-2">Cost Allocation</p>
      {!allocation?.lines.length ? (
        <p data-testid="alloc-view" className="text-muted">Unallocated</p>
      ) : (
        <ul data-testid="alloc-view" className="flex flex-wrap gap-x-6 gap-y-1">
          {allocation.lines.map((l) => (
            <li key={l.costCentreId}>{name(l.costCentreId)} <b className="num">{money(l.amount)}</b>{allocation.mode === 'PCT' && <span className="num text-muted"> ({l.value}%)</span>}</li>
          ))}
        </ul>
      )}
    </Card>
  );
}

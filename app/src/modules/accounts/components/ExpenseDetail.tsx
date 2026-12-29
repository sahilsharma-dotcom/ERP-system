import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '@/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { formatDate, formatNumber } from '@/lib/format';
import { stateName } from '@/lib/gstin';
import { notify } from '@/lib/notify';
import { CostAllocationView } from './CostAllocation';
import type { Voucher } from '../types';
import { ExpenseApprovalStatus } from './ExpenseApprovalStatus';

const money = (x: number) => formatNumber(x, 2);
const INPUT_LABEL = { GST_INPUT: 'GST Input', NO_INPUT: 'No Input', INELIGIBLE: 'Ineligible' } as const;

/** Bill details, item lines and Item Total of a Direct expense voucher; Edit / Post while Open. */
export function ExpenseDetail({ v }: { v: Voucher }) {
  const [pending, setPending] = useState(false);
  const x = v.expense;
  if (!x) return null;
  const post = async () => {
    setPending(true);
    try {
      const p = await api.accounts.postExpense(v.id);
      if (p.status === 'PENDING_APPROVAL') notify.info('Sent for Plant Head approval', 'Above the plant\'s approval threshold');
      else notify.success('Direct expense posted', p.no);
    } catch (e) {
      notify.error(e);
    } finally {
      setPending(false);
    }
  };
  const t = x.totals;
  return (
    <>
      <Card className="grid grid-cols-2 gap-4 p-4 text-[13.5px] md:grid-cols-4">
        <div><p className="eyebrow">Bill No</p><p className="num font-medium">{x.billNo}</p></div>
        <div><p className="eyebrow">Bill Date</p><p className="num">{formatDate(x.billDate)}</p></div>
        <div><p className="eyebrow">Bill From</p><p className="font-medium">{x.billFrom.name}</p>
          <p className="text-[12px] text-muted">{[x.billFrom.gstin, stateName(x.billFrom.stateCode)].filter(Boolean).join(' · ')}</p></div>
        <div><p className="eyebrow">Input type</p><p>{INPUT_LABEL[x.inputType]}</p>
          {x.shipFrom && <p className="text-[12px] text-muted">Ship From: {x.shipFrom.name}</p>}</div>
        <div><p className="eyebrow">Exps of Emp</p><p data-testid="exps-of-emp">{x.expsOfEmp || '—'}</p></div>
        <div><p className="eyebrow">Aprov by Emp</p><p data-testid="aprov-by-emp">{x.aprovByEmp || '—'}</p></div>
        <ExpenseApprovalStatus voucherId={v.id} status={v.status} />
        {v.status === 'OPEN' && (
          <div className="col-span-full flex flex-wrap gap-2">
            <Button variant="secondary" asChild><Link to={`/accounts/expense/${v.id}`}>Edit</Link></Button>
            <Button onClick={() => void post()} disabled={pending}>Post voucher</Button>
          </div>
        )}
      </Card>
      <Card className="overflow-hidden">
        <div className="scrollbar-thin overflow-x-auto">
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-line bg-canvas/60 text-[11px] font-semibold uppercase tracking-[0.05em] text-muted">
                {['Item/Service', 'HSN/SAC', 'Bill Qty', 'Rate', 'Pack %', 'Disc %', 'Taxable', 'GST %', 'RCM Y/N', 'Input Y/N', 'Tax'].map((h) => (
                  <th key={h} scope="col" className="px-3 py-2.5 text-left">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {x.lines.map((l, i) => (
                <tr key={i} className="border-b border-line/70">
                  <td className="px-3 py-2">{l.item}</td>
                  <td className="num px-3 py-2">{l.hsnSac ?? ''}</td>
                  <td className="num px-3 py-2">{formatNumber(l.billQty)} {l.unit ?? ''}</td>
                  <td className="num px-3 py-2">{money(l.rate)}</td>
                  <td className="num px-3 py-2">{l.packPct ?? ''}</td>
                  <td className="num px-3 py-2">{l.discPct ?? ''}</td>
                  <td className="num px-3 py-2">{money(l.taxable)}</td>
                  <td className="num px-3 py-2">{l.gstRate}</td>
                  <td className="px-3 py-2">{l.rcm ? 'Y' : 'N'}</td>
                  <td className="px-3 py-2">{l.input ? 'Y' : 'N'}</td>
                  <td className="num px-3 py-2">{money(l.tax)} <span className="text-muted">{l.taxType === 'IGST' ? 'IGST' : 'CGST+SGST'}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap justify-end gap-6 border-t border-line bg-canvas/60 px-4 py-3 text-[13px]">
          <span>Taxable <b className="num">{money(t.taxable)}</b></span>
          <span>CGST <b className="num">{money(t.cgst)}</b></span>
          <span>SGST <b className="num">{money(t.sgst)}</b></span>
          <span>IGST <b className="num">{money(t.igst)}</b></span>
          <span>RCM liability <b className="num">{money(t.rcmLiability)}</b></span>
          <span>Net amount <b className="num">{money(t.net)}</b></span>
        </div>
      </Card>
      <CostAllocationView allocation={v.costAllocation} />
    </>
  );
}

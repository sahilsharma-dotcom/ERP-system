/**
 * The GATE_PASS approval type (S-76 AC2; shared with S-82 returnable passes).
 * Registered once here. Other gate-pass kinds plug in with `registerGatePassHandler(type, …)` instead of
 * registering GATE_PASS again (the approval registry rejects duplicates).
 */
import { Link } from 'react-router-dom';
import { Recycle, Truck } from 'lucide-react';
import { getApprovalType, registerApprovalType } from '@/modules/approvals/approval.registry';
import { formatINR, formatKg, formatNumber } from '@/lib/format';
import type { ApprovalItem, GatePass } from '@/types';
import { GATE_PASS_APPROVAL } from './scrapSale.service';
import { approveGatePass, gatePassHandler, gatePassOf, rejectGatePass, scrapPassInfo } from './gatePass.service';

export { registerGatePassHandler, type GatePassHandler } from './gatePass.service';

interface ScrapPayload { kind: 'SCRAP_SALE'; scrapSaleId: string; invoiceNo: string; buyerName: string; kg: number }

function ScrapPassDetail({ item, gp }: { item: ApprovalItem; gp: GatePass }) {
  const p = item.payload as ScrapPayload;
  const info = scrapPassInfo(p.scrapSaleId);
  return (
    <div data-testid="gate-pass-detail" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-[13px]">
        <span className="inline-flex items-center gap-1.5 font-semibold text-warn"><Recycle className="size-4" /> Scrap / non-returnable pass</span>
        <span><span className="text-muted">Buyer </span><span className="font-semibold text-ink">{p.buyerName}</span></span>
        <span><span className="text-muted">Pass </span><span className="num font-semibold text-ink">{gp.passNo}</span></span>
        <span><span className="text-muted">Invoice </span><span className="num font-semibold text-ink">{p.invoiceNo}</span></span>
        {gp.vehicleNo && <span className="inline-flex items-center gap-1"><Truck className="size-3.5 text-faint" /><span className="num font-semibold">{gp.vehicleNo}</span></span>}
      </div>
      {info && (
        <div className="overflow-hidden rounded-xl border border-line">
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-line bg-canvas/70 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
                <th className="px-3 py-2 text-left">Item</th><th className="px-3 py-2 text-right">Kg</th><th className="px-3 py-2 text-right">₹/kg</th><th className="px-3 py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {info.lines.map((l) => (
                <tr key={l.itemId} className="border-b border-line/70 last:border-0">
                  <td className="px-3 py-2.5 font-medium text-ink">{l.name}</td>
                  <td className="num px-3 py-2.5 text-right">{formatNumber(l.kg)}</td>
                  <td className="num px-3 py-2.5 text-right">{formatINR(l.rate)}</td>
                  <td className="num px-3 py-2.5 text-right font-semibold">{formatINR(l.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-canvas px-4 py-3 text-[13px]">
        <span className="text-muted">{formatKg(p.kg)} leaves the Scrap Yard when the gate marks the truck OUT.</span>
        {info?.total !== undefined && <span>Total incl. GST <span className="num font-display text-[16px] font-bold text-ink">{formatINR(info.total)}</span></span>}
      </div>
      {info && <Link to={`/sales/scrap-sales/${info.saleId}`} className="text-[13px] font-semibold text-brand hover:underline">Open scrap sale →</Link>}
    </div>
  );
}

function GatePassDetail({ item }: { item: ApprovalItem }) {
  const gp = gatePassOf(item);
  if (!gp) return <p className="text-[13px] text-muted">Gate pass not found.</p>;
  const custom = gatePassHandler(gp.type)?.renderDetail;
  if (custom) return <>{custom(gp, item)}</>;
  if (gp.type === 'SCRAP' && (item.payload as ScrapPayload | undefined)?.kind === 'SCRAP_SALE') return <ScrapPassDetail item={item} gp={gp} />;
  return (
    <div data-testid="gate-pass-detail" className="text-[13px] text-ink-2">
      <span className="num font-semibold text-ink">{gp.passNo}</span> · {gp.type.toLowerCase()} · {gp.materialType ?? gp.purpose ?? ''}
    </div>
  );
}

export function registerGatePassApprovalType() {
  if (getApprovalType(GATE_PASS_APPROVAL)) return;
  registerApprovalType({
    type: GATE_PASS_APPROVAL,
    title: 'Gate pass',
    tabLabel: 'Gate Pass',
    renderDetail: (item) => <GatePassDetail item={item} />,
    onApprove: (item) => approveGatePass(item),
    onReject: (item, reason) => rejectGatePass(item, reason),
  });
}

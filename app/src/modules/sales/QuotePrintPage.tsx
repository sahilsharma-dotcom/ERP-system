import { useParams } from 'react-router-dom';
import { useApi, useSession } from '@/api';
import { PrintDocument } from '@/components/print/PrintDocument';
import { ErrorState } from '@/components/EmptyState';
import { Spinner } from '@/components/ui/misc';
import { formatDate, formatINR, formatNumber } from '@/lib/format';
import { amountInWords } from '@/lib/gst';
import { stateName } from '@/lib/gstin';
import { theme } from '@/theme/theme.config';
import { rolePerson } from '@/app/roles';
import type { Address } from '@/types';
import { salesApi } from './api';
import type { QuoteView } from './quotes.service';
import { bagSpecText } from './components/DocLinesTable';

const addrLines = (a?: Address) => (a ? [a.line1, `${a.city}${a.pincode ? ` – ${a.pincode}` : ''}`, `${stateName(a.stateCode)} (${a.stateCode})`] : []);

/** S-71 AC3: quotation on letterhead (bare route, print-ready A4). */
export function QuotePrintPage() {
  const { id = '' } = useParams();
  const session = useSession();
  const v = useApi(() => salesApi.quoteView(id), [id]);
  if (v.error) return <div className="p-8"><ErrorState message={v.error.message} /></div>;
  if (!v.data) return <div className="grid min-h-screen place-items-center"><Spinner /></div>;
  const { quote: q, customer, lines, totals, placeOfSupply } = v.data as QuoteView;
  const plant = q.plant;
  const bank = theme.plants[plant].bank;
  const inter = totals.interState;

  return (
    <div className="min-h-screen bg-canvas px-4 py-6 print:bg-white print:p-0">
      <PrintDocument plant={plant} title="Quotation" docNo={q.quoteNo} date={q.date}
        badges={<span className="rounded-full border border-ink/20 px-2 py-px text-[11px] font-semibold text-ink-2">Valid until {formatDate(q.validUntil)}</span>}>
        <div className="grid grid-cols-[1fr_1fr_1.2fr] gap-4">
          <AddressBox title="Bill to" name={customer.name} lines={addrLines(customer.billingAddress)} gstin={customer.gstin ?? ""} />
          <AddressBox title="Ship to" name={customer.name} lines={addrLines(customer.shippingAddress ?? customer.billingAddress)} />
          <div className="rounded-lg border border-line-strong p-3 text-[11.5px]">
            <div className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">Quotation details</div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 [&_dd]:whitespace-nowrap">
              <dt className="text-muted">Quote no.</dt><dd className="num text-right font-semibold">{q.quoteNo}</dd>
              <dt className="text-muted">Date</dt><dd className="num text-right">{formatDate(q.date)}</dd>
              <dt className="text-muted">Valid until</dt><dd className="num text-right font-semibold">{formatDate(q.validUntil)}</dd>
              <dt className="text-muted">Place of supply</dt><dd className="text-right">{stateName(placeOfSupply)} ({placeOfSupply})</dd>
              <dt className="text-muted">Payment</dt><dd className="text-right">{customer.paymentTermsDays !== undefined ? `${customer.paymentTermsDays} days` : 'Advance'}</dd>
              <dt className="text-muted">Contact</dt><dd className="text-right">{rolePerson(session?.role === 'PH' ? 'PH' : 'SD')}</dd>
            </dl>
          </div>
        </div>

        <p className="mt-5 text-[12px] text-ink-2">Dear Sir / Madam, thank you for your enquiry. We are pleased to quote as under:</p>

        <table data-testid="quote-lines" className="mt-3 w-full border-collapse text-[11.5px]">
          <thead>
            <tr className="bg-ink text-white">
              <th className="px-2 py-1.5 text-left font-semibold">#</th>
              <th className="px-2 py-1.5 text-left font-semibold">Description of goods</th>
              <th className="px-2 py-1.5 text-left font-semibold">HSN</th>
              <th className="px-2 py-1.5 text-right font-semibold">Qty</th>
              <th className="px-2 py-1.5 text-right font-semibold">Rate (₹)</th>
              <th className="px-2 py-1.5 text-right font-semibold">Disc.</th>
              <th className="px-2 py-1.5 text-right font-semibold">GST</th>
              <th className="px-2 py-1.5 text-right font-semibold">Amount (₹)</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={l.id} className="border-b border-line-strong align-top even:bg-canvas/60">
                <td className="num px-2 py-2">{i + 1}</td>
                <td className="px-2 py-2">
                  <div className="font-semibold text-ink">{l.label}</div>
                  {l.bagSpec && <div className="mt-0.5 text-[10.5px] text-ink-2">Spec: {bagSpecText(l.bagSpec)}</div>}
                </td>
                <td className="num px-2 py-2">{l.hsn}</td>
                <td className="num whitespace-nowrap px-2 py-2 text-right">{formatNumber(l.qty)} {l.uom}</td>
                <td className="num px-2 py-2 text-right">{formatNumber(l.rate, 2)}</td>
                <td className="num px-2 py-2 text-right">{l.discountPct ? `${formatNumber(l.discountPct, l.discountPct % 1 ? 2 : 0)}%` : '—'}</td>
                <td className="num px-2 py-2 text-right">{l.gstRate}%</td>
                <td className="num px-2 py-2 text-right font-semibold">{formatNumber(l.amount, 2)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-4 grid grid-cols-[1.15fr_0.85fr] gap-6">
          <div>
            <div className="mb-1 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">Tax summary ({inter ? 'inter-state · IGST' : 'intra-state · CGST + SGST'})</div>
            <table data-testid="tax-summary" className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-canvas">
                  <th className="border border-line-strong px-2 py-1 text-left">GST rate</th>
                  <th className="border border-line-strong px-2 py-1 text-right">Taxable</th>
                  {inter ? <th className="border border-line-strong px-2 py-1 text-right">IGST</th> : <>
                    <th className="border border-line-strong px-2 py-1 text-right">CGST</th>
                    <th className="border border-line-strong px-2 py-1 text-right">SGST</th>
                  </>}
                </tr>
              </thead>
              <tbody>
                {totals.byRate.map((r) => (
                  <tr key={r.ratePct}>
                    <td className="num border border-line-strong px-2 py-1">{r.ratePct}%</td>
                    <td className="num border border-line-strong px-2 py-1 text-right">{formatNumber(r.taxable, 2)}</td>
                    {inter ? <td className="num border border-line-strong px-2 py-1 text-right">{formatNumber(r.igst, 2)}</td> : <>
                      <td className="num border border-line-strong px-2 py-1 text-right">{formatNumber(r.cgst, 2)} <span className="text-muted">@{r.ratePct / 2}%</span></td>
                      <td className="num border border-line-strong px-2 py-1 text-right">{formatNumber(r.sgst, 2)} <span className="text-muted">@{r.ratePct / 2}%</span></td>
                    </>}
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-3 rounded-lg bg-canvas px-3 py-2 text-[11.5px]">
              <span className="text-muted">Amount in words: </span>
              <span data-testid="print-amount-words" className="font-semibold italic text-ink">{amountInWords(totals.total)}</span>
            </div>
          </div>
          <div className="rounded-lg border-2 border-ink p-3 text-[12px]">
            <TotalRow label="Taxable value" value={formatINR(totals.taxable)} />
            {inter ? <TotalRow label="IGST" value={formatINR(totals.igst)} /> : <>
              <TotalRow label="CGST" value={formatINR(totals.cgst)} />
              <TotalRow label="SGST" value={formatINR(totals.sgst)} />
            </>}
            {totals.roundOff !== 0 && <TotalRow label="Round off" value={formatINR(totals.roundOff)} />}
            <div className="mt-2 flex items-baseline justify-between border-t border-ink pt-2">
              <span className="font-display text-[13px] font-bold uppercase tracking-wide">Total</span>
              <span data-testid="print-total" className="num font-display text-[19px] font-bold">{formatINR(totals.total)}</span>
            </div>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-[1.4fr_1fr] gap-6">
          <div>
            <div className="mb-1 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">Terms &amp; conditions</div>
            <ol data-testid="print-terms" className="list-decimal space-y-0.5 pl-4 text-[11px] text-ink-2">
              {(q.terms ?? '').split('\n').filter(Boolean).map((t, i) => <li key={i}>{t}</li>)}
              <li>This quotation is valid until {formatDate(q.validUntil)}.</li>
            </ol>
          </div>
          <div className="rounded-lg border border-line-strong p-3 text-[11px]">
            <div className="mb-1 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">Bank details</div>
            <div>{bank.name}, {bank.branch}</div>
            <div className="num">A/c {bank.account} · IFSC {bank.ifsc}</div>
          </div>
        </div>
      </PrintDocument>
    </div>
  );
}

function AddressBox({ title, name, lines, gstin }: { title: string; name: string; lines: string[]; gstin?: string }) {
  return (
    <div className="rounded-lg border border-line-strong p-3 text-[11.5px]">
      <div className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">{title}</div>
      <div className="font-semibold text-ink">{name}</div>
      {lines.map((l, i) => <div key={i} className="text-ink-2">{l}</div>)}
      {gstin !== undefined && <div className="num mt-1 text-ink-2">GSTIN: <span className="font-semibold text-ink">{gstin || 'Unregistered'}</span></div>}
    </div>
  );
}

function TotalRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between py-0.5">
      <span className="text-ink-2">{label}</span>
      <span className="num">{value}</span>
    </div>
  );
}

import { formatDate, formatINR, formatNumber } from '@/lib/format';
import { stateName } from '@/lib/gstin';
import { theme } from '@/theme/theme.config';
import type { Address } from '@/types';
import type { InvoiceView } from '../invoice.service';

const addrLines = (a?: Address) => (a ? [a.line1, `${a.city}${a.pincode ? ` – ${a.pincode}` : ''}`, `${stateName(a.stateCode)} (${a.stateCode})`] : []);

/** Deterministic QR-like placeholder drawn from the IRN (NOT a scannable code). */
export function QrPlaceholder({ seed, size = 96 }: { seed: string; size?: number }) {
  const n = 21;
  const cells: [number, number][] = [];
  let h = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const finder = (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
    if (finder) {
      const fx = x >= n - 7 ? x - (n - 7) : x;
      const fy = y >= n - 7 ? y - (n - 7) : y;
      const ring = fx === 0 || fx === 6 || fy === 0 || fy === 6 || (fx >= 2 && fx <= 4 && fy >= 2 && fy <= 4);
      if (ring) cells.push([x, y]);
      continue;
    }
    h = (h * 31 + seed.charCodeAt((x * 7 + y * 13) % seed.length) + x * y) >>> 0;
    if (h % 7 < 3) cells.push([x, y]);
  }
  return (
    <svg data-testid="qr-placeholder" role="img" aria-label="QR code placeholder" width={size} height={size} viewBox={`-1 -1 ${n + 2} ${n + 2}`} className="rounded-md bg-white">
      {cells.map(([x, y]) => <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="currentColor" />)}
    </svg>
  );
}

/** The body of a GST tax / scrap invoice (used on screen and on the A4 print page). */
export function InvoiceBody({ v }: { v: InvoiceView }) {
  const { invoice: inv, customer, lines, totals } = v;
  const inter = totals.interState;
  const plant = theme.plants[inv.plant];
  return (
    <div className="flex flex-col gap-4 text-[11.5px]">
      <div className="grid grid-cols-[1fr_1fr_1.15fr] gap-3">
        <Box title="Supplier">
          <div className="font-semibold text-ink">{plant.legalName}</div>
          <div className="text-ink-2">{plant.city}, {stateName(plant.stateCode)} ({plant.stateCode})</div>
          <div className="num mt-1 text-ink-2">GSTIN: <span data-testid="supplier-gstin" className="font-semibold text-ink">{plant.gstin}</span></div>
        </Box>
        <Box title={inv.kind === 'SCRAP' ? 'Buyer' : 'Bill to'}>
          <div className="font-semibold text-ink">{customer.name}</div>
          {addrLines(customer.billingAddress).map((l, i) => <div key={i} className="text-ink-2">{l}</div>)}
          <div className="num mt-1 text-ink-2">GSTIN: <span data-testid="customer-gstin" className="font-semibold text-ink">{customer.gstin ?? 'Unregistered'}</span></div>
        </Box>
        <Box title="Invoice details">
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 [&_dd]:text-right">
            <dt className="text-muted">Invoice no.</dt><dd className="num font-semibold">{inv.invoiceNo}</dd>
            <dt className="text-muted">Date</dt><dd className="num">{formatDate(inv.date)}</dd>
            <dt className="text-muted">Place of supply</dt><dd data-testid="place-of-supply">{stateName(inv.placeOfSupply)} ({inv.placeOfSupply})</dd>
            {v.soNo && <><dt className="text-muted">Order</dt><dd className="num">{v.soNo}</dd></>}
            {v.dnNo && <><dt className="text-muted">Dispatch</dt><dd className="num">{v.dnNo}</dd></>}
            {v.gatePassNo && <><dt className="text-muted">Gate pass</dt><dd className="num">{v.gatePassNo}</dd></>}
            {v.vehicleNo && <><dt className="text-muted">Vehicle</dt><dd className="num font-mono">{v.vehicleNo}</dd></>}
            {inv.ewayBillNo && <><dt className="text-muted">E-way bill</dt><dd data-testid="eway-no" className="num font-semibold">{inv.ewayBillNo}</dd></>}
          </dl>
        </Box>
      </div>
      {customer.shippingAddress && JSON.stringify(customer.shippingAddress) !== JSON.stringify(customer.billingAddress) && (
        <Box title="Ship to"><span className="text-ink-2">{addrLines(customer.shippingAddress).join(', ')}</span></Box>
      )}

      <table data-testid="invoice-lines" className="w-full border-collapse">
        <thead>
          <tr className="bg-ink text-white">
            {['#', 'Description of goods', 'HSN', 'Qty', 'Rate (₹)', 'Taxable (₹)', 'GST'].map((h, i) => (
              <th key={h} className={`px-2 py-1.5 font-semibold ${i >= 3 ? 'text-right' : 'text-left'}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lines.map((l, i) => (
            <tr key={i} className="border-b border-line-strong even:bg-canvas/60">
              <td className="num px-2 py-2">{i + 1}</td>
              <td className="px-2 py-2 font-semibold text-ink">{l.label}</td>
              <td className="num px-2 py-2">{l.hsn}</td>
              <td className="num whitespace-nowrap px-2 py-2 text-right">{formatNumber(l.qty)} {l.uom}</td>
              <td className="num px-2 py-2 text-right">{formatNumber(l.rate, 2)}</td>
              <td className="num px-2 py-2 text-right font-semibold">{formatNumber(l.taxable, 2)}</td>
              <td className="num px-2 py-2 text-right">{l.gstRate}%</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="grid grid-cols-[1.15fr_0.85fr] gap-5">
        <div>
          <div className="mb-1 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">Tax summary ({inter ? 'inter-state · IGST' : 'intra-state · CGST + SGST'})</div>
          <table data-testid="invoice-tax" className="w-full border-collapse text-[11px]">
            <thead><tr className="bg-canvas">
              <th className="border border-line-strong px-2 py-1 text-left">HSN / rate</th><th className="border border-line-strong px-2 py-1 text-right">Taxable</th>
              {inter ? <th className="border border-line-strong px-2 py-1 text-right">IGST</th> : <><th className="border border-line-strong px-2 py-1 text-right">CGST</th><th className="border border-line-strong px-2 py-1 text-right">SGST</th></>}
            </tr></thead>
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
          <div className="mt-3 rounded-lg bg-canvas px-3 py-2">
            <span className="text-muted">Amount in words: </span>
            <span data-testid="invoice-words" className="font-semibold italic text-ink">{inv.amountInWords}</span>
          </div>
        </div>
        <div className="rounded-lg border-2 border-ink p-3 text-[12px]">
          <Row label="Taxable value" value={formatINR(inv.taxable)} />
          {inter ? <Row label="IGST" value={formatINR(inv.igst)} testId="row-igst" /> : <>
            <Row label="CGST" value={formatINR(inv.cgst)} testId="row-cgst" />
            <Row label="SGST" value={formatINR(inv.sgst)} testId="row-sgst" />
          </>}
          <Row label="Round off" value={formatINR(inv.roundOff)} />
          <div className="mt-2 flex items-baseline justify-between border-t border-ink pt-2">
            <span className="font-display text-[13px] font-bold uppercase tracking-wide">Invoice total</span>
            <span data-testid="invoice-total" className="num font-display text-[19px] font-bold">{formatINR(inv.total)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function EInvoiceBlock({ v, compact }: { v: InvoiceView; compact?: boolean }) {
  const inv = v.invoice;
  return (
    <div data-testid="einvoice" className="flex items-start gap-4 rounded-lg border border-dashed border-line-strong p-3">
      <div className="text-ink"><QrPlaceholder seed={inv.irn ?? inv.invoiceNo} size={compact ? 80 : 96} /></div>
      <div className="min-w-0 flex-1 text-[11px]">
        <div className="mb-1 inline-flex rounded-full bg-warn-soft px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.08em] text-warn">Demo — not filed</div>
        {inv.irn && <div className="text-muted">IRN <span data-testid="irn" className="num block break-all font-mono text-[10.5px] text-ink">{inv.irn}</span></div>}
        {inv.ewayBillNo && <div className="mt-1 text-muted">E-way bill no. <span className="num font-semibold text-ink">{inv.ewayBillNo}</span></div>}
        <div className="mt-1 text-faint">Placeholder values for the prototype. No IRP / e-way bill portal was contacted.</div>
      </div>
    </div>
  );
}

export function BankBlock({ plant }: { plant: InvoiceView['invoice']['plant'] }) {
  const bank = theme.plants[plant].bank;
  return (
    <div data-testid="bank-details" className="rounded-lg border border-line-strong p-3 text-[11px]">
      <div className="mb-1 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">Bank details (placeholder)</div>
      <div>{bank.name}, {bank.branch}</div>
      <div className="num">A/c {bank.account} · IFSC {bank.ifsc}</div>
    </div>
  );
}

function Box({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-line-strong p-3">
      <div className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">{title}</div>
      {children}
    </div>
  );
}

function Row({ label, value, testId }: { label: string; value: string; testId?: string }) {
  return (
    <div className="flex items-center justify-between py-0.5">
      <span className="text-ink-2">{label}</span>
      <span data-testid={testId} className="num">{value}</span>
    </div>
  );
}

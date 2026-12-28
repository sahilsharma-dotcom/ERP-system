import { Boxes } from 'lucide-react';
import { formatINR, formatNumber, formatPct } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { DocLine } from '../quotes.service';

export const bagSpecText = (s: NonNullable<DocLine['bagSpec']>): string =>
  `${s.widthMm} × ${s.lengthMm} mm · ${s.gsm} GSM · ${s.colour} · ${s.laminated ? 'laminated' : 'unlaminated'} · ${s.printColours} print colour${s.printColours === 1 ? '' : 's'} · artwork ${s.artworkRef}`;

/** Read-only lines for quote / SO detail screens. */
export function DocLinesTable({ lines, flag }: { lines: DocLine[]; flag?: (l: DocLine) => string | undefined }) {
  return (
    <div className="scrollbar-thin overflow-x-auto">
      <table className="w-full border-collapse text-[13.5px]">
        <thead>
          <tr className="border-b border-line bg-canvas/60 text-left text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
            <th className="px-5 py-2.5">#</th>
            <th className="px-3 py-2.5">Item</th>
            <th className="px-3 py-2.5 text-right">Qty</th>
            <th className="px-3 py-2.5 text-right">List</th>
            <th className="px-3 py-2.5 text-right">Rate</th>
            <th className="px-3 py-2.5 text-right">Disc</th>
            <th className="px-3 py-2.5 text-right">GST</th>
            <th className="px-5 py-2.5 text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l, i) => {
            const f = flag?.(l);
            return (
              <tr key={l.id} data-testid="doc-line" className={cn('border-b border-line/70 align-top last:border-0', f && 'bg-warn-soft/30')}>
                <td className="num px-5 py-3 text-muted">{i + 1}</td>
                <td className="px-3 py-3">
                  <div className="font-semibold text-ink">{l.label}</div>
                  <div className="text-[12px] text-muted">HSN {l.hsn}{f && <span className="ml-2 font-semibold text-warn">{f}</span>}</div>
                  {l.bagSpec && (
                    <div className="mt-1.5 inline-flex items-start gap-1.5 rounded-lg bg-violet-soft px-2 py-1 text-[11.5px] text-violet">
                      <Boxes className="mt-px size-3.5 shrink-0" />{bagSpecText(l.bagSpec)}
                    </div>
                  )}
                </td>
                <td className="num px-3 py-3 text-right">{formatNumber(l.qty)} <span className="text-muted">{l.uom}</span></td>
                <td className="num px-3 py-3 text-right text-muted">{l.listRate ? formatINR(l.listRate) : '—'}</td>
                <td className="num px-3 py-3 text-right">{formatINR(l.rate)}</td>
                <td className="num px-3 py-3 text-right">{l.discountPct ? formatPct(l.discountPct, l.discountPct % 1 ? 2 : 0) : '—'}</td>
                <td className="num px-3 py-3 text-right text-muted">{l.gstRate}%</td>
                <td className="num px-5 py-3 text-right font-semibold text-ink">{formatINR(l.amount)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

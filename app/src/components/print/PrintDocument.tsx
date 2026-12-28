import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Printer } from 'lucide-react';
import { Button } from '../ui/button';
import { Letterhead } from './Letterhead';
import { theme } from '@/theme/theme.config';
import type { PlantCode } from '@/types';

/**
 * A4 print-style document view. App chrome is hidden in print (`.app-chrome`, `.no-print`).
 * Use for read-only document views: <PrintDocument plant title docNo date>…lines…</PrintDocument>
 */
export function PrintDocument({ plant, title, docNo, date, badges, children, footer, signatory = true, back = true }: {
  plant: PlantCode; title: string; docNo?: string; date?: string; badges?: ReactNode; children: ReactNode; footer?: ReactNode; signatory?: boolean; back?: boolean;
}) {
  const nav = useNavigate();
  return (
    <div className="mx-auto max-w-[210mm]">
      <div className="no-print mb-4 flex items-center justify-between gap-2">
        {back ? <Button variant="ghost" size="sm" onClick={() => nav(-1)}><ArrowLeft /> Back</Button> : <span />}
        <Button variant="secondary" size="sm" onClick={() => window.print()}><Printer /> Print</Button>
      </div>
      <article data-testid="print-sheet" className="print-sheet card min-h-[297mm] bg-white p-[14mm] text-[12.5px] text-ink">
        <Letterhead plant={plant} title={title} docNo={docNo} date={date} badges={badges} />
        <div className="py-5">{children}</div>
        {footer}
        {signatory && (
          <div className="mt-10 flex items-end justify-between gap-6 text-[11.5px] text-ink-2">
            <div>This is a computer-generated document from the Pashupati ERP prototype (demo data).</div>
            <div className="text-right">
              <div className="mb-10">For {theme.plants[plant].legalName}</div>
              <div className="border-t border-ink pt-1 font-semibold text-ink">Authorised Signatory</div>
            </div>
          </div>
        )}
      </article>
    </div>
  );
}

/** Simple bordered table for print documents. */
export function PrintTable({ head, rows, foot }: { head: ReactNode[]; rows: ReactNode[][]; foot?: ReactNode[][] }) {
  return (
    <table className="w-full border-collapse text-[12px]">
      <thead>
        <tr className="bg-canvas">{head.map((h, i) => <th key={i} className="border border-line-strong px-2 py-1.5 text-left font-semibold">{h}</th>)}</tr>
      </thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className="num border border-line-strong px-2 py-1.5 align-top">{c}</td>)}</tr>)}</tbody>
      {foot && <tfoot>{foot.map((r, i) => <tr key={i} className="font-semibold">{r.map((c, j) => <td key={j} className="num border border-line-strong px-2 py-1.5">{c}</td>)}</tr>)}</tfoot>}
    </table>
  );
}

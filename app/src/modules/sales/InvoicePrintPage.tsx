import { useParams } from 'react-router-dom';
import { useApi } from '@/api';
import { PrintDocument } from '@/components/print/PrintDocument';
import { ErrorState } from '@/components/EmptyState';
import { Spinner } from '@/components/ui/misc';
import { salesApi } from './api';
import type { InvoiceView } from './invoice.service';
import { BankBlock, EInvoiceBlock, InvoiceBody } from './components/InvoiceDocument';

/** S-75 AC3: A4 tax invoice on letterhead (bare route; print CSS hides the app chrome). */
export function InvoicePrintPage() {
  const { id = '' } = useParams();
  const v = useApi(() => salesApi.invoiceView(id), [id]);
  if (v.error) return <div className="p-8"><ErrorState message={v.error.message} /></div>;
  if (!v.data) return <div className="grid min-h-screen place-items-center"><Spinner /></div>;
  const data = v.data as InvoiceView;
  const inv = data.invoice;
  return (
    <div className="min-h-screen bg-canvas px-4 py-6 print:bg-white print:p-0">
      <PrintDocument plant={inv.plant} title={inv.kind === 'SCRAP' ? 'Scrap Sale Invoice' : 'Tax Invoice'} docNo={inv.invoiceNo} date={inv.date}
        badges={<>
          <span className="rounded-full border border-ink/20 px-2 py-px text-[11px] font-semibold text-ink-2">Original for recipient</span>
          {inv.status === 'CANCELLED' && <span className="rounded-full bg-bad px-2 py-px text-[11px] font-bold text-white">CANCELLED</span>}
        </>}>
        <InvoiceBody v={data} />
        <div className="mt-5 grid grid-cols-[1.3fr_1fr] gap-4">
          {inv.kind === 'TAX' ? <EInvoiceBlock v={data} compact /> : <div className="rounded-lg border border-dashed border-line-strong p-3 text-[11px] text-muted">Material leaves the Scrap Yard against gate pass {data.gatePassNo} after Plant Head approval.</div>}
          <BankBlock plant={inv.plant} />
        </div>
        <ol className="mt-4 list-decimal space-y-0.5 pl-4 text-[10.5px] text-ink-2">
          <li>Goods once sold will not be taken back. Weights as per our weighbridge.</li>
          <li>Interest @18% p.a. on payments delayed beyond the agreed credit period.</li>
          <li>Subject to Kashipur jurisdiction. E&amp;OE.</li>
        </ol>
      </PrintDocument>
    </div>
  );
}

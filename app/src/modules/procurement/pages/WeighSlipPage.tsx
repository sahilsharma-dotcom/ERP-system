import { useParams } from 'react-router-dom';
import { api, useApi } from '@/api';
import { PrintDocument, PrintTable } from '@/components/print/PrintDocument';
import { ErrorState } from '@/components/EmptyState';
import { Skeleton } from '@/components/ui/misc';
import { formatDateTime, formatKg } from '@/lib/format';

/** S-11 AC5: printable weigh slip (mock). */
export function WeighSlipPage() {
  const { id = '' } = useParams();
  const { data, error } = useApi(() => api.procurement.weighSlip(id), [id]);
  if (error) return <ErrorState message={error.message} />;
  if (!data) return <Skeleton className="mx-auto h-[600px] max-w-[210mm] rounded-2xl" />;
  const { receipt: r, dealer, gatePass } = data;
  return (
    <PrintDocument plant={r.plant} title="Weigh Slip" docNo={r.weighSlipNo} date={r.grossAt ?? r.inAt}>
      <div className="mb-5 grid grid-cols-2 gap-x-8 gap-y-2 text-[12.5px]">
        <div><span className="text-ink-2">Vehicle no.: </span><b className="font-mono text-[14px]">{r.vehicleNo}</b></div>
        <div><span className="text-ink-2">Gate pass: </span><b>{gatePass?.passNo ?? '—'}</b></div>
        <div><span className="text-ink-2">Dealer: </span><b>{dealer ? `${dealer.name}, ${dealer.town}` : '—'}</b></div>
        <div><span className="text-ink-2">Scrap receipt: </span><b>{r.receiptNo}</b></div>
        <div><span className="text-ink-2">Driver: </span>{r.driverName || '—'} {r.driverMobile && `· ${r.driverMobile}`}</div>
        <div><span className="text-ink-2">Material: </span>{r.materialType}</div>
      </div>
      <PrintTable head={['Weighment', 'Weight', 'Date & time']}
        rows={[['Gross (loaded)', formatKg(r.gross), formatDateTime(r.grossAt)], ['Tare (empty)', formatKg(r.tare), formatDateTime(r.tareAt)]]}
        foot={[['Net weight', formatKg(r.net), '']]} />
      <p className="mt-4 text-[11.5px] text-ink-2">Weights captured on the plant weighbridge. Net = Gross − Tare.</p>
    </PrintDocument>
  );
}

import { useParams } from 'react-router-dom';
import { api, useApi } from '@/api';
import { PrintDocument, PrintTable } from '@/components/print/PrintDocument';
import { ErrorState } from '@/components/EmptyState';
import { Skeleton } from '@/components/ui/misc';
import { formatDateTime, formatINR, formatKg } from '@/lib/format';
import { TareAlertNote } from '../components/TareAlert';

/** Printable weigh slip from the Weighbridge register: proof of weight for the driver. */
export function WeighSlipPrintPage() {
  const { id = '' } = useParams();
  const { data: s, error } = useApi(() => api.weighbridge.slip(id), [id]);
  if (error) return <ErrorState message={error.message} />;
  if (!s) return <Skeleton className="mx-auto h-[600px] max-w-[210mm] rounded-2xl" />;
  const open = s.status === 'OPEN';
  return (
    <PrintDocument plant={s.plant} title="Weigh Slip" docNo={s.slipNo} date={s.firstAt}>
      <div className="mb-5 grid grid-cols-2 gap-x-8 gap-y-2 text-[12.5px]">
        <div><span className="text-ink-2">Vehicle no.: </span><b className="font-mono text-[14px]">{s.vehicleNo}</b></div>
        <div><span className="text-ink-2">Purpose: </span><b>{s.purposeLabel}</b></div>
        <div><span className="text-ink-2">Party: </span><b>{s.partyName ?? '—'}</b></div>
        <div><span className="text-ink-2">Operator: </span><b>{s.operatorName}</b></div>
        {s.fee !== undefined && <div><span className="text-ink-2">Weighing fee: </span><b className="num">{formatINR(s.fee)}</b></div>}
        {s.remarks && <div><span className="text-ink-2">Remarks: </span>{s.remarks}</div>}
      </div>
      {open ? (
        <PrintTable head={['Weighment', 'Weight', 'Date & time']}
          rows={[['First weight', formatKg(s.firstWeight), formatDateTime(s.firstAt)], ['Second weight', '—', '—']]}
          foot={[['Net weight', 'Pending second weight', '']]} />
      ) : (
        <PrintTable head={['Weighment', 'Weight', 'Date & time']}
          rows={[['Gross (loaded)', formatKg(s.gross), formatDateTime(s.grossAt)], ['Tare (empty)', formatKg(s.tare), formatDateTime(s.tareAt)]]}
          foot={[['Net weight', formatKg(s.net), '']]} />
      )}
      <div className="mt-4"><TareAlertNote alert={s.tareAlert} /></div>
      <p className="mt-4 text-[11.5px] text-ink-2">Weights captured on the plant weighbridge. Gross is the higher reading, tare the lower; Net = Gross − Tare.</p>
    </PrintDocument>
  );
}

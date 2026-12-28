import { useParams } from 'react-router-dom';
import { api, useApi } from '@/api';
import { PrintDocument, PrintTable } from '@/components/print/PrintDocument';
import { ErrorState } from '@/components/EmptyState';
import { StatusChip } from '@/components/StatusChip';
import { Skeleton } from '@/components/ui/misc';
import { formatDate, formatDateTime, formatNumber } from '@/lib/format';
import { approverLabel } from '../components/bits';
import { TYPE_LABEL } from '../service';

/** Printable gate pass (carried by the driver; returnable passes list the items to come back). */
export function GatePassPrintPage() {
  const { id = '' } = useParams();
  const { data, error } = useApi(() => api.gate.pass(id), [id]);
  if (error && !data) return <ErrorState message={error.message} />;
  if (!data) return <Skeleton className="mx-auto h-[60vh] max-w-[210mm] rounded-2xl" />;
  const { pass: gp, card } = data;
  const rows: [string, string][] = [
    ['Pass type', TYPE_LABEL[gp.type]],
    ['Party', data.partyName],
    ['Vehicle no.', gp.vehicleNo ?? '—'],
    ['Driver', [gp.driverName, gp.driverMobile].filter(Boolean).join(' · ') || '—'],
    ['Material', gp.materialType ?? gp.purpose ?? '—'],
    ['Linked documents', card.docs.map((d) => `${d.label} ${d.no}`).join(', ') || '—'],
    ['In', gp.inAt ? formatDateTime(gp.inAt) : '—'],
    ['Out', gp.outAt ? formatDateTime(gp.outAt) : '—'],
    ['E-way bill / seal', [gp.ewayBillNo, gp.sealNo].filter(Boolean).join(' / ') || '—'],
    ['Approved by', approverLabel(gp.approvedBy)],
  ];
  if (gp.type === 'RETURNABLE') rows.push(['Expected return', formatDate(gp.expectedReturn)]);
  return (
    <PrintDocument plant={gp.plant} title={gp.type === 'RETURNABLE' ? 'Returnable Gate Pass' : 'Gate Pass'} docNo={gp.passNo} date={formatDate(gp.inAt ?? gp.createdAt)}
      badges={<StatusChip status={card.overdue ? 'OVERDUE' : gp.status} />}>
      <table className="mb-6 w-full border-collapse text-[12.5px]">
        <tbody>
          {rows.map(([k, v]) => (
            <tr key={k} className="border-b border-line">
              <th className="w-48 py-2 pr-4 text-left font-semibold text-ink-2">{k}</th>
              <td className="num py-2 text-ink">{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {gp.items && gp.items.length > 0 && (
        <PrintTable head={['#', 'Item', 'Identification mark', 'Qty sent', 'Qty returned']}
          rows={gp.items.map((it, i) => [i + 1, it.desc, it.mark ?? '—', formatNumber(it.qty), formatNumber(it.returnedQty)])} />
      )}
      <div className="mt-10 grid grid-cols-2 gap-10 text-[11.5px] text-ink-2">
        <div className="border-t border-ink pt-1">Gate Security</div>
        <div className="border-t border-ink pt-1">Driver / Receiver</div>
      </div>
    </PrintDocument>
  );
}

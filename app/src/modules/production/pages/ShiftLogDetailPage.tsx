import { useParams } from 'react-router-dom';
import { api, useApi } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { formatDate } from '@/lib/format';
import { ShiftLogDetailView } from '../components/ShiftLogDetailView';

/** Full-page read-only shift log (S-23 AC3, S-25 AC2 target). */
export function ShiftLogDetailPage() {
  const { id = '' } = useParams();
  const { data } = useApi(() => api.production.detail(id), [id]);
  const log = data?.log;
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader eyebrow="Production · Shift log"
        title={log ? `${log.machineName} · Shift ${log.shift}` : 'Shift log'}
        subtitle={log ? `${formatDate(log.date)} · ${log.stageName} · ${log.supervisor}` : undefined}
        breadcrumbs={[{ label: 'Shift logs', to: '/production/shift-logs' }, { label: log ? `${log.machineCode} · ${formatDate(log.date)} ${log.shift}` : '…' }]} />
      <ShiftLogDetailView id={id} />
    </div>
  );
}

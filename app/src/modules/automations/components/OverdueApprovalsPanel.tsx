import { Link } from 'react-router-dom';
import { AlarmClock } from 'lucide-react';
import { useApi, useSession } from '@/api';
import { Badge } from '@/components/ui/misc';
import { formatDuration, minutesBetween } from '@/lib/time';
import { automationsApi } from '../api';

/** Dashboard flag for approvals pending past the overdue threshold (story 75). Hidden when none. */
export function OverdueApprovalsPanel() {
  const s = useSession();
  const { data } = useApi(() => automationsApi.overdueApprovals(), [s?.plant]);
  if (!data?.length) return null;
  return (
    <section data-testid="panel-overdue-approvals" aria-label="Overdue approvals" className="card animate-enter overflow-hidden ring-1 ring-bad/30">
      <header className="flex items-center gap-3 px-4 pt-4 pb-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-bad-soft text-bad [&_svg]:size-[18px]"><AlarmClock /></span>
        <h3 className="min-w-0 flex-1 truncate text-[14px] font-semibold text-ink">Overdue approvals</h3>
        <span className="num font-display text-[22px] font-extrabold leading-none text-ink">{data.length}</span>
      </header>
      <ul className="px-2 pb-2">
        {data.slice(0, 5).map((a) => (
          <li key={a.id}>
            <Link to="/approvals" className="flex items-center gap-2 rounded-xl px-2 py-2 text-[13px] hover:bg-canvas">
              <span className="min-w-0 flex-1 truncate font-medium text-ink">{a.title}{a.refNo ? ` ${a.refNo}` : ''}</span>
              <Badge tone="bad">Overdue · {formatDuration(minutesBetween(a.raisedAt))}</Badge>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

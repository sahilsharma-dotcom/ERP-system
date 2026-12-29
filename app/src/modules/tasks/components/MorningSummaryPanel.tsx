import { Link } from 'react-router-dom';
import { ChevronRight, Sunrise } from 'lucide-react';
import { useApi, useSession } from '@/api';
import { Card, CardHeader } from '@/components/ui/card';
import { formatDate, formatTime } from '@/lib/format';
import { tasksApi } from '../api';

/** Story 82: the Plant Head's latest morning summary; each part opens its source screen. Hidden until the first one. */
export function MorningSummaryPanel() {
  const s = useSession();
  const { data } = useApi(() => tasksApi.morningSummary(), [s?.plant]);
  if (!data) return null;
  return (
    <Card data-testid="panel-morning-summary" aria-label="Morning summary" className="animate-enter overflow-hidden">
      <CardHeader title="Morning summary" subtitle={`${formatDate(data.date)} · sent ${formatTime(data.generatedAt)}`} icon={<Sunrise />} />
      <ul className="px-2 pb-2">
        {data.parts.map((p) => {
          const body = (
            <>
              <span className="min-w-0 flex-1">
                <span className="eyebrow block">{p.label}</span>
                <span className="num block text-[13px] font-medium text-ink">{p.text}</span>
              </span>
              {p.link && <ChevronRight className="size-4 shrink-0 text-faint" />}
            </>
          );
          return (
            <li key={p.id} data-testid={`summary-${p.id}`}>
              {p.link
                ? <Link to={p.link} className="flex items-center gap-2 rounded-xl px-3 py-2 hover:bg-canvas">{body}</Link>
                : <div className="flex items-center gap-2 px-3 py-2">{body}</div>}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

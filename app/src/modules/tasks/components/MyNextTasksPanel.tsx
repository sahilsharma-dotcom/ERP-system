import { Link } from 'react-router-dom';
import { CheckCircle2, ListTodo } from 'lucide-react';
import { useApi, useSession } from '@/api';
import { Card, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/misc';
import { tasksApi } from '../api';

/** Story 84: the Accountant's and Weighbridge Operator's home-screen work list. */
export function MyNextTasksPanel() {
  const s = useSession();
  const { data } = useApi(() => tasksApi.next(), [s?.plant, s?.role]);
  const groups = data ?? [];
  const count = groups.reduce((n, g) => n + g.items.length, 0);
  return (
    <Card data-testid="panel-my-next-tasks" aria-label="My Next Tasks" className="animate-enter overflow-hidden">
      <CardHeader title="My Next Tasks" subtitle={count ? `${count} thing${count === 1 ? '' : 's'} to do` : 'All caught up'} icon={<ListTodo />} />
      {count === 0 ? (
        <p className="flex items-center gap-2 px-5 pb-5 text-[13.5px] text-muted"><CheckCircle2 className="size-4 text-ok" />Nothing waiting on you right now.</p>
      ) : (
        <div className="space-y-4 px-3 pb-4">
          {groups.map((g) => (
            <section key={g.id} aria-label={g.label} data-testid={`tasks-${g.id}`}>
              <div className="eyebrow mb-1 flex items-center gap-2 px-2">{g.label}<Badge tone="neutral">{g.items.length}</Badge></div>
              <ul>
                {g.items.slice(0, 8).map((t) => (
                  <li key={t.id}>
                    <Link to={t.link} className="flex items-center gap-3 rounded-xl px-2 py-2 text-[13px] hover:bg-canvas">
                      <span className={`size-2 shrink-0 rounded-full ${t.tone === 'bad' ? 'bg-bad' : t.tone === 'warn' ? 'bg-warn' : t.tone === 'info' ? 'bg-info' : 'bg-faint'}`} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-ink">{t.title}</span>
                        {t.detail && <span className="num block truncate text-[12px] text-muted">{t.detail}</span>}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </Card>
  );
}

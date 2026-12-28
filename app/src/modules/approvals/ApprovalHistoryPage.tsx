import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Download, History, Inbox, PencilLine, XCircle } from 'lucide-react';
import { useApi } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { EmptyState, ErrorState } from '@/components/EmptyState';
import { downloadCsv } from '@/components/DataTable';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge, Skeleton } from '@/components/ui/misc';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { roleName } from '@/app/roles';
import type { ApprovalItem } from '@/types';
import { approvalsUiApi } from './api';
import { DECISION_LABEL, decisionOf, diffValues, formatValue, humanKey, type Decision, type HistoryFilter } from './logic';
import { ValueDiff } from './ValueDiff';
import { TypeIcon, formatKeyValue } from './approvalUi';

const DECISION_STYLE: Record<Decision, { tone: 'ok' | 'warn' | 'bad'; icon: typeof CheckCircle2 }> = {
  APPROVED: { tone: 'ok', icon: CheckCircle2 },
  MODIFIED: { tone: 'warn', icon: PencilLine },
  REJECTED: { tone: 'bad', icon: XCircle },
};

/** S-91: audit trail of decided approvals with type / decision / date filters. */
export function ApprovalHistoryPage() {
  const [f, setF] = useState<HistoryFilter>({});
  const types = useApi(() => approvalsUiApi.types(), []);
  const all = useApi(() => approvalsUiApi.history(), []);
  const rows = useApi(() => approvalsUiApi.history(f), [f.type, f.decision, f.from, f.to]);
  const typeLabel = useMemo(() => new Map((types.data ?? []).map((t) => [t.type, t.tabLabel])), [types.data]);
  const list = rows.data ?? [];

  const stats = useMemo(() => {
    const s: Record<Decision, number> = { APPROVED: 0, MODIFIED: 0, REJECTED: 0 };
    for (const a of all.data ?? []) {
      const d = decisionOf(a);
      if (d) s[d] += 1;
    }
    return s;
  }, [all.data]);

  const exportCsv = () =>
    downloadCsv('approval-history', ['Type', 'Document', 'Title', 'Decision', 'Original', 'Final', 'Reason', 'Decided by', 'Decided at'],
      list.map((a) => {
        const d = decisionOf(a)!;
        const changes = d === 'MODIFIED' ? diffValues(a.originalValues, a.finalValues).filter((x) => x.changed) : [];
        return [typeLabel.get(a.type) ?? a.type, a.refNo ?? a.refId, a.title, DECISION_LABEL[d],
          changes.map((x) => `${humanKey(x.key)}: ${formatValue(x.before)}`).join('; '),
          changes.map((x) => `${humanKey(x.key)}: ${formatValue(x.after)}`).join('; '),
          a.reason ?? '', a.decidedBy ? roleName(a.decidedBy) : '', formatDateTime(a.decidedAt)];
      }));

  const set = (patch: Partial<HistoryFilter>) => setF((x) => ({ ...x, ...patch }));

  return (
    <div data-testid="page-approval-history" className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Approvals"
        title="Approval history"
        subtitle="What was approved, changed or rejected — and by whom."
        breadcrumbs={[{ label: 'Approvals', to: '/approvals' }, { label: 'History' }]}
        actions={<>
          <Button variant="secondary" asChild><Link to="/approvals"><Inbox /> Inbox</Link></Button>
          <Button variant="secondary" onClick={exportCsv} disabled={list.length === 0}><Download /> Export CSV</Button>
        </>}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {(Object.keys(DECISION_STYLE) as Decision[]).map((d) => {
          const S = DECISION_STYLE[d];
          const active = f.decision === d;
          return (
            <button key={d} type="button" onClick={() => set({ decision: active ? undefined : d })}
              className={cn('card card-hover flex items-center gap-4 p-4 text-left', active && 'ring-2 ring-brand/30')}>
              <span className={cn('grid size-11 place-items-center rounded-2xl [&_svg]:size-5', { ok: 'bg-ok-soft text-ok', warn: 'bg-warn-soft text-warn', bad: 'bg-bad-soft text-bad' }[S.tone])}><S.icon /></span>
              <div>
                <div className="text-[12.5px] font-medium text-muted">{DECISION_LABEL[d]}</div>
                <div className="num font-display text-[22px] font-bold leading-tight text-ink">{stats[d]}</div>
              </div>
            </button>
          );
        })}
      </div>

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-end gap-3 border-b border-line px-4 py-3">
          <div className="flex w-48 flex-col gap-1">
            <Label htmlFor="hist-type">Type</Label>
            <Select id="hist-type" value={f.type ?? ''} onChange={(e) => set({ type: e.target.value || undefined })} placeholder="All types"
              options={(types.data ?? []).map((t) => ({ value: t.type, label: t.tabLabel }))} className="h-9" />
          </div>
          <div className="flex w-52 flex-col gap-1">
            <Label htmlFor="hist-decision">Decision</Label>
            <Select id="hist-decision" value={f.decision ?? ''} onChange={(e) => set({ decision: (e.target.value || undefined) as Decision | undefined })} placeholder="All decisions"
              options={(Object.keys(DECISION_LABEL) as Decision[]).map((d) => ({ value: d, label: DECISION_LABEL[d] }))} className="h-9" />
          </div>
          <div className="flex w-40 flex-col gap-1">
            <Label htmlFor="hist-from">From</Label>
            <Input id="hist-from" type="date" value={f.from ?? ''} onChange={(e) => set({ from: e.target.value || undefined })} className="h-9" />
          </div>
          <div className="flex w-40 flex-col gap-1">
            <Label htmlFor="hist-to">To</Label>
            <Input id="hist-to" type="date" value={f.to ?? ''} onChange={(e) => set({ to: e.target.value || undefined })} className="h-9" />
          </div>
          <div className="ml-auto self-center text-[12.5px] text-muted"><span className="num font-semibold text-ink">{list.length}</span> decisions</div>
        </div>

        {rows.error ? (
          <div className="p-4"><ErrorState message={rows.error.message} onRetry={rows.reload} /></div>
        ) : rows.loading ? (
          <div className="flex flex-col gap-3 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
        ) : list.length === 0 ? (
          <EmptyState icon={<History />} title="No decisions" message="Nothing matches these filters yet." />
        ) : (
          <div className="scrollbar-thin overflow-x-auto">
            <table className="w-full border-collapse text-[13.5px]">
              <thead>
                <tr className="border-b border-line bg-canvas/60 text-left text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted">
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5">Document</th>
                  <th className="px-4 py-2.5">Decision</th>
                  <th className="px-4 py-2.5">Original → final</th>
                  <th className="px-4 py-2.5">Reason</th>
                  <th className="px-4 py-2.5">Decided by</th>
                  <th className="px-4 py-2.5 text-right">Decided at</th>
                </tr>
              </thead>
              <tbody>
                {list.map((a) => <HistoryRow key={a.id} a={a} typeLabel={typeLabel.get(a.type) ?? a.type} />)}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function HistoryRow({ a, typeLabel }: { a: ApprovalItem; typeLabel: string }) {
  const d = decisionOf(a)!;
  const S = DECISION_STYLE[d];
  return (
    <tr data-testid="history-row" className="border-b border-line/70 align-top transition-colors last:border-0 hover:bg-canvas/60">
      <td className="px-4 py-3">
        <div className="flex items-center gap-2.5">
          <TypeIcon type={a.type} className="size-8 rounded-lg [&_svg]:size-4" />
          <span className="whitespace-nowrap font-medium text-ink">{typeLabel}</span>
        </div>
      </td>
      <td className="px-4 py-3">
        <div className="num font-semibold text-ink">{a.refNo ?? a.refId}</div>
        <div className="max-w-56 truncate text-[12.5px] text-muted">{a.title} · {formatKeyValue(a)}</div>
      </td>
      <td className="px-4 py-3"><Badge tone={S.tone} dot>{DECISION_LABEL[d]}</Badge></td>
      <td className="px-4 py-3">{d === 'MODIFIED' ? <ValueDiff compact original={a.originalValues} final={a.finalValues} /> : <span className="text-faint">—</span>}</td>
      <td className="max-w-64 px-4 py-3 text-ink-2">{a.reason ?? <span className="text-faint">—</span>}</td>
      <td className="whitespace-nowrap px-4 py-3 text-ink-2">{a.decidedBy ? roleName(a.decidedBy) : '—'}</td>
      <td className="num whitespace-nowrap px-4 py-3 text-right text-ink-2">{formatDateTime(a.decidedAt)}</td>
    </tr>
  );
}

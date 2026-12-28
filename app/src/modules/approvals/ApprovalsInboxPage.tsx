import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, CheckCheck, Clock3, Eye, History, Inbox, ShieldCheck, Sparkles, XCircle } from 'lucide-react';
import { api, useAction, useApi, useSession } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { EmptyState, ErrorState } from '@/components/EmptyState';
import { StatusChip } from '@/components/StatusChip';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Label, Textarea } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/misc';
import { formatDateTime, formatINRCompact } from '@/lib/format';
import { formatDuration, minutesBetween } from '@/lib/time';
import { notify } from '@/lib/notify';
import { cn } from '@/lib/utils';
import { roleName, rolePerson } from '@/app/roles';
import type { ApprovalItem } from '@/types';
import { getApprovalType } from './approval.registry';
import { approvalsUiApi, type ApprovalTypeInfo } from './api';
import { diffValues } from './logic';
import { ValueDiff } from './ValueDiff';
import { TypeIcon, ageTone, formatKeyValue } from './approvalUi';

/** S-90: Plant Head approvals inbox — tabs per type, list + detail split view. */
export function ApprovalsInboxPage() {
  const session = useSession();
  const isPH = session?.role === 'PH';
  const types = useApi(() => approvalsUiApi.types(), []);
  const inbox = useApi(() => approvalsUiApi.inbox(), []);
  const [tab, setTab] = useState<string>('ALL');
  // ?id=<approval id> deep link (dashboard S-54 panel)
  const [params] = useSearchParams();
  const [selectedId, setSelectedId] = useState<string | undefined>(params.get('id') ?? undefined);

  const all = useMemo(() => inbox.data?.items ?? [], [inbox.data]);
  const items = tab === 'ALL' ? all : all.filter((i) => i.type === tab);
  const selected = items.find((i) => i.id === selectedId) ?? items[0];
  const typeInfo = useMemo(() => {
    const m = new Map<string, ApprovalTypeInfo>();
    for (const t of types.data ?? []) m.set(t.type, t);
    return m;
  }, [types.data]);
  const counts = inbox.data?.counts ?? {};
  const total = inbox.data?.total ?? 0;
  const oldest = all[0] ? minutesBetween(all[0].raisedAt) : 0;
  const atStake = all.reduce((s, a) => s + (a.keyValueKind === 'INR' && typeof a.keyValue === 'number' ? a.keyValue : 0), 0);

  return (
    <div data-testid="page-approvals" className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Approvals"
        title={isPH ? 'Approvals inbox' : 'My approval requests'}
        subtitle={isPH ? 'Everything waiting on the Plant Head, oldest first.' : 'Requests you raised and their status. Only the Plant Head can decide.'}
        actions={<Button variant="secondary" asChild><Link to="/approvals/history"><History /> History</Link></Button>}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <SummaryTile icon={<Inbox />} label="Pending" value={String(total)} tone="brand" />
        <SummaryTile icon={<Clock3 />} label="Oldest waiting" value={total ? formatDuration(oldest) : '—'} tone={oldest >= 1440 ? 'bad' : oldest >= 120 ? 'warn' : 'ok'} />
        <SummaryTile icon={<Sparkles />} label="Value awaiting decision" value={total ? formatINRCompact(atStake) : '—'} tone="violet" />
      </div>

      <div role="tablist" aria-label="Approval types" className="scrollbar-thin -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        <TypeTab active={tab === 'ALL'} onClick={() => setTab('ALL')} label="All" count={total} />
        {(types.data ?? []).map((t) => (
          <TypeTab key={t.type} active={tab === t.type} onClick={() => setTab(t.type)} label={t.tabLabel} count={counts[t.type] ?? 0} type={t.type} />
        ))}
      </div>

      {inbox.error ? (
        <ErrorState message={inbox.error.message} onRetry={inbox.reload} />
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
          <section aria-label="Pending approvals" className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <span className="text-[13px] font-semibold text-ink">{tab === 'ALL' ? 'All types' : typeInfo.get(tab)?.tabLabel}</span>
              <span className="num text-[12px] text-muted">{items.length} pending · oldest first</span>
            </div>
            {inbox.loading ? (
              <div className="flex flex-col gap-3 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 w-full rounded-xl" />)}</div>
            ) : items.length === 0 ? (
              <EmptyState icon={<CheckCheck />} title="All caught up" message={isPH ? 'Nothing is waiting for your decision.' : 'You have no pending requests.'} />
            ) : (
              <ul className="scrollbar-thin flex max-h-[640px] flex-col gap-1 overflow-y-auto p-2">
                {items.map((a) => (
                  <li key={a.id}>
                    <ApprovalRow item={a} label={typeInfo.get(a.type)?.tabLabel ?? a.type} selected={a.id === selected?.id} onSelect={() => setSelectedId(a.id)} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-label="Approval detail" className="lg:sticky lg:top-4">
            {selected ? (
              <ApprovalDetail key={selected.id} item={selected} typeLabel={typeInfo.get(selected.type)?.tabLabel ?? selected.type} readOnly={!isPH} />
            ) : (
              <div className="card grid min-h-[320px] place-items-center">
                <EmptyState icon={<ShieldCheck />} title="Nothing selected" message="Pick a request on the left to see its details." />
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

function SummaryTile({ icon, label, value, tone }: { icon: ReactNode; label: string; value: string; tone: 'brand' | 'ok' | 'warn' | 'bad' | 'violet' }) {
  const cls = { brand: 'bg-brand-soft text-brand', ok: 'bg-ok-soft text-ok', warn: 'bg-warn-soft text-warn', bad: 'bg-bad-soft text-bad', violet: 'bg-violet-soft text-violet' }[tone];
  return (
    <div className="card flex items-center gap-4 p-4">
      <span className={cn('grid size-11 place-items-center rounded-2xl [&_svg]:size-5', cls)}>{icon}</span>
      <div>
        <div className="text-[12.5px] font-medium text-muted">{label}</div>
        <div className="num font-display text-[22px] font-bold leading-tight text-ink">{value}</div>
      </div>
    </div>
  );
}

function TypeTab({ active, onClick, label, count, type }: { active: boolean; onClick: () => void; label: string; count: number; type?: string }) {
  return (
    <button type="button" role="tab" aria-selected={active} onClick={onClick}
      className={cn('inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border px-3.5 text-[13.5px] font-medium transition-all',
        active ? 'border-brand/30 bg-surface text-ink shadow-[var(--shadow-card)] ring-2 ring-brand/15' : 'border-line bg-canvas text-muted hover:border-line-strong hover:text-ink')}>
      {type && <TypeIcon type={type} className="size-6 rounded-lg [&_svg]:size-3.5" />}
      <span>{label}</span>
      <span className={cn('num grid h-5 min-w-5 place-items-center rounded-md px-1.5 text-[11.5px] font-bold', count > 0 ? (active ? 'brand-gradient text-white' : 'bg-bad-soft text-bad') : 'bg-ink/[0.06] text-muted')}>{count}</span>
    </button>
  );
}

function ApprovalRow({ item, label, selected, onSelect }: { item: ApprovalItem; label: string; selected: boolean; onSelect: () => void }) {
  const age = minutesBetween(item.raisedAt);
  return (
    <button type="button" data-testid="approval-row" aria-current={selected || undefined} onClick={onSelect}
      className={cn('group flex w-full items-start gap-3 rounded-xl border px-3 py-3 text-left transition-all',
        selected ? 'border-brand/30 bg-brand-soft/70 shadow-[var(--shadow-card)]' : 'border-transparent hover:border-line hover:bg-canvas/80')}>
      <TypeIcon type={item.type} />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <span data-testid="approval-title" className="truncate text-[14px] font-semibold text-ink">{item.title}</span>
          <span className="num shrink-0 text-[14px] font-bold text-ink">{formatKeyValue(item)}</span>
        </div>
        <div className="mt-0.5 truncate text-[12.5px] text-muted">
          {label}{item.refNo ? ` · ${item.refNo}` : ''}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted">
          <span className="truncate">{roleName(item.raisedBy)} · {formatDateTime(item.raisedAt)}</span>
          <span data-testid="approval-age" className={cn('num inline-flex items-center gap-1 rounded-full px-2 py-px font-semibold', ageTone(age))}>
            <Clock3 className="size-3" />{formatDuration(age)}
          </span>
        </div>
      </div>
    </button>
  );
}

function DetailHost({ item, readOnly, setFinalValues }: { item: ApprovalItem; readOnly: boolean; setFinalValues: (v: unknown) => void }) {
  const def = getApprovalType(item.type);
  if (!def) return <p className="text-[13px] text-muted">This approval type is not available in this build.</p>;
  return <>{def.renderDetail(item, { setFinalValues, readOnly })}</>;
}

function ApprovalDetail({ item, typeLabel, readOnly }: { item: ApprovalItem; typeLabel: string; readOnly: boolean }) {
  const [finalValues, setFinal] = useState<unknown>(undefined);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState('');
  const setFinalValues = useCallback((v: unknown) => setFinal(v), []);
  const approve = useAction(useCallback((id: string, fv: unknown) => api.approvals.approve(id, fv === undefined ? {} : { finalValues: fv }), []));
  const reject = useAction(useCallback((id: string, r: string) => api.approvals.reject(id, r), []));
  const modified = finalValues !== undefined && diffValues(item.originalValues, finalValues).some((d) => d.changed);
  const age = minutesBetween(item.raisedAt);
  const error = approve.error ?? reject.error;

  const doApprove = async () => {
    const r = await approve.run(item.id, modified ? finalValues : undefined);
    if (r) notify.success(modified ? 'Approved with changes' : 'Approved', item.title);
  };
  const doReject = async () => {
    const r = await reject.run(item.id, reason);
    if (r) {
      setRejectOpen(false);
      notify.success('Rejected', item.title);
    }
  };

  return (
    <article data-testid="approval-detail" className="card animate-enter overflow-hidden">
      <header className="relative overflow-hidden border-b border-line px-6 pb-5 pt-5">
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-brand-soft/80 via-surface to-surface" />
        <div className="relative flex items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <TypeIcon type={item.type} className="size-11 rounded-2xl [&_svg]:size-5" />
            <div className="min-w-0">
              <div className="eyebrow text-brand">{typeLabel}</div>
              <h2 className="mt-0.5 font-display text-[20px] font-bold leading-tight text-ink">{item.title}</h2>
              {item.refNo && <div className="num mt-0.5 text-[13px] text-muted">{item.refNo}</div>}
            </div>
          </div>
          <div className="text-right">
            <div className="num font-display text-[24px] font-bold leading-none text-ink">{formatKeyValue(item)}</div>
            <StatusChip status={item.status} className="mt-2" />
          </div>
        </div>
        <dl className="relative mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Meta label="Raised by" value={`${rolePerson(item.raisedBy)}`} hint={roleName(item.raisedBy)} />
          <Meta label="Raised at" value={formatDateTime(item.raisedAt)} />
          <Meta label="Waiting" value={formatDuration(age)} valueClass={cn('inline-flex rounded-full px-2', ageTone(age))} />
        </dl>
      </header>

      <div className="flex flex-col gap-5 px-6 py-5">
        {readOnly && (
          <div className="flex items-center gap-2.5 rounded-xl border border-info/20 bg-info-soft/60 px-4 py-3 text-[13px] text-info">
            <Eye className="size-4 shrink-0" />
            <span>Read-only. Only the Plant Head can approve or reject this request.</span>
          </div>
        )}
        <div className="text-[13.5px] text-ink-2">
          <DetailHost item={item} readOnly={readOnly} setFinalValues={setFinalValues} />
        </div>
        {modified && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-warn"><Sparkles className="size-4" /> Your changes</div>
            <ValueDiff original={item.originalValues} final={finalValues} />
          </div>
        )}
        {error && (
          <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-bad/20 bg-bad-soft/70 px-4 py-3 text-[13px] text-bad">
            <XCircle className="mt-px size-4 shrink-0" />
            <div><div className="font-semibold">Could not complete the decision</div><div className="text-ink-2">{error.message}</div></div>
          </div>
        )}
      </div>

      {!readOnly && (
        <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-canvas/50 px-6 py-4">
          <Button variant="danger-soft" onClick={() => { setReason(''); reject.clearError(); setRejectOpen(true); }} disabled={approve.pending}>
            <XCircle /> Reject
          </Button>
          <Button variant="success" loading={approve.pending} onClick={() => void doApprove()}>
            <CheckCircle2 /> {modified ? 'Approve with changes' : 'Approve'}
          </Button>
        </footer>
      )}

      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent size="sm" title="Reject request" description={item.title}
          footer={<>
            <Button variant="secondary" onClick={() => setRejectOpen(false)}>Cancel</Button>
            <Button variant="danger" disabled={!reason.trim()} loading={reject.pending} onClick={() => void doReject()}>Confirm rejection</Button>
          </>}>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="reject-reason">Reason <span className="text-bad">*</span></Label>
            <Textarea id="reject-reason" autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Tell the requester why, e.g. “Margin too low”" />
            <p className="text-[12.5px] text-muted">The reason is shown to the requester and kept in the approval history.</p>
            {reject.error && <p role="alert" className="text-[12.5px] font-medium text-bad">{reject.error.message}</p>}
          </div>
        </DialogContent>
      </Dialog>
    </article>
  );
}

function Meta({ label, value, hint, valueClass }: { label: string; value: string; hint?: string; valueClass?: string }) {
  return (
    <div className="rounded-xl border border-line/80 bg-surface/80 px-3 py-2">
      <dt className="text-[11.5px] font-medium text-muted">{label}</dt>
      <dd className={cn('num mt-0.5 text-[13.5px] font-semibold text-ink', valueClass)}>{value}</dd>
      {hint && <dd className="text-[11.5px] text-muted">{hint}</dd>}
    </div>
  );
}

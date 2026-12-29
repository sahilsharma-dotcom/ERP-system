import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle, Play, Workflow } from 'lucide-react';
import { useAction, useApi, useSession } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge, Switch } from '@/components/ui/misc';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DataTable, type Column } from '@/components/DataTable';
import { EmptyState } from '@/components/EmptyState';
import { formatDateTime } from '@/lib/format';
import { notify } from '@/lib/notify';
import { automationsApi, type RuleView } from '../api';
import type { AutomationLogEntry } from '@/types';

function SettingInput({ rule, s, readOnly }: { rule: RuleView; s: RuleView['settings'][number]; readOnly: boolean }) {
  const [v, setV] = useState(String(s.value));
  const id = `${rule.id}-${s.key}`;
  const save = async () => {
    const n = Number(v);
    if (n === s.value) return;
    try {
      await automationsApi.updateRule(rule.id, { settings: { [s.key]: n } });
      notify.success('Setting saved', `${s.label}: ${n} ${s.unit ?? ''}`.trim());
    } catch (e) {
      setV(String(s.value));
      notify.error(e);
    }
  };
  return (
    <div className="flex items-center gap-2 text-[13px]">
      <label htmlFor={id} className="text-muted">{s.label}</label>
      <Input id={id} type="number" min={s.min} className="h-9 w-20" value={v} disabled={readOnly}
        onChange={(e) => setV(e.target.value)} onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') void save(); }} />
      {s.unit && <span className="text-muted">{s.unit}</span>}
    </div>
  );
}

function RuleRow({ rule, readOnly }: { rule: RuleView; readOnly: boolean }) {
  return (
    <div data-testid={`rule-${rule.id}`} className="flex flex-col gap-3 border-b border-line px-5 py-4 last:border-b-0 md:flex-row md:items-start">
      <Switch checked={rule.enabled} disabled={readOnly} label={<span className="sr-only">Turn {rule.title} on or off</span>}
        onCheckedChange={(on) => { automationsApi.updateRule(rule.id, { enabled: on }).catch((e) => notify.error(e)); }} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[14.5px] font-semibold text-ink">{rule.title}</span>
          <Badge tone={rule.trigger === 'schedule' ? 'info' : 'violet'}>{rule.trigger === 'schedule' ? (rule.describe ?? 'Scheduled') : `On ${rule.event}`}</Badge>
          {!rule.enabled && <Badge tone="neutral">Off</Badge>}
        </div>
        <p className="mt-0.5 text-[13px] text-muted">{rule.description}</p>
        {rule.settings.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-4">
            {rule.settings.map((s) => <SettingInput key={`${s.key}:${s.value}`} rule={rule} s={s} readOnly={readOnly} />)}
          </div>
        )}
      </div>
      <dl className="grid shrink-0 grid-cols-2 gap-x-6 text-[12.5px] md:text-right">
        <dt className="text-muted">Last run</dt>
        <dt className="text-muted">Fired</dt>
        <dd data-testid="rule-last-run" className="font-medium text-ink">{rule.lastRunAt ? formatDateTime(rule.lastRunAt) : 'Never'}</dd>
        <dd data-testid="rule-fire-count" className="num font-semibold text-ink">{rule.fireCount}</dd>
      </dl>
    </div>
  );
}

const LOG_COLS: Column<AutomationLogEntry>[] = [
  { key: 'at', header: 'When', accessor: (e) => e.at, cell: (e) => formatDateTime(e.at), sortable: true },
  { key: 'rule', header: 'Rule', accessor: (e) => e.ruleTitle },
  { key: 'subject', header: 'Record', accessor: (e) => e.subjectNo ?? e.subjectId ?? '', cell: (e) => (e.link && (e.subjectNo || e.subjectId)) ? <Link className="text-brand hover:underline" to={e.link}>{e.subjectNo ?? e.subjectId}</Link> : (e.subjectNo ?? e.subjectId ?? '—') },
  { key: 'message', header: 'What it did', accessor: (e) => e.message, cell: (e) => <span>{e.message}{e.error && <span className="text-bad"> ({e.error})</span>}</span> },
  { key: 'status', header: 'Result', accessor: (e) => e.status, cell: (e) => <Badge tone={e.status === 'DONE' ? 'ok' : 'bad'}>{e.status === 'DONE' ? 'Done' : 'Failed'}</Badge> },
];

function Outbox() {
  const { data } = useApi(() => automationsApi.outbox(), []);
  if (!data) return null;
  if (!data.length) return <EmptyState icon={<MessageCircle />} title="No messages yet" message="Reminders and summaries appear here as they would on WhatsApp." />;
  return (
    <div className="mx-auto max-w-md space-y-3 rounded-[28px] border border-line bg-canvas p-4">
      {data.map((m) => (
        <article key={m.id} data-testid="outbox-message" className="rounded-2xl rounded-tl-sm bg-surface p-3 shadow-[var(--shadow-card)]">
          <div className="flex items-center justify-between gap-2 text-[12px] text-muted">
            <span className="font-semibold text-ink">To {m.toName}</span>
            <span>{formatDateTime(m.at)}</span>
          </div>
          <div className="mt-1 text-[13px] font-semibold text-ink">{m.title}</div>
          <p className="mt-0.5 text-[13.5px] text-ink-2">{m.body}</p>
          <div className="mt-2"><Badge tone="warn">Demo: WhatsApp not sent</Badge></div>
        </article>
      ))}
    </div>
  );
}

export function AutomationsPage() {
  const s = useSession();
  const readOnly = s?.role !== 'PH';
  const rules = useApi(() => automationsApi.rules(), []);
  const log = useApi(() => automationsApi.log(), []);
  const run = useAction(() => automationsApi.run());
  return (
    <div data-testid="page-automations" className="space-y-6">
      <PageHeader title="Automations" subtitle="What the ERP does by itself for this plant. Every action is logged."
        actions={(
          <Button loading={run.pending} onClick={async () => {
            const r = await run.run();
            if (r) notify.success('Automations ran', `${r.fired} action${r.fired === 1 ? '' : 's'} taken${r.failed ? `, ${r.failed} failed` : ''}`);
          }}><Play /> Run automations now</Button>
        )} />
      <Tabs defaultValue="rules">
        <TabsList>
          <TabsTrigger value="rules" count={rules.data?.length}>Rules</TabsTrigger>
          <TabsTrigger value="log" count={log.data?.length}>Automation log</TabsTrigger>
          <TabsTrigger value="outbox">Message outbox</TabsTrigger>
        </TabsList>
        <TabsContent value="rules" className="mt-4">
          <Card>
            <CardHeader title="Rules" icon={<Workflow />} subtitle={readOnly ? 'Only the Plant Head can switch rules or change their settings.' : undefined} />
            <div>{(rules.data ?? []).map((r) => <RuleRow key={r.id} rule={r} readOnly={readOnly} />)}</div>
          </Card>
        </TabsContent>
        <TabsContent value="log" className="mt-4">
          <Card><CardBody className="pt-5">
            <DataTable data={log.data ?? []} columns={LOG_COLS} rowKey={(e) => e.id} pageSize={20} searchable csvName="automation-log"
              emptyMessage="Nothing yet. Automations log every action they take here." />
          </CardBody></Card>
        </TabsContent>
        <TabsContent value="outbox" className="mt-4"><Outbox /></TabsContent>
      </Tabs>
    </div>
  );
}

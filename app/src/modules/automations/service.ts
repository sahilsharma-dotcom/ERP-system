/**
 * Automations engine (ticket 16). Owns rule switches + settings (in PlantSettings.automations),
 * the automation log, the mocked WhatsApp outbox and bell alerts. Rules live in rule.registry.
 */
import { current, isDraft } from 'immer';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { on } from '@/lib/events';
import { now as clockNow } from '@/lib/time';
import { getDb, newId, transact, type DbDraft } from '@/store/db';
import { activePlant, currentRole, getSession, requireRole } from '@/store/session';
import { rolePerson } from '@/app/roles';
import {
  getAutomationRule, listAutomationRules, onRuleRegistered,
  type AutomationRule, type FireInput, type FireResult, type RuleContext,
} from './rule.registry';
import type { AutomationLogEntry, AutomationSettings, OutboxMessage, PlantCode, PlantSettings } from '@/types';

const lastRunKey = (plant: PlantCode) => `automations:lastRun:${plant}`;

// ───────────── settings ─────────────

const automationSettings = (plant: PlantCode): AutomationSettings => getDb().settings[plant]?.automations ?? {};

const appliesTo = (rule: AutomationRule, plant: PlantCode) => !rule.plants || rule.plants.includes(plant);

export function isRuleEnabled(ruleId: string, plant: PlantCode = activePlant()): boolean {
  const rule = getAutomationRule(ruleId);
  if (!rule || !appliesTo(rule, plant)) return false;
  return automationSettings(plant).enabled?.[ruleId] ?? rule.defaultEnabled ?? true;
}

export function ruleSetting(ruleId: string, key: string, plant: PlantCode = activePlant()): number {
  const rule = getAutomationRule(ruleId);
  const def = rule?.settings?.find((s) => s.key === key);
  if (!def) throw new NotFoundError(`Rule ${ruleId} has no setting "${key}"`);
  return automationSettings(plant).params?.[`${ruleId}.${key}`] ?? def.default;
}

export interface RulePatch {
  enabled?: boolean;
  settings?: Record<string, number>;
}

/** Switch a rule on/off or change its settings. Plant Head only. */
export function updateRule(ruleId: string, patch: RulePatch): void {
  requireRole('PH');
  const plant = activePlant();
  const rule = getAutomationRule(ruleId);
  if (!rule || !appliesTo(rule, plant)) throw new NotFoundError(`Automation ${ruleId} not found`);
  for (const [k, v] of Object.entries(patch.settings ?? {})) {
    const def = rule.settings?.find((s) => s.key === k);
    if (!def) throw new ValidationError(`Unknown setting "${k}"`);
    if (!Number.isFinite(v) || v < (def.min ?? 0)) throw new ValidationError(`${def.label} must be at least ${def.min ?? 0}`);
  }
  transact((db) => {
    const s = db.settings[plant] as PlantSettings;
    const a: AutomationSettings = { enabled: { ...s.automations?.enabled }, params: { ...s.automations?.params } };
    if (patch.enabled !== undefined) a.enabled![ruleId] = patch.enabled;
    for (const [k, v] of Object.entries(patch.settings ?? {})) a.params![`${ruleId}.${k}`] = v;
    s.automations = a;
  });
}

// ───────────── firing ─────────────

const ensure = (db: DbDraft) => {
  db.automationLog ??= {};
  db.outbox ??= {};
};

const logOf = (): AutomationLogEntry[] => Object.values(getDb().automationLog ?? {});

/**
 * Run `fn` inside the caller's transaction (or a new one); if it throws, undo only its writes.
 * Lets a failing rule log a failure without blocking (or rolling back) the user's save.
 */
function attempt(fn: () => void): unknown {
  return transact((db) => {
    const snap = isDraft(db) ? current(db) : db;
    try {
      fn();
      return undefined;
    } catch (e) {
      for (const k of Object.keys(snap) as (keyof DbDraft)[]) (db as Record<string, unknown>)[k] = snap[k];
      return e ?? new Error('failed');
    }
  });
}

function fireFor(rule: AutomationRule, plant: PlantCode, at: Date, input: FireInput): FireResult {
  const prior = logOf().filter((e) => e.plant === plant && e.key === input.key);
  if (prior.some((e) => e.status === 'DONE')) return 'skipped';
  const err = input.act ? attempt(input.act) : undefined;
  const failedBefore = prior.some((e) => e.status === 'FAILED');
  if (err && failedBefore) return 'failed'; // retried, still failing: don't flood the log
  transact((db) => {
    ensure(db);
    const entry: AutomationLogEntry = {
      id: newId('al'), plant, ruleId: rule.id, ruleTitle: rule.title, at: at.toISOString(), key: input.key,
      status: err ? 'FAILED' : 'DONE', message: input.message,
      subjectType: input.subjectType, subjectId: input.subjectId, subjectNo: input.subjectNo,
    };
    if (err) entry.error = err instanceof Error ? err.message : String(err);
    else if (input.notify) {
      entry.notify = input.notify.to;
      entry.link = input.notify.link;
      if (input.notify.outbox) {
        const msg: OutboxMessage = {
          id: newId('ob'), plant, ruleId: rule.id, logId: entry.id, at: entry.at, channel: 'WHATSAPP',
          to: input.notify.to, toName: rolePerson(input.notify.to), title: input.notify.title,
          body: input.notify.body ?? input.message, link: input.notify.link,
        };
        db.outbox[msg.id] = msg;
      }
    }
    for (const k of Object.keys(entry) as (keyof AutomationLogEntry)[]) if (entry[k] === undefined) delete entry[k];
    db.automationLog[entry.id] = entry;
  });
  return err ? 'failed' : 'fired';
}

function contextFor(rule: AutomationRule, plant: PlantCode, at: Date): RuleContext {
  return {
    now: at,
    plant,
    setting: (key) => ruleSetting(rule.id, key, plant),
    fire: (input) => fireFor(rule, plant, at, input),
  };
}

function stampRun(plant: PlantCode, ruleId: string, at: Date) {
  transact((db) => {
    const k = lastRunKey(plant);
    db.kv[k] = { ...(db.kv[k] as Record<string, string> | undefined), [ruleId]: at.toISOString() };
  });
}

/** A rule whose body throws (outside `fire`) is logged once per plant per day, never rethrown. */
function runGuarded(rule: AutomationRule, plant: PlantCode, at: Date, body: (ctx: RuleContext) => void) {
  const ctx = contextFor(rule, plant, at);
  const err = attempt(() => body(ctx));
  if (err) {
    ctx.fire({ key: `error:${rule.id}:${at.toISOString().slice(0, 10)}`, message: 'Rule failed', act: () => { throw err; } });
  }
}

export interface SweepResult {
  ran: number;
  fired: number;
  failed: number;
}

/** The idempotent time-based sweep for the active plant. Safe to call any number of times. */
export function run(at: Date = clockNow()): SweepResult {
  const plant = activePlant();
  const before = logOf().filter((e) => e.plant === plant);
  let ran = 0;
  for (const rule of listAutomationRules()) {
    if (rule.trigger.kind !== 'schedule' || !isRuleEnabled(rule.id, plant)) continue;
    const trig = rule.trigger;
    runGuarded(rule, plant, at, (ctx) => trig.run(ctx));
    stampRun(plant, rule.id, at);
    ran++;
  }
  const added = logOf().filter((e) => e.plant === plant && !before.some((b) => b.id === e.id));
  return { ran, fired: added.filter((e) => e.status === 'DONE').length, failed: added.filter((e) => e.status === 'FAILED').length };
}

// Event rules: subscribe once per registered rule; run inside the emitter's transaction.
onRuleRegistered((rule) => {
  const trig = rule.trigger;
  if (trig.kind !== 'event') return;
  on(trig.event, (payload) => {
    if (getAutomationRule(rule.id) !== rule) return; // unregistered (tests)
    const session = getSession();
    if (!session || !isRuleEnabled(rule.id, session.plant)) return;
    const at = clockNow();
    runGuarded(rule, session.plant, at, (ctx) => trig.run(ctx, payload));
    stampRun(session.plant, rule.id, at);
  });
});

// ───────────── reads ─────────────

export interface RuleView {
  id: string;
  title: string;
  description: string;
  trigger: 'schedule' | 'event';
  event?: string;
  describe?: string;
  enabled: boolean;
  settings: { key: string; label: string; unit?: string; min?: number; default: number; value: number }[];
  lastRunAt?: string;
  fireCount: number;
}

export function listRules(): RuleView[] {
  const plant = activePlant();
  const last = (getDb().kv[lastRunKey(plant)] as Record<string, string> | undefined) ?? {};
  const log = logOf().filter((e) => e.plant === plant && e.status === 'DONE');
  return listAutomationRules()
    .filter((r) => appliesTo(r, plant))
    .map((r) => ({
      id: r.id, title: r.title, description: r.description, trigger: r.trigger.kind,
      event: r.trigger.kind === 'event' ? String(r.trigger.event) : undefined,
      describe: r.trigger.kind === 'schedule' ? r.trigger.describe : undefined,
      enabled: isRuleEnabled(r.id, plant),
      settings: (r.settings ?? []).map((s) => ({ ...s, value: ruleSetting(r.id, s.key, plant) })),
      lastRunAt: last[r.id],
      fireCount: log.filter((e) => e.ruleId === r.id).length,
    }));
}

export interface LogFilter {
  ruleId?: string;
  status?: AutomationLogEntry['status'];
}

/** The active plant's automation log, newest first. */
export const listLog = (f: LogFilter = {}): AutomationLogEntry[] =>
  logOf()
    .filter((e) => e.plant === activePlant() && (!f.ruleId || e.ruleId === f.ruleId) && (!f.status || e.status === f.status))
    .sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id, undefined, { numeric: true }));

/** The active plant's outbox, newest first. */
export const listOutbox = (): OutboxMessage[] =>
  Object.values(getDb().outbox ?? {})
    .filter((m) => m.plant === activePlant())
    .sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id, undefined, { numeric: true }));

/** Bell alerts for the current role, newest first. */
export function listAlerts(): { items: AutomationLogEntry[]; unread: number } {
  const role = currentRole();
  const items = listLog({ status: 'DONE' }).filter((e) => e.notify === role);
  return { items, unread: items.filter((e) => !e.readAt).length };
}

export function markAlertsRead(at: Date = clockNow()): void {
  const ids = listAlerts().items.filter((e) => !e.readAt).map((e) => e.id);
  if (!ids.length) return;
  transact((db) => {
    for (const id of ids) db.automationLog[id].readAt = at.toISOString();
  });
}

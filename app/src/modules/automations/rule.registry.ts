/**
 * Automation rules are registered like approval types (ticket 16). A feature adds a
 * `register.*.ts` that calls `registerAutomationRule({...})`; the engine (service.ts)
 * owns switches, settings, the firing keys, the automation log, the outbox and bell alerts.
 */
import { createRegistry } from '@/lib/registry';
import type { DomainEvents } from '@/lib/events';
import type { PlantCode, RoleCode } from '@/types';

/** A plant setting a rule reads (threshold, time). Editable on the Automations page. */
export interface RuleSetting {
  key: string;
  label: string;
  unit?: string;
  default: number;
  min?: number;
}

/** What a firing does. Everything except `key` and `message` is optional. */
export interface FireInput {
  /** Rule + subject + period, e.g. `reminder:ap_12:4h`, `recurring:rent:2026-12`. A key acts once per plant. */
  key: string;
  /** What it did, in plain words, for the automation log. */
  message: string;
  subjectType?: string;
  subjectId?: string;
  subjectNo?: string;
  /** Writes to make. Runs in the firing's own rollback scope: if it throws, its writes are undone and a FAILED entry is logged. */
  act?: () => void;
  /** Bell alert for a role (and, with `outbox`, a mocked WhatsApp message to that role). */
  notify?: { to: RoleCode; title: string; body?: string; link?: string; outbox?: boolean };
}

export type FireResult = 'fired' | 'skipped' | 'failed';

export interface RuleContext {
  /** The sweep's clock (explicit in tests); `new Date()` for event rules. */
  now: Date;
  plant: PlantCode;
  /** The plant's current value for one of the rule's declared settings. */
  setting: (key: string) => number;
  /** Act once for `input.key`. Already-fired keys are skipped. */
  fire: (input: FireInput) => FireResult;
}

/** Time-based: called by every sweep `run(now)`. Must be idempotent through `fire` keys. */
export interface ScheduleTrigger {
  kind: 'schedule';
  /** Shown on the Automations page, e.g. "Daily at 08:00". */
  describe?: string;
  run: (ctx: RuleContext) => void;
}

/** Event-based: called inside the triggering transaction. Never blocks the save. Build with `onEvent`. */
export interface EventTrigger<E extends keyof DomainEvents = keyof DomainEvents> {
  kind: 'event';
  event: E;
  run(ctx: RuleContext, payload: DomainEvents[E]): void;
}

export type RuleTrigger = ScheduleTrigger | EventTrigger;

/** Typed event trigger: `trigger: onEvent('bill.created', (ctx, { billId }) => ...)`. */
export const onEvent = <E extends keyof DomainEvents>(event: E, run: (ctx: RuleContext, payload: DomainEvents[E]) => void): EventTrigger<E> =>
  ({ kind: 'event', event, run });

export interface AutomationRule {
  id: string;
  title: string;
  description: string;
  settings?: RuleSetting[];
  /** Default switch state for a plant that never touched it. Defaults to on. */
  defaultEnabled?: boolean;
  /** Plants the rule applies to. Omit = both. */
  plants?: PlantCode[];
  trigger: RuleTrigger;
}

const reg = createRegistry<AutomationRule>('automation rule');
const listeners: ((rule: AutomationRule) => void)[] = [];

export function registerAutomationRule(rule: AutomationRule): AutomationRule {
  reg.register(rule);
  for (const l of listeners) l(rule);
  return rule;
}
export const listAutomationRules = (): AutomationRule[] => reg.list();
export const getAutomationRule = (id: string): AutomationRule | undefined => reg.get(id);
/** Engine hook: notified for each rule registered (used to subscribe event rules). */
export function onRuleRegistered(l: (rule: AutomationRule) => void): void {
  listeners.push(l);
  for (const r of reg.list()) l(r);
}
/** Test-only. Event subscriptions of the rule are dropped too (they check the registry). */
export const __unregisterAutomationRule = (id: string) => reg.unregister(id);

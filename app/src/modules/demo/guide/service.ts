/**
 * S-B2 guided demo: progress lives in `db.kv['demo.guide']` (persisted with the store, cleared by "Reset demo data").
 * Steps tick themselves off from domain events while the guide is running (AC2), or when the presenter reaches a
 * "show" step's screen.
 */
import { on } from '@/lib/events';
import { getDb, transact } from '@/store/db';
import { getSession } from '@/store/session';
import { DEMO_STEPS, type DemoStep } from './steps';

export const GUIDE_KEY = 'demo.guide';

export interface GuideState {
  /** The guide is running (panel or pill visible). */
  active: boolean;
  /** Panel expanded (false = minimised pill). */
  open: boolean;
  /** Index into DEMO_STEPS. */
  current: number;
  /** Ids of ticked steps. */
  done: string[];
}

export interface GuideView extends GuideState {
  steps: DemoStep[];
  step: DemoStep;
  total: number;
  doneCount: number;
  /** Every step ticked. */
  finished: boolean;
}

const IDLE: GuideState = { active: false, open: false, current: 0, done: [] };

function read(): GuideState {
  const raw = getDb().kv[GUIDE_KEY] as Partial<GuideState> | undefined;
  return { ...IDLE, ...(raw ?? {}), done: [...(raw?.done ?? [])] };
}

function write(patch: Partial<GuideState>): GuideView {
  const next = { ...read(), ...patch };
  const cur = read();
  const same = cur.active === next.active && cur.open === next.open && cur.current === next.current && cur.done.join() === next.done.join();
  if (!same || getDb().kv[GUIDE_KEY] === undefined) transact((db) => { db.kv[GUIDE_KEY] = next; });
  return guideState();
}

const clampIndex = (i: number) => Math.max(0, Math.min(DEMO_STEPS.length - 1, Math.floor(i)));

export function guideState(): GuideView {
  const s = read();
  const current = clampIndex(s.current);
  const done = DEMO_STEPS.filter((x) => s.done.includes(x.id)).map((x) => x.id);
  return { ...s, current, done, steps: DEMO_STEPS, step: DEMO_STEPS[current], total: DEMO_STEPS.length, doneCount: done.length, finished: done.length === DEMO_STEPS.length };
}

/** Start (or resume) the guide with the panel open. Progress is kept. */
export const startGuide = (): GuideView => write({ active: true, open: true });
/** Hide the guide; progress is kept for the next start. */
export const exitGuide = (): GuideView => write({ active: false, open: false });
export const setGuideOpen = (open: boolean): GuideView => write({ open });
/** Start over from step 1. */
export const restartGuide = (): GuideView => write({ active: true, open: true, current: 0, done: [] });

export function selectStep(index: number): GuideView {
  return write({ active: true, current: clampIndex(index) });
}

export function markStep(id: string, done = true): GuideView {
  const s = read();
  if (!DEMO_STEPS.some((x) => x.id === id)) return guideState();
  const set = new Set(s.done);
  if (done) set.add(id);
  else set.delete(id);
  return write({ done: [...set] });
}

/** Move to the next step (ticking the current one). */
export function nextStep(): GuideView {
  const s = guideState();
  markStep(s.step.id, true);
  return selectStep(Math.min(s.current + 1, DEMO_STEPS.length - 1));
}

/**
 * The presenter is on `pathname`: tick the current step if it is a "show" step for this screen, role and plant.
 * Returns true when it ticked.
 */
export function visited(pathname: string): boolean {
  const s = guideState();
  if (!s.active) return false;
  const st = s.step;
  const sess = getSession();
  if (st.tick.kind !== 'visit' || s.done.includes(st.id) || !sess) return false;
  if (sess.role !== st.role || sess.plant !== st.plant || !st.tick.path.test(pathname)) return false;
  markStep(st.id, true);
  return true;
}

/** Wire the event ticks (AC2). Runs inside the emitter's transaction; does nothing unless the guide is running. */
export function installGuideTicks(): () => void {
  const offs = DEMO_STEPS.flatMap((st) => {
    const t = st.tick;
    if (t.kind !== 'event') return [];
    return [on(t.event, (payload) => {
      const g = getDb().kv[GUIDE_KEY] as GuideState | undefined;
      if (!g?.active || g.done?.includes(st.id)) return;
      if (t.when && !t.when(payload as Record<string, unknown>, getDb())) return;
      markStep(st.id, true);
    })];
  });
  return () => offs.forEach((off) => off());
}

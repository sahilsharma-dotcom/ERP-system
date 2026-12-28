import { useEffect, useLayoutEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Check, ChevronDown, Compass, MonitorSmartphone, Navigation, RotateCcw, Sparkles, UserRound, X } from 'lucide-react';
import { api, useApi, useDataMode, useSession } from '@/api';
import { roleName } from '@/app/roles';
import { theme } from '@/theme/theme.config';
import { useIsMobile } from '@/layouts/useIsMobile';
import { cn } from '@/lib/utils';
import type { GuideView } from './service';
import type { DemoStep } from './steps';

/** URL flag: `?guide=1` (or `start`) starts the guide, `?guide=0` (or `exit`) closes it. */
export const GUIDE_PARAM = 'guide';

function useGuide() {
  return useApi(() => api.demo.guide.state(), []);
}

/** Switch plant + role like the presenter would, then open the step's screen. */
function useGoTo() {
  const nav = useNavigate();
  return async (g: GuideView, index: number, opts: { minimise?: boolean } = {}) => {
    const st = g.steps[index];
    await api.demo.guide.select(index);
    const s = api.session.get();
    if (s?.plant !== st.plant) api.session.switchPlant(st.plant);
    if (api.session.get()?.role !== st.role) api.session.switchRole(st.role);
    if (opts.minimise) await api.demo.guide.setOpen(false);
    nav(st.route);
  };
}

const onStepScreen = (st: DemoStep, pathname: string, plant?: string, role?: string) =>
  plant === st.plant && role === st.role && (st.tick.kind === 'visit' ? st.tick.path.test(pathname) || pathname === st.route : pathname === st.route);

// ───────────────────────────── Spotlight ─────────────────────────────

function Spotlight({ selectors, enabled }: { selectors: string[]; enabled: boolean }) {
  const [rect, setRect] = useState<DOMRect | null>(null);
  const key = selectors.join('|');
  useLayoutEffect(() => {
    if (!enabled) {
      setRect(null);
      return;
    }
    let raf = 0;
    const measure = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = key.split('|').map((s) => document.querySelector(s)).find((e): e is Element => !!e && (e as HTMLElement).offsetParent !== null);
        const r = el?.getBoundingClientRect();
        setRect((prev) => {
          if (!r || r.width === 0) return null;
          if (prev && Math.abs(prev.x - r.x) < 1 && Math.abs(prev.y - r.y) < 1 && Math.abs(prev.width - r.width) < 1 && Math.abs(prev.height - r.height) < 1) return prev;
          return r;
        });
      });
    };
    measure();
    const t = window.setInterval(measure, 400);
    window.addEventListener('scroll', measure, true);
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(t);
      window.removeEventListener('scroll', measure, true);
      window.removeEventListener('resize', measure);
    };
  }, [key, enabled]);
  if (!rect) return null;
  const pad = 8;
  const h = Math.min(rect.height + pad * 2, window.innerHeight * 0.7);
  return (
    <div aria-hidden data-testid="demo-spotlight" className="pointer-events-none fixed z-[45] rounded-[22px] transition-all duration-500 ease-out"
      style={{
        left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: h,
        boxShadow: '0 0 0 9999px rgb(11 18 32 / 0.07), 0 0 0 2px rgb(var(--primary-rgb) / 0.85), 0 0 28px 6px rgb(var(--primary-rgb) / 0.28)',
      }}>
      <span className="absolute -right-1.5 -top-1.5 size-3.5 rounded-full bg-accent ring-4 ring-accent/25 animate-pulse-dot" />
    </div>
  );
}

// ───────────────────────────── Pieces ─────────────────────────────

function ProgressRing({ done, total, size = 30 }: { done: number; total: number; size?: number }) {
  const r = (size - 5) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity={0.15} strokeWidth={3.5} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="url(#demo-ring)" strokeLinecap="round" strokeWidth={3.5}
        strokeDasharray={c} strokeDashoffset={c * (1 - done / total)} className="transition-[stroke-dashoffset] duration-700" />
      <defs>
        <linearGradient id="demo-ring" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="var(--primary)" />
          <stop offset="100%" stopColor="var(--accent)" />
        </linearGradient>
      </defs>
    </svg>
  );
}

function Segments({ g }: { g: GuideView }) {
  return (
    <div className="flex gap-1" role="progressbar" aria-label="Demo progress" aria-valuemin={0} aria-valuemax={g.total} aria-valuenow={g.doneCount}>
      {g.steps.map((s, i) => {
        const done = g.done.includes(s.id);
        return (
          <span key={s.id} className={cn('h-1.5 flex-1 rounded-full transition-all duration-500',
            done ? 'brand-gradient' : i === g.current ? 'bg-accent/70 animate-pulse' : 'bg-ink/[0.08]')} />
        );
      })}
    </div>
  );
}

function ActorChips({ st }: { st: DemoStep }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2.5 py-1 text-[11.5px] font-semibold text-brand-strong"><UserRound className="size-3.5" />{roleName(st.role)}</span>
      <span className="inline-flex items-center gap-1 rounded-full bg-ink/[0.05] px-2.5 py-1 text-[11.5px] font-semibold text-ink-2">{theme.plants[st.plant].shortName}</span>
      {st.mobile && <span className="inline-flex items-center gap-1 rounded-full bg-violet-soft px-2.5 py-1 text-[11.5px] font-semibold text-violet"><MonitorSmartphone className="size-3.5" />Phone view</span>}
    </div>
  );
}

// ───────────────────────────── The guide ─────────────────────────────

export function DemoGuide() {
  const { data: g } = useGuide();
  const session = useSession();
  const dataMode = useDataMode();
  const loc = useLocation();
  const nav = useNavigate();
  const mobile = useIsMobile();
  const goTo = useGoTo();
  // On phones the guide starts as a pill so it never covers the page; it expands only when tapped.
  const [mobileExpanded, setMobileExpanded] = useState(false);

  // URL flag (?guide=1 / ?guide=0), then drop it from the address bar.
  useEffect(() => {
    const qs = new URLSearchParams(loc.search);
    const flag = qs.get(GUIDE_PARAM);
    if (flag === null) return;
    qs.delete(GUIDE_PARAM);
    const rest = qs.toString();
    void (['0', 'exit', 'off', 'false'].includes(flag) ? api.demo.guide.exit() : api.demo.guide.start());
    nav({ pathname: loc.pathname, search: rest ? `?${rest}` : '' }, { replace: true });
  }, [loc.search, loc.pathname, nav]);

  const needsVisit = !!g?.active && g.step.tick.kind === 'visit' && !g.done.includes(g.step.id) ? g.step.id : '';
  // "Show" steps tick when the presenter reaches the screen as the right role and plant.
  useEffect(() => {
    if (needsVisit) void api.demo.guide.visited(loc.pathname);
  }, [needsVisit, loc.pathname, session?.role, session?.plant]);

  // The guide walks through seeded demo records, so it is off on a fresh start.
  if (!g || !session || dataMode === 'fresh') return null;

  if (!g.active) {
    if (mobile) return null;
    return (
      <button type="button" data-testid="demo-guide-launcher" onClick={() => void api.demo.guide.start()}
        className="glass fixed bottom-5 right-5 z-40 hidden items-center gap-2 rounded-full border border-white/70 py-1.5 pl-1.5 pr-3.5 text-[13px] font-semibold text-ink-2 shadow-[var(--shadow-lift)] transition hover:-translate-y-0.5 hover:text-ink hover:shadow-[var(--shadow-pop)] md:flex">
        <span className="grid size-7 place-items-center rounded-full brand-gradient text-white shadow-[var(--shadow-brand)]"><Compass className="size-4" /></span>
        Demo guide
      </button>
    );
  }

  const st = g.step;
  const stepDone = g.done.includes(st.id);
  const here = onStepScreen(st, loc.pathname, session.plant, session.role);
  const spotlight = <Spotlight selectors={st.spotlight} enabled={here && !stepDone} />;

  if (!g.open || (mobile && !mobileExpanded)) {
    return (
      <>
        {spotlight}
        <button type="button" data-testid="demo-guide-pill" onClick={() => { setMobileExpanded(true); void api.demo.guide.setOpen(true); }} aria-label={`Open the demo guide: step ${st.n} of ${g.total}`}
          className={cn('glass fixed z-50 flex max-w-[320px] items-center gap-2.5 rounded-full border border-white/70 py-1.5 pl-1.5 pr-4 text-left shadow-[var(--shadow-pop)] transition hover:-translate-y-0.5 animate-pop',
            mobile ? 'bottom-[calc(84px+env(safe-area-inset-bottom))] right-3' : 'bottom-5 right-5')}>
          <span className="relative grid place-items-center text-brand">
            <ProgressRing done={g.doneCount} total={g.total} size={34} />
            <span className="num absolute text-[11px] font-extrabold text-ink">{st.n}</span>
          </span>
          <span className="min-w-0">
            <span className="eyebrow block !text-[10px] text-brand">Demo · step {st.n} of {g.total}</span>
            <span className="block truncate text-[13px] font-semibold text-ink">{st.title}</span>
          </span>
        </button>
      </>
    );
  }

  return (
    <>
      {spotlight}
      <section role="dialog" aria-modal="false" aria-label="Demo guide" data-testid="demo-guide"
        className={cn('glass fixed z-50 flex flex-col overflow-hidden rounded-[26px] border border-white/70 shadow-[var(--shadow-pop)] animate-pop',
          mobile ? 'inset-x-3 bottom-[calc(84px+env(safe-area-inset-bottom))] max-h-[70dvh]' : 'bottom-5 right-5 max-h-[calc(100dvh-108px)] w-[392px]')}>
        <div className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-full bg-brand-tint blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-10 size-48 rounded-full blur-3xl" style={{ background: 'rgb(var(--accent-rgb) / .12)' }} />

        <header className="relative flex items-center gap-3 px-5 pb-3 pt-4">
          <span className="grid size-9 place-items-center rounded-2xl brand-gradient text-white shadow-[var(--shadow-brand)]"><Sparkles className="size-[18px]" /></span>
          <div className="min-w-0 flex-1">
            <div className="eyebrow !text-brand">Guided demo</div>
            <div className="num font-display text-[15px] font-extrabold text-ink">Step {st.n} of {g.total} <span className="font-semibold text-muted">· {g.doneCount} done</span></div>
          </div>
          <button type="button" onClick={() => { setMobileExpanded(false); void api.demo.guide.setOpen(false); }} aria-label="Minimise demo guide" className="grid size-8 place-items-center rounded-xl text-muted transition hover:bg-ink/[0.06] hover:text-ink"><ChevronDown className="size-4" /></button>
          <button type="button" onClick={() => void api.demo.guide.exit()} aria-label="Close demo guide" className="grid size-8 place-items-center rounded-xl text-muted transition hover:bg-ink/[0.06] hover:text-ink"><X className="size-4" /></button>
        </header>
        <div className="relative px-5 pb-4"><Segments g={g} /></div>

        <div className="relative min-h-0 flex-1 overflow-y-auto px-5 pb-4 scrollbar-thin">
          <article key={st.id} data-testid="demo-current" className="animate-enter rounded-2xl border border-line/80 bg-surface/85 p-4 shadow-[var(--shadow-card)]">
            <div className="flex items-start gap-3">
              <span className={cn('num grid size-10 shrink-0 place-items-center rounded-2xl font-display text-[17px] font-extrabold', stepDone ? 'bg-ok text-white' : 'brand-gradient text-white shadow-[var(--shadow-brand)]')}>
                {stepDone ? <Check className="size-5" /> : st.n}
              </span>
              <div className="min-w-0 flex-1 space-y-2">
                <h2 className="font-display text-[16px] font-extrabold leading-snug text-ink">{st.title}</h2>
                <ActorChips st={st} />
              </div>
            </div>
            <p className="mt-3 border-l-2 border-accent/70 pl-3 text-[13px] italic leading-relaxed text-ink-2">“{st.say}”</p>
            <ol className="mt-3 space-y-1.5">
              {st.todo.map((t, i) => (
                <li key={t} className="flex gap-2 text-[12.5px] leading-snug text-ink-2">
                  <span className={cn('num mt-px grid size-[18px] shrink-0 place-items-center rounded-full text-[10px] font-bold', stepDone ? 'bg-ok-soft text-ok' : 'bg-ink/[0.06] text-muted')}>{stepDone ? <Check className="size-3" /> : i + 1}</span>
                  <span>{t}</span>
                </li>
              ))}
            </ol>
            {stepDone ? (
              <div className="mt-4 flex items-center gap-2">
                <div className="flex flex-1 items-center gap-2 rounded-xl bg-ok-soft px-3 py-2 text-[12.5px] font-semibold text-ok"><Check className="size-4" /> Done{g.finished ? ' · demo complete' : ''}</div>
                {g.current < g.total - 1 && (
                  <button type="button" onClick={() => void goTo(g, g.current + 1, { minimise: mobile })} className="inline-flex h-9 items-center gap-1.5 rounded-xl brand-gradient px-3.5 text-[13px] font-semibold text-white shadow-[var(--shadow-brand)] transition hover:brightness-105">
                    Next step <ArrowRight className="size-4" />
                  </button>
                )}
              </div>
            ) : (
              <div className="mt-4 flex items-center gap-2">
                {here ? (
                  <div className="flex flex-1 items-center gap-2 rounded-xl bg-brand-soft px-3 py-2 text-[12.5px] font-semibold text-brand-strong"><Navigation className="size-4" /> You are here: follow the highlight</div>
                ) : (
                  <button type="button" onClick={() => void goTo(g, g.current, { minimise: mobile })} className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl brand-gradient px-3.5 text-[13px] font-semibold text-white shadow-[var(--shadow-brand)] transition hover:brightness-105">
                    Take me there <ArrowRight className="size-4" />
                  </button>
                )}
                <button type="button" onClick={() => void api.demo.guide.mark(st.id, true)} className="h-9 rounded-xl border border-line-strong bg-surface px-3 text-[12.5px] font-semibold text-ink-2 transition hover:bg-canvas hover:text-ink">Mark done</button>
              </div>
            )}
          </article>

          <div className="eyebrow mb-2 mt-5">The script</div>
          <ol aria-label="Demo script steps" className="space-y-1">
            {g.steps.map((s, i) => {
              const done = g.done.includes(s.id);
              const cur = i === g.current;
              return (
                <li key={s.id} data-testid="demo-step" data-done={done ? 'true' : 'false'} data-current={cur ? 'true' : 'false'}>
                  <button type="button" onClick={() => void goTo(g, i, { minimise: mobile })} aria-current={cur ? 'step' : undefined}
                    className={cn('group flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition', cur ? 'bg-brand-soft ring-1 ring-brand-line' : 'hover:bg-ink/[0.04]')}>
                    <span className={cn('num grid size-7 shrink-0 place-items-center rounded-full text-[12px] font-bold transition',
                      done ? 'bg-ok text-white' : cur ? 'brand-gradient text-white shadow-[var(--shadow-brand)]' : 'bg-ink/[0.06] text-muted group-hover:text-ink')}>
                      {done ? <Check className="size-3.5" /> : s.n}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cn('block truncate text-[13px] font-semibold', done && !cur ? 'text-muted line-through decoration-ok/40' : 'text-ink')}>{s.title}</span>
                      <span className="block truncate text-[11.5px] text-muted">{roleName(s.role)} · {theme.plants[s.plant].shortName}</span>
                    </span>
                    <ArrowRight className={cn('size-4 shrink-0 text-faint transition', cur ? 'text-brand' : 'opacity-0 group-hover:opacity-100')} />
                  </button>
                </li>
              );
            })}
          </ol>
        </div>

        <footer className="relative flex items-center justify-between border-t border-line/70 bg-surface/50 px-5 py-2.5">
          <span className="flex items-center gap-2 text-[11.5px] text-muted"><span className="text-brand"><ProgressRing done={g.doneCount} total={g.total} size={18} /></span>{Math.round((g.doneCount / g.total) * 100)}% of the script</span>
          <button type="button" onClick={() => void api.demo.guide.restart()} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[12px] font-semibold text-muted transition hover:bg-ink/[0.05] hover:text-ink"><RotateCcw className="size-3.5" /> Start over</button>
        </footer>
      </section>
    </>
  );
}

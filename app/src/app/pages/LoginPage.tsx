import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Database, Factory, Recycle, Package, ShieldCheck, Gauge, Sparkles, Truck } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { api, useDataMode } from '@/api';
import { theme } from '@/theme/theme.config';
import { cn } from '@/lib/utils';
import type { DataMode } from '@/data/fixtures';
import type { PlantCode } from '@/types';

const FLOW: Record<PlantCode, string[]> = {
  PLX: ['Scrap bales', 'Sorting', 'Hot wash', 'Flakes', 'rPSF fibre'],
  PLM: ['Granules', 'Tape line', 'Looms', 'Printing', 'Bags'],
};

function PlantCard({ plant, onPick }: { plant: PlantCode; onPick: (p: PlantCode) => void }) {
  const p = theme.plants[plant];
  const Icon = plant === 'PLX' ? Recycle : Package;
  const label = `${p.shortName} — ${p.tagline}`;
  return (
    <button type="button" aria-label={label} onClick={() => onPick(plant)}
      className="group relative w-full overflow-hidden rounded-2xl border border-line bg-surface p-5 text-left shadow-[var(--shadow-card)] transition-all duration-300 hover:-translate-y-0.5 hover:border-brand-line hover:shadow-[var(--shadow-lift)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/20">
      <div className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-brand-tint opacity-0 blur-2xl transition-opacity duration-500 group-hover:opacity-100" />
      <div className="relative flex items-start gap-4">
        <div className={`grid size-12 shrink-0 place-items-center rounded-xl ${plant === 'PLX' ? 'bg-brand-soft text-brand' : 'bg-accent/15 text-accent'}`}>
          <Icon className="size-6" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="eyebrow mb-0.5">{plant === 'PLX' ? 'Plant A' : 'Plant B'}</div>
          <div className="font-display text-[18px] font-bold leading-snug text-ink">{p.shortName}</div>
          <div className="text-[13.5px] text-muted">{p.tagline}</div>
          <div className="mt-3 flex flex-wrap items-center gap-1 text-[11.5px] font-medium text-ink-2">
            {FLOW[plant].map((s, i) => (
              <span key={s} className="flex items-center gap-1">
                {i > 0 && <span className="text-faint">→</span>}
                <span className="rounded-md bg-canvas px-1.5 py-0.5">{s}</span>
              </span>
            ))}
          </div>
        </div>
        <ArrowRight className="mt-1 size-5 shrink-0 text-faint transition-all duration-300 group-hover:translate-x-1 group-hover:text-brand" />
      </div>
    </button>
  );
}

const MODES: { value: DataMode; label: string; hint: string; icon: typeof Database }[] = [
  { value: 'demo', label: 'Demo data', hint: '30 days of seeded history', icon: Database },
  { value: 'fresh', label: 'Fresh start', hint: 'Masters only, empty zones', icon: Sparkles },
];

/** Demo data vs fresh start. Applied when a plant is picked; only a change of mode clears data. */
function DataModePicker({ value, current, onChange }: { value: DataMode; current: DataMode; onChange: (m: DataMode) => void }) {
  return (
    <div className="mt-6">
      <div id="data-mode-label" className="eyebrow mb-2">Data</div>
      <div role="radiogroup" aria-labelledby="data-mode-label" className="grid grid-cols-2 gap-1 rounded-xl bg-canvas p-1 ring-1 ring-line">
        {MODES.map(({ value: v, label, hint, icon: I }) => (
          <label key={v}
            className={cn('flex cursor-pointer items-start gap-2 rounded-lg px-3 py-2 transition focus-within:ring-4 focus-within:ring-brand/15',
              value === v ? 'bg-surface shadow-[var(--shadow-card)] ring-1 ring-brand-line' : 'hover:bg-surface/60')}>
            <input type="radio" name="data-mode" value={v} checked={value === v} onChange={() => onChange(v)} className="sr-only" aria-label={label} />
            <I className={cn('mt-0.5 size-4 shrink-0', value === v ? 'text-brand' : 'text-muted')} />
            <span className="min-w-0">
              <span className="block text-[13.5px] font-semibold text-ink">{label}</span>
              <span className="block text-[11.5px] text-muted">{hint}</span>
            </span>
          </label>
        ))}
      </div>
      {value !== current && (
        <p className="mt-2 text-[12px] font-medium text-warn">
          {value === 'fresh'
            ? 'Picking a plant clears the demo history and anything saved in this browser.'
            : 'Picking a plant deletes your entries and loads the demo plant.'}
        </p>
      )}
    </div>
  );
}

export function LoginPage() {
  const nav = useNavigate();
  const current = useDataMode();
  const [mode, setMode] = useState<DataMode>(current);
  const pick = (plant: PlantCode) => {
    if (mode !== current) api.session.loadData(mode);
    api.session.login(plant, 'PH');
    nav('/dashboard', { replace: true });
  };
  return (
    <div data-testid="page-login" className="flex min-h-dvh bg-canvas">
      {/* Brand panel */}
      <aside className="relative hidden w-[46%] max-w-[640px] overflow-hidden brand-gradient p-12 text-white lg:flex lg:flex-col">
        <div className="pointer-events-none absolute inset-0 opacity-[.18] grid-dots" />
        <div className="pointer-events-none absolute -left-24 top-1/3 size-96 rounded-full bg-white/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 right-0 size-[28rem] rounded-full blur-3xl" style={{ background: 'rgb(var(--accent-rgb) / .28)' }} />
        <div className="relative font-display text-[17px] font-bold tracking-tight">{theme.groupName}</div>
        <div className="relative mt-auto">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-[12px] font-semibold backdrop-blur">
            <span className="size-1.5 animate-pulse rounded-full bg-[var(--accent)]" /> Live plant operations
          </div>
          <h1 className="font-display text-[40px] font-extrabold leading-[1.08] tracking-tight">
            From scrap truck<br />to tax invoice,<br /><span className="text-white/70">in one place.</span>
          </h1>
          <p className="mt-4 max-w-sm text-[15px] text-white/75">Gate, weighbridge, purchase, production yield, quality, stock and dispatch for both plants in Kashipur.</p>
          <div className="mt-8 grid max-w-md grid-cols-3 gap-3">
            {[{ i: Truck, t: 'Gate to GRN' }, { i: Gauge, t: 'Live yield' }, { i: ShieldCheck, t: 'Approvals' }].map(({ i: I, t }) => (
              <div key={t} className="rounded-xl bg-white/10 p-3 backdrop-blur-sm ring-1 ring-white/15">
                <I className="mb-2 size-5 text-white/90" />
                <div className="text-[12.5px] font-semibold">{t}</div>
              </div>
            ))}
          </div>
        </div>
      </aside>

      {/* Picker */}
      <main className="app-backdrop relative flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-md animate-enter">
          <div className="mb-8"><BrandLogo size={40} withWordmark sub={theme.groupName} /></div>
          <div className="eyebrow mb-2 flex items-center gap-1.5 text-brand"><Factory className="size-3.5" /> Choose your plant</div>
          <h2 className="font-display text-[28px] font-bold leading-tight">Welcome back</h2>
          <p className="mt-1.5 text-[14.5px] text-muted">Pick a plant to sign in as Plant Head. You can switch role and plant any time from the top bar.</p>
          <div className="mt-7 space-y-3.5">
            <PlantCard plant="PLX" onPick={pick} />
            <PlantCard plant="PLM" onPick={pick} />
          </div>
          <DataModePicker value={mode} current={current} onChange={setMode} />
          <p className="mt-8 text-center text-[12px] text-faint">Prototype · data is stored in this browser only</p>
        </div>
      </main>
    </div>
  );
}

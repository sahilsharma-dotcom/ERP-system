import { cn } from '@/lib/utils';
import { theme } from '@/theme/theme.config';

/**
 * Client logo (S-B1). Until the client supplies one (Open Question #1) a neutral
 * monogram renders — never a broken image.
 */
export function BrandLogo({ size = 36, src = theme.logo, className, withWordmark, sub }: { size?: number; src?: string | null; className?: string; withWordmark?: boolean; sub?: string }) {
  const mark = src ? (
    <img data-testid="brand-logo" src={src} alt={`${theme.groupName} logo`} width={size} height={size} className="shrink-0 object-contain" />
  ) : (
    <span data-testid="brand-logo" data-placeholder="true" role="img" aria-label={`${theme.groupName} mark`}
      className="relative grid shrink-0 place-items-center overflow-hidden rounded-[30%] brand-gradient text-white shadow-[var(--shadow-brand)]"
      style={{ width: size, height: size }}>
      <svg viewBox="0 0 32 32" width={size * 0.62} height={size * 0.62} fill="none" aria-hidden>
        <path d="M10 25V8.5h7.2a5.6 5.6 0 0 1 0 11.2H13" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M21.5 23.5a9.5 9.5 0 0 1-13.9-2.6" stroke="currentColor" strokeOpacity=".55" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="23.6" cy="22" r="2.2" fill="var(--accent)" />
      </svg>
    </span>
  );
  if (!withWordmark) return <span className={cn('inline-flex', className)}>{mark}</span>;
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      {mark}
      <span className="flex flex-col leading-tight">
        <span className="font-display text-[15px] font-bold tracking-tight text-ink">Pashupati<span className="text-brand"> ERP</span></span>
        {sub && <span className="text-[11.5px] font-medium text-muted">{sub}</span>}
      </span>
    </span>
  );
}

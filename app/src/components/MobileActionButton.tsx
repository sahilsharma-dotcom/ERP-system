import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Big thumb-friendly action (56px tall, ≥44px touch target) for gate / shift-floor screens. */
export function MobileActionButton({ label, icon, sublabel, tone = 'primary', className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; icon?: ReactNode; sublabel?: string; tone?: 'primary' | 'secondary' | 'success' | 'danger' }) {
  const tones = {
    primary: 'brand-gradient text-white shadow-[var(--shadow-brand)]',
    secondary: 'bg-surface text-ink border border-line-strong shadow-[var(--shadow-card)]',
    success: 'bg-ok text-white shadow-[0_8px_20px_-8px_rgb(14_159_110/0.7)]',
    danger: 'bg-bad text-white shadow-[0_8px_20px_-8px_rgb(229_72_77/0.7)]',
  };
  return (
    <button type="button" aria-label={label} data-touch-target="56"
      className={cn('flex min-h-14 w-full items-center justify-center gap-3 rounded-2xl px-5 text-[16px] font-semibold transition-all active:scale-[0.98] disabled:opacity-50 [&_svg]:size-5', tones[tone], className)} {...p}>
      {icon}
      <span className="flex flex-col items-start leading-tight">
        <span>{label}</span>
        {sublabel && <span className="text-[12px] font-medium opacity-80">{sublabel}</span>}
      </span>
    </button>
  );
}

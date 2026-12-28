import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium transition-all duration-150 select-none disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98] [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'brand-gradient text-white shadow-[var(--shadow-brand)] hover:brightness-[1.06]',
        secondary: 'bg-surface text-ink-2 border border-line-strong shadow-[var(--shadow-card)] hover:bg-canvas hover:text-ink',
        ghost: 'text-ink-2 hover:bg-ink/[0.05] hover:text-ink',
        soft: 'bg-brand-soft text-brand-strong hover:bg-brand-tint',
        danger: 'bg-bad text-white shadow-[0_6px_16px_-6px_rgb(229_72_77/0.6)] hover:brightness-105',
        'danger-soft': 'bg-bad-soft text-bad hover:bg-bad/15',
        success: 'bg-ok text-white shadow-[0_6px_16px_-6px_rgb(14_159_110/0.6)] hover:brightness-105',
        warning: 'bg-warn text-white hover:brightness-105',
        link: 'text-brand underline-offset-4 hover:underline px-0 h-auto',
      },
      size: {
        sm: 'h-8 rounded-lg px-3 text-[13px]',
        md: 'h-10 rounded-xl px-4 text-sm',
        lg: 'h-12 rounded-xl px-5 text-[15px]',
        xl: 'h-14 rounded-2xl px-6 text-base [&_svg]:size-5',
        icon: 'size-9 rounded-xl',
        'icon-sm': 'size-8 rounded-lg',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild, loading, disabled, children, type, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp ref={ref} type={asChild ? undefined : (type ?? 'button')} className={cn(buttonVariants({ variant, size }), className)} disabled={disabled || loading} {...props}>
        {asChild ? children : (<>{loading && <Loader2 className="animate-spin" />}{children}</>)}
      </Comp>
    );
  },
);
Button.displayName = 'Button';

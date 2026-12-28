import { forwardRef, type InputHTMLAttributes, type TextareaHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

export const inputClass =
  'w-full rounded-xl border border-line-strong bg-surface px-3.5 text-[14px] text-ink shadow-[inset_0_1px_0_rgb(16_24_40/0.02)] placeholder:text-faint transition-[border,box-shadow] outline-none focus:border-brand focus:ring-4 focus:ring-brand/12 disabled:bg-canvas disabled:text-muted read-only:bg-canvas/60 aria-[invalid=true]:border-bad aria-[invalid=true]:focus:ring-bad/12';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  leading?: ReactNode;
  trailing?: ReactNode;
  inputSize?: 'md' | 'lg';
}

export const Input = forwardRef<HTMLInputElement, InputProps>(({ className, leading, trailing, inputSize = 'md', ...props }, ref) => {
  const h = inputSize === 'lg' ? 'h-12 text-[15px]' : 'h-10';
  if (!leading && !trailing) return <input ref={ref} className={cn(inputClass, h, className)} {...props} />;
  return (
    <div className="relative">
      {leading && <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-faint [&_svg]:size-4">{leading}</span>}
      <input ref={ref} className={cn(inputClass, h, leading && 'pl-9', trailing && 'pr-12', className)} {...props} />
      {trailing && <span className="absolute inset-y-0 right-3 flex items-center text-[13px] text-muted">{trailing}</span>}
    </div>
  );
});
Input.displayName = 'Input';

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...props }, ref) => (
  <textarea ref={ref} className={cn(inputClass, 'min-h-20 py-2.5', className)} {...props} />
));
Textarea.displayName = 'Textarea';

export const Label = ({ className, ...p }: React.LabelHTMLAttributes<HTMLLabelElement>) => (
  <label className={cn('text-[13px] font-medium text-ink-2', className)} {...p} />
);

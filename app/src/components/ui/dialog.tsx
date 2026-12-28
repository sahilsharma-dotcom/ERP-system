import type { ReactNode } from 'react';
import * as D from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

export function DialogContent({ title, description, children, className, footer, size = 'md', side }: {
  title: ReactNode; description?: ReactNode; children?: ReactNode; className?: string; footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl'; side?: 'right' | 'bottom';
}) {
  const w = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' }[size];
  const pos = side === 'right'
    ? 'right-0 top-0 h-full w-full max-w-xl rounded-l-2xl'
    : side === 'bottom'
      ? 'bottom-0 left-0 w-full rounded-t-3xl max-h-[88vh]'
      : `left-1/2 top-1/2 w-[calc(100%-2rem)] ${w} -translate-x-1/2 -translate-y-1/2 rounded-2xl max-h-[90vh]`;
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-50 bg-ink/30 backdrop-blur-[2px] animate-enter" />
      <D.Content className={cn('fixed z-50 flex flex-col bg-surface shadow-[var(--shadow-pop)] animate-pop focus:outline-none', pos, className)} aria-describedby={description ? undefined : undefined}>
        <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
          <div>
            <D.Title className="font-display text-lg font-semibold text-ink">{title}</D.Title>
            {description ? <D.Description className="mt-0.5 text-[13px] text-muted">{description}</D.Description> : <D.Description className="sr-only">{typeof title === 'string' ? title : 'Dialog'}</D.Description>}
          </div>
          <D.Close className="grid size-8 place-items-center rounded-lg text-muted hover:bg-canvas hover:text-ink" aria-label="Close"><X className="size-4" /></D.Close>
        </div>
        <div className="scrollbar-thin flex-1 overflow-auto px-6 py-5">{children}</div>
        {footer && <div className="flex items-center justify-end gap-2 border-t border-line bg-canvas/50 px-6 py-3.5">{footer}</div>}
      </D.Content>
    </D.Portal>
  );
}

import type { ReactNode } from 'react';
import { Inbox } from 'lucide-react';
import { cn } from '@/lib/utils';

export function EmptyState({ message, title, icon, action, className }: { message: ReactNode; title?: ReactNode; icon?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div data-testid="empty-state" className={cn('flex flex-col items-center justify-center gap-3 px-6 py-12 text-center', className)}>
      <div className="relative grid size-14 place-items-center rounded-2xl bg-gradient-to-b from-brand-soft to-surface text-brand ring-1 ring-brand-line/60 [&_svg]:size-6">
        {icon ?? <Inbox />}
      </div>
      {title && <h4 className="text-[15px] font-semibold">{title}</h4>}
      <p className="max-w-sm text-[13.5px] text-muted">{message}</p>
      {action}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-2 rounded-xl border border-bad/20 bg-bad-soft/60 px-6 py-8 text-center">
      <p className="text-[14px] font-medium text-bad">Something went wrong</p>
      <p className="text-[13px] text-ink-2">{message}</p>
      {onRetry && <button className="text-[13px] font-semibold text-brand hover:underline" onClick={onRetry}>Try again</button>}
    </div>
  );
}

import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { useApi } from '@/api';
import { cn } from '@/lib/utils';
import { approvalsUiApi } from './api';

/**
 * Live pending-approvals bell (S-90 AC1). Re-fetches on every store change, so it
 * decrements as soon as an item is decided (TC-S90-14). Usable by the app shell's top bar.
 */
export function ApprovalsBell({ className }: { className?: string }) {
  const { data } = useApi(() => approvalsUiApi.pendingCount(), []);
  const n = data ?? 0;
  return (
    <Link to="/approvals" data-testid="approvals-bell" data-count={n} aria-label={`Approvals: ${n} pending`}
      className={cn('relative grid size-9 place-items-center rounded-xl text-ink-2 transition-colors hover:bg-ink/[0.05] hover:text-ink', className)}>
      <Bell className="size-[18px]" />
      {n > 0 && (
        <span className="num absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-bad px-1 text-[10.5px] font-bold text-white ring-2 ring-surface">
          {n > 99 ? '99+' : n}
        </span>
      )}
    </Link>
  );
}

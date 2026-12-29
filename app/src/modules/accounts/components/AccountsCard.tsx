import { Link } from 'react-router-dom';
import { Landmark } from 'lucide-react';
import { useApi, useSession } from '@/api';
import { Skeleton } from '@/components/ui/misc';
import { formatINRCompact } from '@/lib/format';
import { accountsApi } from '../api';
import type { PartyBalanceRow } from '../balances.service';

function BalanceList({ label, rows, tone }: { label: string; rows: PartyBalanceRow[]; tone: 'Cr' | 'Dr' }) {
  return (
    <div>
      <h4 className="eyebrow px-2.5 pb-1 pt-2">{label}</h4>
      {rows.length ? (
        <ul aria-label={label} className="space-y-0.5">
          {rows.map((r) => (
            <li key={r.accountId}>
              <Link to={r.href} className="flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-[12.5px] hover:bg-canvas">
                <span className="min-w-0 flex-1 truncate font-medium text-ink">{r.name}</span>
                <span className="num shrink-0 font-semibold text-ink-2">{formatINRCompact(r.balance)} {tone}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-2.5 py-1.5 text-[12px] text-muted">None</p>
      )}
    </div>
  );
}

/** Plant Head dashboard: top 10 creditor and debtor balances, each linking to its Account statement (story 49). */
export function AccountsCard() {
  const s = useSession();
  const { data, error, loading } = useApi(() => accountsApi.partyBalances(), [s?.plant]);
  const empty = data && !data.creditors.length && !data.debtors.length;
  return (
    <section data-testid="panel-accounts" aria-label="Accounts" className="card animate-enter overflow-hidden">
      <header className="flex items-center gap-3 px-4 pt-4 pb-2">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand [&_svg]:size-[18px]"><Landmark /></span>
        <h3 className="min-w-0 flex-1 truncate text-[14px] font-semibold text-ink">Accounts</h3>
        <Link to="/accounts" className="text-[12px] font-semibold text-brand hover:underline">Chart of accounts</Link>
      </header>
      <div className="px-2 pb-3">
        {loading && !data ? (
          <div className="space-y-2 px-2"><Skeleton className="h-8" /><Skeleton className="h-8" /></div>
        ) : error ? (
          <p className="px-2.5 py-2 text-[12.5px] text-muted">Couldn't load balances right now.</p>
        ) : empty ? (
          <p className="rounded-xl bg-canvas/70 px-3 py-3 text-[12.5px] text-muted">No party balances yet.</p>
        ) : data ? (
          <>
            <BalanceList label="Top creditors" rows={data.creditors} tone="Cr" />
            <BalanceList label="Top debtors" rows={data.debtors} tone="Dr" />
          </>
        ) : null}
      </div>
    </section>
  );
}

import type { ReactNode } from 'react';
import { BrandLogo } from '../BrandLogo';
import { theme } from '@/theme/theme.config';
import { formatDate } from '@/lib/format';
import { stateName } from '@/lib/gstin';
import type { PlantCode } from '@/types';

/** Plant letterhead for every print preview (PO, GRN, bill, invoice, gate pass, quote). */
export function Letterhead({ plant, title, docNo, date, badges }: { plant: PlantCode; title: string; docNo?: string; date?: string; badges?: ReactNode }) {
  const b = theme.plants[plant];
  return (
    <header className="flex items-start justify-between gap-6 border-b-2 border-ink pb-4">
      <div className="flex items-start gap-3">
        <BrandLogo size={48} />
        <div>
          <div className="font-display text-[19px] font-bold leading-tight text-ink">{b.legalName}</div>
          <div className="mt-0.5 max-w-md text-[11.5px] leading-snug text-ink-2">{b.address}</div>
          <div className="mt-1 text-[11.5px] text-ink-2">
            GSTIN: <span className="font-semibold">{b.gstin}</span> · State: {stateName(b.stateCode)} ({b.stateCode}) · {b.phone}
          </div>
        </div>
      </div>
      <div className="text-right">
        <div className="font-display text-[17px] font-bold uppercase tracking-wide text-ink">{title}</div>
        {docNo && <div className="num mt-1 text-[13px] font-semibold text-ink">{docNo}</div>}
        {date && <div className="text-[12px] text-ink-2">Date: {formatDate(date)}</div>}
        {badges && <div className="mt-1.5 flex justify-end gap-1.5">{badges}</div>}
      </div>
    </header>
  );
}

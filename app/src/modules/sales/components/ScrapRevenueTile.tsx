import { useNavigate } from 'react-router-dom';
import { Recycle } from 'lucide-react';
import { useApi } from '@/api';
import { KpiTile } from '@/components/KpiTile';
import { formatINRCompact } from '@/lib/format';
import { salesApi } from '../api';

/** S-76 AC4: small dashboard tile — scrap sales revenue month-to-date (taxable, gone out). */
export function ScrapRevenueTile() {
  const nav = useNavigate();
  const v = useApi(() => salesApi.scrapRevenueMTD(), []);
  return (
    <KpiTile label="Scrap sales MTD" value={v.data !== undefined ? v.data / 1000 : undefined} unit="k" decimals={1} icon={<Recycle />}
      hint={<span data-testid="scrap-mtd" className="text-muted">{formatINRCompact(v.data)} taxable</span>} onClick={() => nav('/sales/scrap-sales')} />
  );
}

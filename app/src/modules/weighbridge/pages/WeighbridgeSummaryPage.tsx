import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownToLine, ArrowUpFromLine, FileText, Scale, Truck } from 'lucide-react';
import { api, useApi } from '@/api';
import { DataTable, type Column } from '@/components/DataTable';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { formatDate, formatINR, formatKg, formatNumber, formatTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { RangeBar, StatTile, useReportRange } from '@/modules/reports/components/ReportKit';
import { PURPOSES, purposeLabel } from '../logic';
import type { SummaryCell } from '../logic.summary';
import type { SlipView } from '../service';
import type { WeighPurpose } from '../types';

const mt = (kg: number) => formatNumber(kg / 1000, 2);

/** A drill-down selection: one day and/or one purpose (both omitted = the whole range). */
interface Pick {
  date?: string;
  purpose?: WeighPurpose;
}

function CellButton({ c, label, active, onClick, strong }: { c: SummaryCell; label: string; active: boolean; onClick: () => void; strong?: boolean }) {
  if (!c.trucks) return <span className="text-faint">—</span>;
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      aria-label={`${label}: ${c.trucks} ${c.trucks === 1 ? 'truck' : 'trucks'}, ${mt(c.netKg)} MT`}
      className={cn('inline-flex flex-col items-end rounded-lg px-2 py-1 text-right hover:bg-brand-tint', active && 'bg-brand-soft ring-1 ring-brand-line')}>
      <span className={cn('num text-[13px]', strong ? 'font-bold' : 'font-semibold')}>{mt(c.netKg)} MT</span>
      <span className="num text-[11.5px] text-muted">{c.trucks} {c.trucks === 1 ? 'truck' : 'trucks'}</span>
    </button>
  );
}

/** Maharishi parity (story 60): trucks and net MT by purpose, per day, with drill-down to the slips. */
export function WeighbridgeSummaryPage() {
  const ctl = useReportRange('30D');
  const { from, to } = ctl.range;
  const [pick, setPick] = useState<Pick | null>(null);
  const { data, loading } = useApi(() => api.weighbridge.summary({ from, to }), [from, to]);
  const { data: slips, loading: slipsLoading } = useApi(
    () => (pick ? api.weighbridge.summarySlips({ from, to, ...pick }) : Promise.resolve([] as SlipView[])),
    [from, to, pick?.date, pick?.purpose],
  );
  const s = data;
  const same = (p: Pick) => !!pick && pick.date === p.date && pick.purpose === p.purpose;
  const choose = (p: Pick) => setPick(same(p) ? null : p);
  const pickTitle = pick
    ? [pick.purpose ? purposeLabel(pick.purpose) : 'All purposes', pick.date ? formatDate(pick.date) : `${formatDate(from)} – ${formatDate(to)}`].join(' · ')
    : '';

  const slipColumns: Column<SlipView>[] = [
    { key: 'slipNo', header: 'Slip no', accessor: (r) => r.slipNo, cell: (r) => <span className="font-mono text-[12.5px] font-semibold">{r.slipNo}</span> },
    { key: 'date', header: 'Date', accessor: (r) => r.firstAt, cell: (r) => <span className="num">{formatDate(r.date)} {formatTime(r.firstAt)}</span> },
    { key: 'vehicle', header: 'Vehicle no', accessor: (r) => r.vehicleNo, cell: (r) => <span className="font-mono font-bold">{r.vehicleNo}</span> },
    { key: 'purpose', header: 'Purpose', accessor: (r) => r.purposeLabel },
    { key: 'party', header: 'Party', accessor: (r) => r.partyName ?? '', cell: (r) => r.partyName ?? '—' },
    { key: 'net', header: 'Net', align: 'right', accessor: (r) => r.net, cell: (r) => <span className="num font-semibold">{formatKg(r.net)}</span> },
    { key: 'fee', header: 'Fee', align: 'right', accessor: (r) => r.fee, cell: (r) => (r.fee !== undefined ? <span className="num">{formatINR(r.fee, 0)}</span> : '') },
    { key: 'linked', header: 'Linked to', accessor: (r) => r.docNo ?? '',
      cell: (r) => (r.docNo ? (r.docPath ? <Link to={r.docPath} className="num font-semibold text-brand hover:underline">{r.docLabel} {r.docNo}</Link> : <span className="num">{r.docLabel} {r.docNo}</span>) : <span className="text-muted">—</span>) },
    { key: 'actions', header: '', sortable: false, csv: false, accessor: () => '',
      cell: (r) => <Button asChild size="sm" variant="ghost"><Link to={`/weighbridge/slips/${r.id}/print`} aria-label={`Print slip ${r.slipNo}`}><FileText /> Slip</Link></Button> },
  ];

  return (
    <div>
      <PageHeader eyebrow="Gate & Weighbridge" title="Weighbridge summary" subtitle="Trucks and net tonnage by purpose, per day. Click a figure to see its weigh slips."
        actions={<RangeBar ctl={ctl} />} />
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Trucks weighed" value={<span className="num">{s?.total.trucks ?? 0}</span>} sub={s?.open ? `${s.open} open, awaiting 2nd weight` : undefined} icon={<Truck />} testId="wb-sum-trucks" />
        <StatTile label="Net weighed" value={<span className="num">{mt(s?.total.netKg ?? 0)} MT</span>} icon={<Scale />} testId="wb-sum-net" />
        <StatTile label="Inbound (scrap + RM)" value={<span className="num">{mt(s?.inbound.netKg ?? 0)} MT</span>} sub={`${s?.inbound.trucks ?? 0} trucks`} icon={<ArrowDownToLine />} tone="ok" testId="wb-sum-in" />
        <StatTile label="Outbound (dispatch + scrap sale)" value={<span className="num">{mt(s?.outbound.netKg ?? 0)} MT</span>} sub={`${s?.outbound.trucks ?? 0} trucks`} icon={<ArrowUpFromLine />} tone="info" testId="wb-sum-out" />
      </div>
      <Card>
        <CardHeader title="By day and purpose" subtitle="Net MT and trucks of completed weigh slips" icon={<Scale />} />
        {!loading && s && !s.days.length ? (
          <EmptyState icon={<Scale />} title="No weigh slips in this range" message="Completed weigh slips appear here by day and purpose." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]" aria-label="Weighbridge summary">
              <thead>
                <tr className="border-b border-line text-left text-[12px] text-muted">
                  <th className="px-4 py-2 font-medium">Date</th>
                  {PURPOSES.map((p) => <th key={p.value} className="px-2 py-2 text-right font-medium">{p.label}</th>)}
                  <th className="px-4 py-2 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {s?.days.map((d) => (
                  <tr key={d.date} className="border-b border-line/70">
                    <th scope="row" className="px-4 py-1.5 text-left font-medium"><span className="num">{formatDate(d.date)}</span></th>
                    {PURPOSES.map((p) => (
                      <td key={p.value} className="px-2 py-1 text-right">
                        <CellButton c={d.byPurpose[p.value]} label={`${p.label} on ${formatDate(d.date)}`} active={same({ date: d.date, purpose: p.value })} onClick={() => choose({ date: d.date, purpose: p.value })} />
                      </td>
                    ))}
                    <td className="px-4 py-1 text-right">
                      <CellButton strong c={d.total} label={`All purposes on ${formatDate(d.date)}`} active={same({ date: d.date })} onClick={() => choose({ date: d.date })} />
                    </td>
                  </tr>
                ))}
              </tbody>
              {s && s.days.length > 0 && (
                <tfoot>
                  <tr className="bg-canvas">
                    <th scope="row" className="px-4 py-2 text-left font-semibold">Total</th>
                    {PURPOSES.map((p) => (
                      <td key={p.value} className="px-2 py-1 text-right">
                        <CellButton strong c={s.totals[p.value]} label={`${p.label}, whole range`} active={same({ purpose: p.value })} onClick={() => choose({ purpose: p.value })} />
                      </td>
                    ))}
                    <td className="px-4 py-1 text-right">
                      <CellButton strong c={s.total} label="All purposes, whole range" active={same({})} onClick={() => choose({})} />
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </Card>
      {pick && (
        <section aria-label="Weigh slips" className="mt-5">
          <h3 className="mb-2 text-[14px] font-semibold">Weigh slips · {pickTitle}</h3>
          <DataTable data={slips ?? []} columns={slipColumns} rowKey={(r) => r.id} loading={slipsLoading} csvName={`weigh-slips-${pick.date ?? `${from}_${to}`}`}
            emptyIcon={<Scale />} emptyMessage="No weigh slips." />
        </section>
      )}
    </div>
  );
}

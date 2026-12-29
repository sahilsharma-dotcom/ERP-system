import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FileText, Plus, Radio, Scale } from 'lucide-react';
import { api, useApi, useSession } from '@/api';
import { DataTable, type Column } from '@/components/DataTable';
import { KpiTile } from '@/components/KpiTile';
import { PageHeader } from '@/components/PageHeader';
import { StatusChip } from '@/components/StatusChip';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Input, Label } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { toErrorInfo } from '@/lib/errors';
import { formatINR, formatKg, formatTime } from '@/lib/format';
import { notify } from '@/lib/notify';
import { today } from '@/lib/time';
import { grossTare, PURPOSES, simulateReading, validateWeight } from '../logic';
import type { SlipView } from '../service';
import type { WeighPurpose } from '../types';

const WEIGH_ROLES = ['WB', 'PH'];

/** Maharishi parity: one register of every weigh slip at the plant for a day, whatever it was for. */
export function WeighbridgeRegisterPage() {
  const session = useSession();
  const canWeigh = !!session && WEIGH_ROLES.includes(session.role);
  const [date, setDate] = useState(today());
  const [starting, setStarting] = useState(false);
  const [second, setSecond] = useState<SlipView | null>(null);
  const { data, loading } = useApi(() => api.weighbridge.register({ date: date || undefined }), [date]);
  const rows = data ?? [];
  const done = rows.filter((r) => r.status === 'COMPLETE');
  const netKg = done.reduce((s, r) => s + (r.net ?? 0), 0);

  const columns: Column<SlipView>[] = [
    { key: 'slipNo', header: 'Slip no', accessor: (r) => r.slipNo, cell: (r) => <span className="font-mono text-[12.5px] font-semibold">{r.slipNo}</span> },
    { key: 'time', header: 'In', accessor: (r) => r.firstAt, cell: (r) => <span className="num">{formatTime(r.firstAt)}</span> },
    { key: 'vehicle', header: 'Vehicle no', accessor: (r) => r.vehicleNo, cell: (r) => <span className="font-mono font-bold">{r.vehicleNo}</span> },
    { key: 'purpose', header: 'Purpose', accessor: (r) => r.purposeLabel },
    { key: 'party', header: 'Party', accessor: (r) => r.partyName ?? '', cell: (r) => r.partyName ?? '—' },
    { key: 'gross', header: 'Gross', align: 'right', accessor: (r) => r.gross, cell: (r) => <span className="num">{r.gross !== undefined ? formatKg(r.gross) : '—'}</span> },
    { key: 'tare', header: 'Tare', align: 'right', accessor: (r) => r.tare, cell: (r) => <span className="num">{r.tare !== undefined ? formatKg(r.tare) : '—'}</span> },
    { key: 'net', header: 'Net', align: 'right', accessor: (r) => r.net,
      cell: (r) => (r.net !== undefined ? <span className="num font-semibold">{formatKg(r.net)}</span> : <span className="num text-muted">1st {formatKg(r.firstWeight)}</span>) },
    { key: 'fee', header: 'Fee', align: 'right', accessor: (r) => r.fee, cell: (r) => (r.fee !== undefined ? <span className="num">{formatINR(r.fee, 0)}</span> : '') },
    { key: 'status', header: 'Status', accessor: (r) => r.status,
      cell: (r) => <StatusChip status={r.status} tone={r.status === 'OPEN' ? 'warn' : 'ok'} label={r.status === 'OPEN' ? 'Open' : 'Complete'} /> },
    { key: 'actions', header: '', sortable: false, csv: false, accessor: () => '',
      cell: (r) => (
        <div className="flex justify-end gap-1.5">
          {r.status === 'OPEN' && canWeigh && (
            <Button size="sm" variant="soft" aria-label={`Second weight ${r.vehicleNo}`} onClick={() => setSecond(r)}><Scale /> 2nd weight</Button>
          )}
          <Button asChild size="sm" variant="ghost"><Link to={`/weighbridge/slips/${r.id}/print`} aria-label={`Print slip ${r.slipNo}`}><FileText /> Slip</Link></Button>
        </div>
      ) },
  ];

  return (
    <div>
      <PageHeader eyebrow="Gate & Weighbridge" title="Weighbridge register" subtitle="Every truck weighed at this plant: scrap, RM, dispatches, scrap sales and outside weighings."
        actions={canWeigh && <Button onClick={() => setStarting(true)}><Plus /> New weighment</Button>} />
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiTile label="Slips" value={rows.length} decimals={0} />
        <KpiTile label="Open (1st weight only)" value={rows.length - done.length} decimals={0} />
        <KpiTile label="Completed" value={done.length} decimals={0} />
        <KpiTile label="Net weighed" value={netKg / 1000} unit=" MT" decimals={2} />
      </div>
      <DataTable data={rows} columns={columns} rowKey={(r) => r.id} loading={loading} csvName={`weighbridge-register-${date}`}
        searchPlaceholder="Search slip, vehicle or party…" emptyIcon={<Scale />} emptyMessage="No weigh slips for this day."
        toolbar={
          <div className="flex items-center gap-2">
            <Label htmlFor="wb-date">Date</Label>
            <Input id="wb-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-40" />
          </div>
        } />
      {starting && <StartDialog onClose={() => setStarting(false)} />}
      {second && <SecondDialog slip={second} onClose={() => setSecond(null)} />}
    </div>
  );
}

function weightError(value: string, label: string): string | undefined {
  if (value === '') return undefined;
  try {
    validateWeight(Number(value), label);
    return undefined;
  } catch (e) {
    return (e as Error).message;
  }
}

function WeightInput({ id, label, value, onChange, onCapture, error }: {
  id: string; label: string; value: string; onChange: (v: string) => void; onCapture: () => void; error?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex gap-2">
        <Input id={id} inputMode="numeric" placeholder="kg" trailing="kg" value={value} aria-invalid={!!error || undefined}
          onChange={(e) => onChange(e.target.value.replace(/[^\d.-]/g, ''))} className="num h-11 text-[16px] font-semibold" />
        <Button type="button" variant="secondary" size="icon" className="size-11 shrink-0" aria-label="Capture from weighbridge" title="Capture from weighbridge"
          onClick={onCapture}><Radio /></Button>
      </div>
      {error && <p role="alert" className="text-[12.5px] font-medium text-bad">{error}</p>}
    </div>
  );
}

function StartDialog({ onClose }: { onClose: () => void }) {
  const [vehicleNo, setVehicleNo] = useState('');
  const [purpose, setPurpose] = useState<WeighPurpose>('SCRAP_INWARD');
  const [partyName, setPartyName] = useState('');
  const [fee, setFee] = useState('');
  const [weight, setWeight] = useState('');
  const [pending, setPending] = useState(false);
  const [serverError, setServerError] = useState<string>();
  const error = weightError(weight, 'First weight');
  const canSave = vehicleNo.trim() !== '' && weight !== '' && !error;

  const save = async () => {
    if (!canSave) return;
    setPending(true);
    setServerError(undefined);
    try {
      const s = await api.weighbridge.start({
        vehicleNo, purpose, firstWeight: Number(weight), partyName: partyName || undefined,
        fee: purpose === 'OTHER' && fee !== '' ? Number(fee) : undefined,
      });
      notify.success(`First weight recorded · ${s.vehicleNo}`, `Slip ${s.slipNo}`);
      onClose();
    } catch (e) {
      setServerError(toErrorInfo(e).message);
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="New weighment" description="Capture the first weight. The slip stays Open until the second weight."
        footer={<>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={() => void save()} disabled={!canSave} loading={pending}><Scale /> Save first weight</Button>
        </>}>
        <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="wb-vehicle">Vehicle no.</Label>
              <Input id="wb-vehicle" value={vehicleNo} placeholder="UK06AB1234" className="font-mono uppercase" onChange={(e) => setVehicleNo(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="wb-purpose">Purpose</Label>
              <Select id="wb-purpose" value={purpose} options={PURPOSES} onChange={(e) => setPurpose(e.target.value as WeighPurpose)} />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="wb-party">Party</Label>
              <Input id="wb-party" value={partyName} placeholder="Optional" onChange={(e) => setPartyName(e.target.value)} />
            </div>
            {purpose === 'OTHER' && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="wb-fee">Fee</Label>
                <Input id="wb-fee" inputMode="decimal" leading="₹" value={fee} onChange={(e) => setFee(e.target.value.replace(/[^\d.]/g, ''))} className="num" />
              </div>
            )}
          </div>
          <WeightInput id="wb-first" label="First weight" value={weight} onChange={setWeight} error={error}
            onCapture={() => setWeight(String(simulateReading(purpose)))} />
          {serverError && <p role="alert" className="rounded-xl bg-bad-soft px-3 py-2 text-[13px] font-medium text-bad">{serverError}</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SecondDialog({ slip, onClose }: { slip: SlipView; onClose: () => void }) {
  const [weight, setWeight] = useState('');
  const [pending, setPending] = useState(false);
  const [serverError, setServerError] = useState<string>();
  let error = weightError(weight, 'Second weight');
  let result: ReturnType<typeof grossTare> | undefined;
  if (weight !== '' && !error) {
    try {
      result = grossTare(slip.firstWeight, Number(weight));
    } catch (e) {
      error = (e as Error).message;
    }
  }

  const save = async () => {
    if (!result) return;
    setPending(true);
    setServerError(undefined);
    try {
      const s = await api.weighbridge.recordSecond(slip.id, Number(weight));
      notify.success(`Slip complete · ${s.vehicleNo}`, `Net ${formatKg(s.net)}`);
      onClose();
    } catch (e) {
      setServerError(toErrorInfo(e).message);
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={`Second weight · ${slip.vehicleNo}`} description={`${slip.slipNo} · ${slip.purposeLabel} · first weight ${formatKg(slip.firstWeight)}`}
        footer={<>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={() => void save()} disabled={!result} loading={pending}><Scale /> Save second weight</Button>
        </>}>
        <div className="grid gap-4">
          <WeightInput id="wb-second" label="Second weight" value={weight} onChange={setWeight} error={error}
            onCapture={() => setWeight(String(simulateReading(slip.purpose, slip.firstWeight)))} />
          {result && (
            <dl className="num grid grid-cols-3 gap-2 rounded-xl bg-ok-soft px-3 py-2.5 text-[13px] text-ok">
              <div><dt className="text-[11.5px] font-medium">Gross</dt><dd className="font-semibold">{formatKg(result.gross)}</dd></div>
              <div><dt className="text-[11.5px] font-medium">Tare</dt><dd className="font-semibold">{formatKg(result.tare)}</dd></div>
              <div><dt className="text-[11.5px] font-medium">Net</dt><dd className="font-semibold">{formatKg(result.net)}</dd></div>
            </dl>
          )}
          {serverError && <p role="alert" className="rounded-xl bg-bad-soft px-3 py-2 text-[13px] font-medium text-bad">{serverError}</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}

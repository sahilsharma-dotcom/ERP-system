import { api, useApi } from '@/api';
import { Field } from '@/components/FormField';
import { Select } from '@/components/ui/select';
import { formatNumber } from '@/lib/format';

/**
 * S-63 AC5 / TC-S63-10: optional "Against production order" picker for the S-21 shift log.
 * Renders nothing for stages that cannot carry an order (e.g. Tape Line). Mount it in the shift-log form
 * next to the machine picker and pass the value as `productionOrderId`.
 */
export function ProOrderField({ machineId, value, onChange, id = 'shift-pro' }: { machineId: string; value: string; onChange: (v: string) => void; id?: string }) {
  const { data } = useApi(() => (machineId ? api.packaging.prosForMachine(machineId) : Promise.resolve([])), [machineId]);
  if (!machineId || !data || data.length === 0) return null;
  return (
    <Field label="Against production order" htmlFor={id} hint="Optional — leave blank for make-to-stock output">
      <Select id={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder="None (make to stock)"
        options={data.map((p) => ({ value: p.id, label: `${p.label} · ${formatNumber(p.done)} / ${formatNumber(p.required)}` }))} />
    </Field>
  );
}

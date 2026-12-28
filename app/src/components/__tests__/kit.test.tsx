import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { z } from 'zod';
import { DataTable, type Column } from '../DataTable';
import { StatusChip } from '../StatusChip';
import { KpiTile } from '../KpiTile';
import { Stepper } from '../Stepper';
import { FormField, useZodForm } from '../FormField';
import { ConfirmDialog } from '../ConfirmDialog';
import { MobileActionButton } from '../MobileActionButton';
import { EmptyState } from '../EmptyState';
import { Button } from '../ui/button';

interface Row { id: string; name: string; qty: number }
const rows: Row[] = Array.from({ length: 30 }, (_, i) => ({ id: `r${i + 1}`, name: i % 2 ? `Clear ${i + 1}` : `Green ${i + 1}`, qty: (i * 37) % 100 }));
const cols: Column<Row>[] = [
  { key: 'name', header: 'Name', accessor: (r) => r.name },
  { key: 'qty', header: 'Qty', accessor: (r) => r.qty, align: 'right' },
];
const bodyRows = () => screen.getAllByRole('row').slice(1);

describe('DataTable (S-01 AC5)', () => {
  it('TC-S01-21 paginates 10 per page', async () => {
    const user = userEvent.setup();
    render(<DataTable data={rows} columns={cols} pageSize={10} rowKey={(r) => r.id} />);
    expect(bodyRows()).toHaveLength(10);
    expect(screen.getByText('1–10 of 30')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /next page/i }));
    expect(screen.getByText('11–20 of 30')).toBeInTheDocument();
    expect(within(bodyRows()[0]).getByText('Green 11')).toBeInTheDocument();
  });

  it('TC-S01-22 header click sorts asc then desc', async () => {
    const user = userEvent.setup();
    render(<DataTable data={rows} columns={cols} pageSize={50} rowKey={(r) => r.id} />);
    await user.click(screen.getByRole('button', { name: /sort by qty/i }));
    const asc = bodyRows().map((r) => Number(within(r).getAllByRole('cell')[1].textContent));
    expect(asc).toEqual([...asc].sort((a, b) => a - b));
    await user.click(screen.getByRole('button', { name: /sort by qty/i }));
    const desc = bodyRows().map((r) => Number(within(r).getAllByRole('cell')[1].textContent));
    expect(desc).toEqual([...desc].sort((a, b) => b - a));
  });

  it('TC-S01-23 the filter box narrows rows', async () => {
    const user = userEvent.setup();
    render(<DataTable data={rows} columns={cols} pageSize={50} rowKey={(r) => r.id} />);
    await user.type(screen.getByRole('searchbox'), 'Clear');
    expect(bodyRows()).toHaveLength(15);
    expect(bodyRows().every((r) => r.textContent?.includes('Clear'))).toBe(true);
  });

  it('TC-S01-24 CSV export contains the header and the filtered rows only', async () => {
    const user = userEvent.setup();
    const blobs: Blob[] = [];
    const orig = globalThis.Blob;
    const spy = vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => { blobs.push(b as Blob); return 'blob:x'; });
    render(<DataTable data={rows} columns={cols} pageSize={5} rowKey={(r) => r.id} csvName="rows" />);
    await user.type(screen.getByRole('searchbox'), 'Green 1');
    await user.click(screen.getByRole('button', { name: /export csv/i }));
    const text = await blobs[0].text();
    const lines = text.trim().split('\n');
    expect(lines[0]).toBe('Name,Qty');
    // Green 1, 11, 13, 15, 17, 19 = 6 rows (more than one page: export is not page-limited)
    expect(lines.slice(1)).toHaveLength(6);
    expect(lines.slice(1).every((l) => l.startsWith('Green 1'))).toBe(true);
    spy.mockRestore();
    expect(globalThis.Blob).toBe(orig);
  });

  it('TC-S01-25 no rows renders EmptyState with the message', () => {
    render(<DataTable data={[]} columns={cols} rowKey={(r) => r.id} emptyMessage="No scrap receipts yet" />);
    expect(screen.getByText('No scrap receipts yet')).toBeInTheDocument();
    expect(screen.getByTestId('empty-state')).toBeInTheDocument();
  });

  it('row click callback', async () => {
    const user = userEvent.setup();
    const onRowClick = vi.fn();
    render(<DataTable data={rows.slice(0, 3)} columns={cols} rowKey={(r) => r.id} onRowClick={onRowClick} />);
    await user.click(screen.getByText('Green 3'));
    expect(onRowClick).toHaveBeenCalledWith(rows[2]);
  });
});

describe('StatusChip', () => {
  it('TC-S01-26 tone by status; unknown still renders', () => {
    render(<><StatusChip status="APPROVED" /><StatusChip status="REJECTED" /><StatusChip status="SOMETHING_NEW" /></>);
    expect(screen.getByText('Approved').closest('[data-tone]')).toHaveAttribute('data-tone', 'ok');
    expect(screen.getByText('Rejected').closest('[data-tone]')).toHaveAttribute('data-tone', 'bad');
    expect(screen.getByText('Something New').closest('[data-tone]')).toHaveAttribute('data-tone', 'neutral');
  });
  it('uses domain labels for lifecycle statuses', () => {
    render(<StatusChip status="RATE_PENDING_APPROVAL" />);
    expect(screen.getByText('Rate Pending')).toBeInTheDocument();
  });
});

describe('KpiTile', () => {
  it('TC-S01-27 value, target and amber state', () => {
    render(<KpiTile label="Overall yield" value={82.7} target={85} unit="%" />);
    const tile = screen.getByTestId('kpi-tile');
    expect(tile).toHaveTextContent('82.7%');
    expect(tile).toHaveTextContent('Target 85%');
    expect(tile).toHaveAttribute('data-state', 'amber');
  });
  it('null value shows a dash, not NaN', () => {
    render(<KpiTile label="Input" value={null} unit="MT" />);
    expect(screen.getByTestId('kpi-tile')).toHaveTextContent('—');
    expect(screen.getByTestId('kpi-tile')).not.toHaveTextContent('NaN');
  });
  it('lower-is-better: above target is bad, delta increase is red', () => {
    render(<KpiTile label="Process loss" value={12} target={8} unit="%" higherIsBetter={false} delta={1.5} deltaUnit="pts" />);
    expect(screen.getByTestId('kpi-tile')).toHaveAttribute('data-state', 'red');
    expect(screen.getByTestId('kpi-delta')).toHaveAttribute('data-tone', 'bad');
  });
});

describe('Stepper', () => {
  it('TC-S01-28 done / current / upcoming with aria-current', () => {
    const steps = ['Gate', 'Weighment', 'Sorting', 'Deductions', 'Rate', 'Approval', 'GRN', 'Bill'];
    render(<Stepper steps={steps.map((label) => ({ label }))} current={3} />);
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(8);
    expect(items[0]).toHaveAttribute('data-state', 'done');
    expect(items[1]).toHaveAttribute('data-state', 'done');
    expect(items[2]).toHaveAttribute('data-state', 'current');
    expect(items[2]).toHaveAttribute('aria-current', 'step');
    for (const i of [3, 4, 5, 6, 7]) expect(items[i]).toHaveAttribute('data-state', 'upcoming');
  });
});

function TestForm({ onValid }: { onValid: (v: unknown) => void }) {
  const form = useZodForm(z.object({ vehicle: z.string().min(1, 'Vehicle no. is required') }), { vehicle: '' });
  return (
    <form onSubmit={form.handleSubmit(onValid)}>
      <FormField form={form} name="vehicle" label="Vehicle no." />
      <Button type="submit">Save</Button>
    </form>
  );
}

describe('FormField', () => {
  it('TC-S01-29 shows the Zod error and aria-invalid', async () => {
    const user = userEvent.setup();
    const onValid = vi.fn();
    render(<TestForm onValid={onValid} />);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Vehicle no. is required')).toBeInTheDocument();
    expect(screen.getByLabelText('Vehicle no.')).toHaveAttribute('aria-invalid', 'true');
    expect(onValid).not.toHaveBeenCalled();
  });
});

describe('ConfirmDialog', () => {
  it('TC-S01-30 confirm calls onConfirm once; cancel does not', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const { rerender } = render(<ConfirmDialog open onOpenChange={() => {}} title="Reset?" onConfirm={onConfirm} confirmLabel="Reset" />);
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    onConfirm.mockReset();
    const onOpenChange = vi.fn();
    rerender(<ConfirmDialog open onOpenChange={onOpenChange} title="Reset?" onConfirm={onConfirm} confirmLabel="Reset" />);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

describe('MobileActionButton', () => {
  it('TC-S01-31 at least 44px tall with an accessible name', () => {
    render(<MobileActionButton label="Truck IN" />);
    const b = screen.getByRole('button', { name: 'Truck IN' });
    expect(b.className).toMatch(/\bmin-h-\[(4[4-9]|[5-9]\d)px\]|\bh-14\b|\bmin-h-14\b/);
    expect(b).toHaveAttribute('data-touch-target', '56');
  });
});

describe('EmptyState', () => {
  it('renders the message', () => {
    render(<EmptyState message="Nothing here" />);
    expect(screen.getByText('Nothing here')).toBeInTheDocument();
  });
});

import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { api } from '@/api';
import { asRole, renderWithApp } from '@/test/helpers';
import { dealersOnly, toApproved } from '@/modules/procurement/__tests__/flow';

const num = (s: string | null | undefined) => Number((s ?? '').replace(/,/g, ''));

async function decemberWithGaps() {
  dealersOnly();
  const missing = await toApproved({ dealerId: 'D-01' }); // unregistered, no Self-invoice yet
  const billed = await toApproved({ dealerId: 'D-01', vehicle: 'UK04CD5678' });
  await api.procurement.createBill(billed.id); // Self-invoice made: RCM in December
  asRole('AC');
  const hotel = await api.accounts.create({ name: 'Hotel Boarding & Lodging', head: 'EXPENSES' });
  const party = await api.parties.create({ name: 'Hill View Hotel', type: 'supplier', kind: 'SERVICE', town: 'Rudrapur', gstRegistered: true,
    gstin: '05ABCDE1234F1Z5', billingAddress: { line1: '12 Civil Lines', city: 'Rudrapur', stateCode: '05' } });
  const open = await api.accounts.saveExpense({ date: '2026-12-20', billNo: 'HV/1', billDate: '2026-12-18', partyId: party.id, debitAccountId: hotel.id,
    inputType: 'GST_INPUT', lines: [{ item: 'Room charges', billQty: 2, rate: 500, gstRate: 12, rcm: false, input: true }] });
  return { missing, open };
}

const checkRow = (id: string) => screen.getByTestId(`gst-check-${id}`);

describe('MP-22 Month-end GST checklist screen', () => {
  it('TC-MP22-06 each check shows a tick when clear and a count with links to the records when not; totals match the registers', async () => {
    asRole('PH');
    const { missing, open } = await decemberWithGaps();
    renderWithApp('/accounts/gst-checklist?month=2026-12', { role: 'AC' });
    await screen.findByRole('heading', { name: 'Month-end GST checklist' });

    const rcm = await api.accounts.rcmRegister('2026-12');
    const gst = await api.accounts.gstInputRegister('2026-12');
    await waitFor(() => expect(num(screen.getByTestId('gst-check-rcm').textContent?.match(/[\d,.]+$/)?.[0])).toBeCloseTo(rcm.totals.tax, 2));
    expect(num(screen.getByTestId('gst-check-input').textContent?.match(/[\d,.]+$/)?.[0])).toBeCloseTo(gst.totals.eligibleTax, 2);
    expect(within(screen.getByTestId('gst-total-rcm')).getByRole('link', { name: /rcm register/i })).toHaveAttribute('href', '/accounts/rcm?month=2026-12');
    expect(within(screen.getByTestId('gst-total-input')).getByRole('link', { name: /gst input register/i })).toHaveAttribute('href', '/accounts/gst-input?month=2026-12');

    const openRow = checkRow('OPEN_VOUCHERS');
    expect(openRow).toHaveAttribute('data-clear', 'false');
    expect(within(openRow).getByTestId('gst-check-count')).toHaveTextContent('1');
    expect(within(openRow).getByRole('link', { name: /DE draft/ })).toHaveAttribute('href', `/accounts/vouchers/${open.id}`);

    const sivRow = checkRow('SELF_INVOICE_MISSING');
    expect(sivRow).toHaveAttribute('data-clear', 'false');
    expect(within(sivRow).getByTestId('gst-check-count')).toHaveTextContent('1');
    expect(within(sivRow).getByRole('link', { name: /Gupta Traders/ })).toHaveAttribute('href', `/procurement/receipts/${missing.id}`);

    const pending = checkRow('PENDING_VOUCHERS');
    expect(pending).toHaveAttribute('data-clear', 'true');
    expect(within(pending).getByLabelText('Clear')).toBeInTheDocument();
    expect(within(pending).queryByTestId('gst-check-count')).not.toBeInTheDocument();
  });

  it('TC-MP22-07 selecting another month recomputes every check and total', async () => {
    asRole('PH');
    await decemberWithGaps();
    renderWithApp('/accounts/gst-checklist?month=2026-12', { role: 'AC' });
    await waitFor(() => expect(checkRow('OPEN_VOUCHERS')).toHaveAttribute('data-clear', 'false'));

    fireEvent.change(screen.getByLabelText('Month'), { target: { value: '2026-11' } });
    await waitFor(() => expect(checkRow('OPEN_VOUCHERS')).toHaveAttribute('data-clear', 'true'));
    expect(checkRow('SELF_INVOICE_MISSING')).toHaveAttribute('data-clear', 'true');
    expect(screen.getByTestId('gst-check-rcm')).toHaveTextContent(/0\.00$/);
    expect(screen.getByTestId('gst-check-input')).toHaveTextContent(/0\.00$/);
    expect(within(screen.getByTestId('gst-total-rcm')).getByRole('link', { name: /rcm register/i })).toHaveAttribute('href', '/accounts/rcm?month=2026-11');
  });

  it('TC-MP22-09 the Accountant can open the Scrap receipt a missing Self-invoice links to', async () => {
    asRole('PH');
    const { missing } = await decemberWithGaps();
    const receipt = await api.procurement.receipt(missing.id);
    const { user } = renderWithApp('/accounts/gst-checklist?month=2026-12', { role: 'AC' });
    await user.click(await within(await screen.findByTestId('gst-check-SELF_INVOICE_MISSING')).findByRole('link', { name: /Gupta Traders/ }));
    expect((await screen.findAllByText(receipt.receipt.receiptNo)).length).toBeGreaterThan(0);
  });

  it('TC-MP22-08 the checklist is in the Accountant navigation', async () => {
    renderWithApp('/accounts/gst-checklist', { role: 'AC' });
    const nav = await screen.findByRole('navigation', { name: 'Main' });
    expect(within(nav).getByRole('link', { name: /gst checklist/i })).toBeInTheDocument();
  });
});

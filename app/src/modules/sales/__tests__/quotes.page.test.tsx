import { screen, within, waitFor } from '@testing-library/react';
import { api } from '@/api';
import { renderWithApp, loadFixture, asRole } from '@/test/helpers';
import { salesApi } from '../api';

const BAG = { widthMm: 560, lengthMm: 910, gsm: 78, colour: 'White', laminated: true, printColours: 2, artworkRef: 'ART-2291' };

beforeEach(() => loadFixture('sales', { role: 'SD' }));

describe('S-71 quote screens', () => {
  it('TC-S71-01 a line for rPSF Solid Black pre-fills the list rate and it can be edited', async () => {
    const { user } = renderWithApp('/sales/quotes/new', { role: 'SD' });
    await screen.findByTestId('page-quote-new');
    await user.selectOptions(await screen.findByLabelText('Customer', { exact: false }), 'C-01');
    await waitFor(() => expect(screen.getByLabelText('Item 1')).toContainHTML('rPSF fibre'));
    await user.selectOptions(screen.getByLabelText('Item 1'), 'RPSF');
    await user.selectOptions(screen.getByLabelText('Grade 1'), 'SOLID_BLACK');
    const rate = screen.getByLabelText('Rate 1');
    await waitFor(() => expect(rate).toHaveValue('98'));
    await user.type(screen.getByLabelText('Qty 1'), '5000');
    await user.type(screen.getByLabelText('Disc % 1'), '2');
    expect(screen.getByTestId('amount-1')).toHaveTextContent('₹4,80,200.00');
    await user.clear(rate);
    await user.type(rate, '97.5');
    expect(rate).toHaveValue('97.5');
    const totals = screen.getByTestId('totals-panel');
    expect(totals).toHaveTextContent('CGST');
    expect(totals).toHaveTextContent('Intra-state');
    await user.click(screen.getByRole('button', { name: /Save draft/ }));
    expect(await screen.findByTestId('page-quote')).toHaveTextContent('PLX/QT/26-27/0001');
    const q = (await salesApi.quotes())[0];
    expect(q.lines[0]).toMatchObject({ rate: 97.5, listRate: 98, discountPct: 2, qty: 5000 });
  });

  it('TC-S70-05 no rate effective yet → the UI asks for a manual rate', async () => {
    await salesApi.addPrice({ itemId: 'PET_FLAKES', gradeId: 'FLK_BROWN', uom: 'kg', rate: 40, effectiveFrom: '2027-01-15' });
    const { user } = renderWithApp('/sales/quotes/new', { role: 'SD' });
    await screen.findByTestId('page-quote-new');
    await waitFor(() => expect(screen.getByLabelText('Item 1')).toContainHTML('rPET flakes'));
    await user.selectOptions(screen.getByLabelText('Item 1'), 'PET_FLAKES');
    await user.selectOptions(screen.getByLabelText('Grade 1'), 'FLK_BROWN');
    expect(await screen.findByText(/No list rate .* enter a rate manually/)).toBeInTheDocument();
    expect(screen.getByLabelText('Rate 1')).toHaveValue('');
  });

  it('TC-S71-07 on PLM an MTO bag item shows the required bag-spec sub-form; MTS hides it', async () => {
    const { user } = renderWithApp('/sales/quotes/new', { role: 'SD', plant: 'PLM' });
    await screen.findByTestId('page-quote-new');
    await waitFor(() => expect(screen.getByLabelText('Item 1')).toContainHTML('Cement bag'));
    await user.selectOptions(screen.getByLabelText('Item 1'), 'CEMENT_BAG_50_PRINTED');
    const spec = await screen.findByTestId('bag-spec-1');
    for (const f of ['Width', 'Length', 'GSM', 'Colour', 'Print colours', 'Artwork ref']) expect(within(spec).getByLabelText(f)).toBeRequired();
    expect(within(spec).getByLabelText('Laminated')).toBeInTheDocument();
    // Saving without the spec is blocked
    await user.selectOptions(screen.getByLabelText('Customer', { exact: false }), 'CM-01');
    await user.type(screen.getByLabelText('Qty 1'), '20000');
    await waitFor(() => expect(screen.getByLabelText('Rate 1')).toHaveValue('6.4'));
    await user.click(screen.getByRole('button', { name: /Save draft/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/bag spec/);
    expect(await salesApi.quotes()).toHaveLength(0);
    // MTS item: no sub-form
    await user.selectOptions(screen.getByLabelText('Item 1'), 'SUGAR_BAG_50');
    await waitFor(() => expect(screen.queryByTestId('bag-spec-1')).not.toBeInTheDocument());
  });

  it('TC-S71-06 print preview: letterhead, quote no., validity, lines, GST and terms', async () => {
    const q = await salesApi.createQuote({ customerId: 'C-02', lines: [{ itemId: 'RPSF', gradeId: 'SOLID_BLACK', qty: 5000, rate: 98 }] });
    renderWithApp(`/sales/quotes/${q.id}/print`, { role: 'SD' });
    const sheet = await screen.findByTestId('print-sheet');
    await waitFor(() => expect(sheet).toHaveTextContent('PLX/QT/26-27/0001'));
    expect(sheet).toHaveTextContent('Pashupati Polytex Pvt. Ltd.');
    expect(sheet).toHaveTextContent('Quotation');
    expect(sheet).toHaveTextContent('Valid until 07-Jan-2027');
    expect(within(sheet).getByTestId('quote-lines')).toHaveTextContent('rPSF fibre — Solid Black');
    expect(within(sheet).getByTestId('quote-lines')).toHaveTextContent('5,000 kg');
    expect(within(sheet).getByTestId('tax-summary')).toHaveTextContent('IGST');
    expect(within(sheet).getByTestId('tax-summary')).toHaveTextContent('88,200.00');
    expect(within(sheet).getByTestId('print-total')).toHaveTextContent('₹5,78,200.00');
    expect(within(sheet).getByTestId('print-amount-words')).toHaveTextContent('Rupees Five Lakh Seventy-Eight Thousand Two Hundred Only');
    expect(within(sheet).getByTestId('print-terms')).toHaveTextContent('GST extra');
    expect(sheet).toHaveTextContent('Kisan Fertilisers Ltd');
    expect(screen.queryByTestId('sidebar')).not.toBeInTheDocument();
  });

  it('TC-S71-04 detail actions: mark sent → accepted → convert to SO', async () => {
    const q = await salesApi.createQuote({ customerId: 'C-01', lines: [{ itemId: 'RPSF', gradeId: 'SOLID_BLACK', qty: 5000, rate: 98, discountPct: 5 }] });
    const { user } = renderWithApp(`/sales/quotes/${q.id}`, { role: 'SD' });
    await user.click(await screen.findByRole('button', { name: /Mark sent/ }));
    await waitFor(async () => expect((await salesApi.quote(q.id)).status).toBe('SENT'));
    await user.click(await screen.findByRole('button', { name: /Mark accepted/ }));
    await user.click(await screen.findByRole('button', { name: /Convert to SO/ }));
    const page = await screen.findByTestId('page-order');
    expect(page).toHaveTextContent('PLX/SO/26-27/0001');
    expect(page).toHaveTextContent('Awaiting Plant Head approval');
    expect(page).toHaveTextContent('5.00% below list');
  });
});

describe('S-72 order screens', () => {
  it('TC-S72-09 a rejected SO shows the reason and can be revised', async () => {
    const so = await salesApi.createOrder({ customerId: 'C-01', lines: [{ itemId: 'RPSF', gradeId: 'SOLID_BLACK', qty: 5000, rate: 90 }] });
    asRole('PH');
    await api.approvals.reject(so.approvalId!, 'Margin too low');
    const { user } = renderWithApp(`/sales/orders/${so.id}`, { role: 'SD' });
    expect(await screen.findByTestId('rejection-reason')).toHaveTextContent('Margin too low');
    await user.click(screen.getByRole('button', { name: /Edit & resubmit/ }));
    const rate = await screen.findByLabelText('Rate 1');
    await user.clear(rate);
    await user.type(rate, '97');
    await user.click(screen.getByRole('button', { name: /Resubmit order/ }));
    await waitFor(async () => expect((await salesApi.order(so.id)).status).toBe('CONFIRMED'));
  });

  it('TC-S72-06 / TC-S90-07 the PH inbox renders the SALES_DISCOUNT detail and approving confirms the SO', async () => {
    const so = await salesApi.createOrder({ customerId: 'C-01', lines: [{ itemId: 'RPSF', gradeId: 'SOLID_BLACK', qty: 5000, rate: 93 }] });
    const { user } = renderWithApp('/approvals', { role: 'PH' });
    const detail = await screen.findByTestId('approval-detail');
    expect(detail).toHaveTextContent('Himalaya Cement Works');
    const line = within(detail).getByTestId('discount-line');
    expect(line).toHaveTextContent('₹98.00');
    expect(line).toHaveTextContent('₹93.00');
    expect(line).toHaveTextContent('5.10%');
    await user.type(within(detail).getByLabelText(/Final rate L1/), '95.5');
    expect(await within(detail).findByTestId('value-diff')).toHaveTextContent('95.5');
    await waitFor(() => expect(screen.getByTestId('approvals-bell')).toHaveAttribute('data-count', '1'));
    await user.click(within(detail).getByRole('button', { name: /Approve with changes/ }));
    await waitFor(() => expect(screen.getByTestId('approvals-bell')).toHaveAttribute('data-count', '0'));
    asRole('SD');
    const after = await salesApi.order(so.id);
    expect(after.status).toBe('CONFIRMED');
    expect(after.lines[0].rate).toBe(95.5);
  });

  it('TC-S73-04 (list) the SO list shows status chips with filter counts', async () => {
    await salesApi.createOrder({ customerId: 'C-01', lines: [{ itemId: 'RPSF', gradeId: 'SOLID_BLACK', qty: 100, rate: 98 }] });
    await salesApi.createOrder({ customerId: 'C-02', lines: [{ itemId: 'RPSF', gradeId: 'SOLID_BLACK', qty: 100, rate: 80 }] });
    const { user } = renderWithApp('/sales/orders', { role: 'SD' });
    const filters = await screen.findByRole('radiogroup', { name: 'Status filter' });
    await waitFor(() => expect(within(filters).getByRole('radio', { name: /All/ })).toHaveTextContent('2'));
    await user.click(within(filters).getByRole('radio', { name: /Pending Approval/ }));
    expect(await screen.findByText('Kisan Fertilisers Ltd')).toBeInTheDocument();
    expect(screen.queryByText('Himalaya Cement Works')).not.toBeInTheDocument();
  });
});

describe('BagSpec copy', () => {
  it('TC-S72-01 (screen) the bag spec shows on the PLM order', async () => {
    asRole('SD', 'PLM');
    const so = await salesApi.createOrder({ customerId: 'CM-01', lines: [{ itemId: 'CEMENT_BAG_50_PRINTED', qty: 20000, rate: 6.4, bagSpec: BAG }] });
    renderWithApp(`/sales/orders/${so.id}`, { role: 'SD', plant: 'PLM' });
    expect(await screen.findByText(/560 × 910 mm · 78 GSM · White · laminated/)).toBeInTheDocument();
  });
});

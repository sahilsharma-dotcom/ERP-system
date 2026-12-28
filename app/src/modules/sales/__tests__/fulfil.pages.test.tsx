import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { api } from '@/api';
import { getDb, transact } from '@/store/db';
import { today } from '@/lib/time';
import { asRole, loadFixture, renderWithApp } from '@/test/helpers';
import { confirmedSO, dispatchFifo } from './fulfil.helpers';

beforeEach(() => loadFixture('sales', { plant: 'PLX', role: 'SD' }));

describe('S-73 order screens', () => {
  it('TC-S73-03 SO detail: horizontal timeline with the current step + per-line ordered / produced / dispatched / pending', async () => {
    const so = await confirmedSO(10000);
    await dispatchFifo(so.id, 4000);
    renderWithApp(`/sales/orders/${so.id}`, { role: 'SD' });
    const tl = await screen.findByTestId('so-timeline');
    const current = within(tl).getAllByRole('listitem').find((li) => li.getAttribute('aria-current') === 'step')!;
    expect(current).toHaveTextContent('Partly dispatched');
    expect(within(tl).getAllByRole('listitem')).toHaveLength(7);
    const row = within(screen.getByTestId('line-progress')).getByTestId('line-progress-row');
    expect(row).toHaveTextContent('10,000');
    expect(row).toHaveTextContent('4,000');
    expect(row).toHaveTextContent('6,000');
    expect(row).toHaveTextContent('40%');
  });

  it('TC-S73-04 the SO list shows live status chips with filter counts', async () => {
    const a = await confirmedSO(1000);
    await dispatchFifo(a.id, 400);
    await confirmedSO(1000, 'C-02');
    const { user } = renderWithApp('/sales/orders', { role: 'SD' });
    const filters = await screen.findByRole('radiogroup', { name: 'Status filter' });
    await waitFor(() => expect(within(filters).getByRole('radio', { name: /Partly dispatched/i })).toHaveTextContent('1'));
    await user.click(within(filters).getByRole('radio', { name: /Partly dispatched/i }));
    expect(await screen.findByText('Himalaya Cement Works')).toBeInTheDocument();
    expect(screen.queryByText('Kisan Fertilisers Ltd')).not.toBeInTheDocument();
  });
});

describe('S-74 dispatch screens', () => {
  it('TC-S74-01 the plan lists confirmed / ready / partly dispatched SOs with pending qty; due today is highlighted; pending approval is not listed', async () => {
    const due = await confirmedSO(1000);
    transact((db) => void (db.salesOrders[due.id].dueDate = today()));
    const later = await confirmedSO(2000, 'C-02');
    await dispatchFifo(later.id, 500);
    await api.sales.createOrder({ customerId: 'C-03', lines: [{ itemId: 'RPSF', gradeId: 'SOLID_BLACK', qty: 100, rate: 80 }] });
    renderWithApp('/sales/dispatches', { role: 'SD' });
    const plan = await screen.findByTestId('dispatch-plan');
    const rows = within(plan).getAllByTestId('plan-row');
    expect(rows).toHaveLength(2);
    const dueRow = rows.find((r) => r.textContent!.includes(due.soNo))!;
    expect(dueRow).toHaveAttribute('data-due-today', 'true');
    expect(dueRow).toHaveTextContent('Due today');
    const partly = rows.find((r) => r.textContent!.includes(later.soNo))!;
    expect(partly).toHaveTextContent(/Partly dispatched/i);
    expect(partly).toHaveTextContent('Pending 1,500');
    expect(plan).not.toHaveTextContent('Ganga Spinning Mills');
  });

  it('TC-S74-06 a >1% mismatch shows a warning; saving is allowed after confirming', async () => {
    const so = await confirmedSO(10000);
    const { user } = renderWithApp(`/sales/dispatches/new?so=${so.id}`, { role: 'SD' });
    await screen.findByTestId('page-dispatch-new');
    await waitFor(() => expect(screen.getByTestId('picked-total')).toHaveTextContent('10,000 kg'));
    await user.type(screen.getByLabelText(/Vehicle no/), 'UK06AB1234');
    await user.type(screen.getByLabelText(/Driver name/), 'Ramesh Kumar');
    await user.type(screen.getByLabelText('Tare (kg)'), '6000');
    await user.type(screen.getByLabelText('Gross (kg)'), '16300');
    const warn = await screen.findByTestId('weight-warning');
    expect(warn).toHaveTextContent('3.00%');
    const save = screen.getByRole('button', { name: /Save dispatch/ });
    expect(save).toBeDisabled();
    await user.click(within(warn).getByRole('checkbox'));
    await user.click(save);
    expect(await screen.findByTestId('page-dispatch')).toHaveTextContent('PLX/DN/26-27/0001');
    expect(Object.values(getDb().dispatches)[0]).toMatchObject({ net: 10300, weightWarning: true });
  });
});

describe('S-75 invoice screens', () => {
  async function invoicedTo(customerId: string, qty = 5000) {
    const so = await confirmedSO(qty, customerId);
    const d = await dispatchFifo(so.id, qty);
    return api.sales.createInvoice(d.id);
  }

  it('TC-S75-09 invoice view shows the IRN and QR placeholder labelled "Demo — not filed"', async () => {
    const inv = await invoicedTo('C-01');
    renderWithApp(`/sales/invoices/${inv.id}`, { role: 'SD' });
    const e = await screen.findByTestId('einvoice');
    expect(e).toHaveTextContent('Demo — not filed');
    expect(within(e).getByTestId('irn')).toHaveTextContent(inv.irn!);
    expect(within(e).getByTestId('qr-placeholder')).toBeInTheDocument();
    expect(screen.getByTestId('invoice-total')).toHaveTextContent('₹5,78,200.00');
    expect(screen.getByTestId('row-cgst')).toHaveTextContent('₹44,100.00');
    expect(screen.getByTestId('linked-gp')).toHaveTextContent('PLX/GPO/26-27/0001');
  });

  it('TC-S75-10 A4 print: logo, both GSTINs, bank placeholder, signature; app chrome hidden', async () => {
    const inv = await invoicedTo('C-02');
    const { container } = renderWithApp(`/sales/invoices/${inv.id}/print`, { role: 'SD' });
    const sheet = await screen.findByTestId('print-sheet');
    expect(sheet).toHaveTextContent('Tax Invoice');
    expect(sheet).toHaveTextContent(inv.invoiceNo);
    expect(within(sheet).getByTestId('supplier-gstin')).toHaveTextContent('05AAACP0000A1Z5');
    expect(within(sheet).getByTestId('customer-gstin')).toHaveTextContent(getDb().parties['C-02'].gstin!);
    expect(within(sheet).getByTestId('bank-details')).toHaveTextContent('IFSC');
    expect(sheet).toHaveTextContent('Authorised Signatory');
    expect(within(sheet).getByTestId('row-igst')).toHaveTextContent('₹88,200.00');
    expect(within(sheet).getByTestId('invoice-words')).toHaveTextContent('Rupees Five Lakh Seventy-Eight Thousand Two Hundred Only');
    expect(sheet.querySelector('svg, img')).not.toBeNull(); // logo
    // bare route: no app shell, only the print toolbar (hidden in print)
    expect(container.querySelector('nav[aria-label="Main"], aside')).toBeNull();
    expect(container.querySelector('.no-print')).not.toBeNull();
  });

  it('TC-S75-13 invoice list filtered to C-02: the footer totals equal the sum of the filtered rows', async () => {
    await invoicedTo('C-01', 1000);
    await invoicedTo('C-02', 2000);
    await invoicedTo('C-02', 500);
    const { user } = renderWithApp('/sales/invoices', { role: 'SD' });
    await screen.findByTestId('invoice-footer');
    await waitFor(() => expect(screen.getByLabelText('Customer')).toHaveTextContent('Kisan Fertilisers Ltd'));
    await user.selectOptions(screen.getByLabelText('Customer'), 'C-02');
    await waitFor(() => expect(screen.getByTestId('footer-taxable')).toHaveTextContent('₹2,45,000.00'));
    // 2,000 + 500 kg × ₹98 × 1.18 = 2,31,280 + 57,820
    expect(screen.getByTestId('footer-taxable')).toHaveTextContent('₹2,45,000.00');
    expect(screen.getByTestId('footer-total')).toHaveTextContent('₹2,89,100.00');
  });
});

describe('S-76 scrap screens', () => {
  it('TC-S76-01 "Sell scrap" opens a form whose buyer list has only SCRAP_BUYER customers', async () => {
    asRole('SK');
    const { user } = renderWithApp('/sales/scrap-sales', { role: 'SK' });
    await user.click(await screen.findByRole('button', { name: /Sell scrap/ }));
    const form = await screen.findByTestId('sell-scrap-form');
    const buyer = within(form).getByLabelText(/Scrap buyer/);
    await waitFor(() => expect(within(buyer).getAllByRole('option').length).toBeGreaterThan(1));
    const names = within(buyer).getAllByRole('option').map((o) => o.textContent);
    expect(names.some((n) => n?.includes('Rudrapur Plastic Recyclers'))).toBe(true);
    expect(names.some((n) => n?.includes('Himalaya Cement Works'))).toBe(false);
    // the form raises the sale
    await user.selectOptions(buyer, 'SB-01');
    await user.selectOptions(within(form).getByLabelText('Item 1'), 'SCRAP_LABELS_CAPS');
    await user.type(within(form).getByLabelText('Kg 1'), '1100');
    await user.clear(within(form).getByLabelText('₹/kg 1'));
    await user.type(within(form).getByLabelText('₹/kg 1'), '18');
    await user.click(screen.getByRole('button', { name: /Raise invoice/ }));
    const page = await screen.findByTestId('page-scrap-sale');
    expect(page).toHaveTextContent('PLX/SINV/26-27/0001');
    expect(page).toHaveTextContent('Awaiting approval');
  });

  it('?sell=1 (link from the Scrap Yard) opens the form directly', async () => {
    renderWithApp('/sales/scrap-sales?sell=1', { role: 'SK' });
    expect(await screen.findByTestId('sell-scrap-form')).toBeInTheDocument();
  });
});

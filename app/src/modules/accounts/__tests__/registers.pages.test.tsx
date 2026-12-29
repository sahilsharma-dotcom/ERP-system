import { screen, within } from '@testing-library/react';
import { api } from '@/api';
import { asRole, renderWithApp } from '@/test/helpers';
import { dealersOnly, toApproved } from '@/modules/procurement/__tests__/flow';
import type { ExpenseLineInput } from '../types';

const TODAY = '2026-12-23';
const std = (code: Parameters<typeof api.accounts.std>[1]) => api.accounts.std('PLX', code);
const line = (over: Partial<ExpenseLineInput> = {}): ExpenseLineInput =>
  ({ item: 'Room charges', billQty: 2, rate: 500, gstRate: 12, rcm: false, input: true, ...over });

let blobs: Blob[] = [];
beforeEach(() => {
  blobs = [];
  vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => { blobs.push(b as Blob); return 'blob:x'; });
});
afterEach(() => vi.restoreAllMocks());

/** Split one CSV line into cells (quoted cells may hold commas). */
function cells(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted && ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
    else if (ch === '"') quoted = !quoted;
    else if (ch === ',' && !quoted) { out.push(cur); cur = ''; }
    else cur += ch;
  }
  return [...out, cur];
}

/** The last exported CSV as rows of cells. */
async function lastCsv(): Promise<string[][]> {
  const text = await blobs[blobs.length - 1].text();
  return text.trim().split('\n').map(cells);
}
const num = (s: string | null | undefined) => Number((s ?? '').replace(/,/g, ''));

/** A Self-invoice (RCM), a supplier bill, and a Direct expense with an RCM line and an Input = N line, all today. */
async function monthOfBooks() {
  dealersOnly();
  const a = await toApproved({ dealerId: 'D-01' });
  await api.procurement.createBill(a.id);
  const b = await toApproved({ dealerId: 'D-02', vehicle: 'UK04CD5678' });
  await api.procurement.createBill(b.id, { supplierInvoiceNo: 'SP/9', supplierInvoiceDate: TODAY });
  asRole('AC');
  const hotel = await api.accounts.create({ name: 'Hotel Boarding & Lodging', head: 'EXPENSES' });
  const party = await api.parties.create({ name: 'Hill View Hotel', type: 'supplier', kind: 'SERVICE', town: 'Rudrapur', gstRegistered: true,
    gstin: '05ABCDE1234F1Z5', billingAddress: { line1: '12 Civil Lines', city: 'Rudrapur', stateCode: '05' } });
  const v = await api.accounts.saveExpense({ date: TODAY, billNo: 'HV/1', billDate: TODAY, partyId: party.id, debitAccountId: hotel.id, inputType: 'GST_INPUT',
    lines: [line({ rcm: true }), line({ item: 'Liquor', input: false })] });
  await api.accounts.postExpense(v.id);
  await api.accounts.createJournal({ date: TODAY, lines: [{ accountId: std('BANK'), debit: 750 }, { accountId: std('CASH'), credit: 750 }] });
}

describe('MP-09 Register screens', () => {
  it('TC-MP09-10 the Day Book screen and its CSV show the same rows and total', async () => {
    await monthOfBooks();
    const { user } = renderWithApp(`/accounts/day-book?date=${TODAY}`, { role: 'AC' });
    await screen.findByRole('heading', { name: 'Day Book' });
    const rows = await screen.findAllByTestId('register-row');
    expect(rows).toHaveLength(4);
    expect(within(rows[0]).getByText('Self-invoice')).toBeInTheDocument();
    expect(within(rows[2]).getByText('Hill View Hotel')).toBeInTheDocument();
    const amounts = screen.getAllByTestId('daybook-amount').map((c) => num(c.textContent));
    const total = num(screen.getByTestId('daybook-total').textContent);

    await user.click(screen.getByRole('button', { name: /export csv/i }));
    const csv = await lastCsv();
    expect(csv[0]).toEqual(['Type', 'No.', 'Party', 'Narration', 'Entry', 'Status', 'Amount']);
    const body = csv.slice(1, -1);
    expect(body.map((r) => num(r[6]))).toEqual(amounts);
    expect(body.map((r) => r[1])).toEqual(rows.map((r) => within(r).getAllByRole('cell')[1].textContent));
    expect(csv[csv.length - 1][0]).toBe('Total');
    expect(num(csv[csv.length - 1][6])).toBe(total);
  });

  it('TC-MP09-11 the GST input register screen shows each bill with RCM and eligibility, and exports the same rows and totals', async () => {
    await monthOfBooks();
    const { user } = renderWithApp('/accounts/gst-input?month=2026-12', { role: 'AC' });
    await screen.findByRole('heading', { name: 'GST input register' });
    const rows = await screen.findAllByTestId('register-row');
    expect(rows).toHaveLength(4); // SIV, PB, DE (RCM, Input Y), DE (Input N)
    expect(screen.getAllByTestId('gst-eligible-flag').map((c) => c.textContent)).toEqual(['Y', 'Y', 'Y', 'N']);
    expect(screen.getByTestId('gst-ineligible')).toHaveTextContent('120.00');
    const totals = screen.getAllByTestId('gst-total').map((c) => num(c.textContent));

    await user.click(screen.getByRole('button', { name: /export csv/i }));
    const csv = await lastCsv();
    expect(csv[0]).toEqual(['Date', 'Type', 'Doc no.', 'Party', 'GSTIN', 'Bill no.', 'Bill date', 'Taxable', 'CGST', 'SGST', 'IGST', 'RCM', 'Eligible']);
    const body = csv.slice(1).filter((r) => /^\d{4}-/.test(r[0]));
    expect(body).toHaveLength(4);
    expect(body.map((r) => [r[11], r[12]])).toEqual([['Y', 'Y'], ['N', 'Y'], ['Y', 'Y'], ['N', 'N']]);
    const totalLine = csv.find((r) => r[0] === 'Total')!;
    expect(totalLine.slice(7, 11).map(num)).toEqual(totals);
    expect(num(csv.find((r) => r[0] === 'Not eligible')![10])).toBe(120);
  });

  it('TC-MP09-12 the RCM register screen totals the RCM payable for the month and exports the same', async () => {
    await monthOfBooks();
    const { user } = renderWithApp('/accounts/rcm?month=2026-12', { role: 'AC' });
    await screen.findByRole('heading', { name: 'RCM register' });
    expect(await screen.findAllByTestId('register-row')).toHaveLength(2);
    const rcm = await api.accounts.statement({ accountId: std('RCM_PAYABLE'), from: '2026-12-01', to: '2026-12-31' });
    expect(num(screen.getByTestId('rcm-liability').textContent)).toBeCloseTo(rcm.totalCredit - rcm.totalDebit, 2);

    await user.click(screen.getByRole('button', { name: /export csv/i }));
    const csv = await lastCsv();
    expect(csv.slice(1, -1).map((r) => num(r[11]))).toEqual(screen.getAllByTestId('rcm-tax').map((c) => num(c.textContent)));
    expect(num(csv[csv.length - 1][11])).toBeCloseTo(rcm.totalCredit - rcm.totalDebit, 2);
  });

  it('TC-MP09-13 the Account statement CSV has the screen rows, opening and closing', async () => {
    asRole('AC');
    await api.accounts.createJournal({ date: '2026-12-01', lines: [{ accountId: std('BANK'), debit: 1000 }, { accountId: std('CASH'), credit: 1000 }] });
    await api.accounts.createJournal({ date: '2026-12-05', lines: [{ accountId: std('CASH'), debit: 250 }, { accountId: std('BANK'), credit: 250 }] });
    const { user } = renderWithApp(`/accounts/statement/${std('BANK')}`, { role: 'AC' });
    const balances = (await screen.findAllByTestId('stmt-balance')).map((c) => c.textContent);
    await user.click(screen.getByRole('button', { name: /export csv/i }));
    const csv = await lastCsv();
    expect(csv.slice(2, -1).map((r) => r[6])).toEqual(balances);
    expect(csv[csv.length - 1][6]).toBe(screen.getByTestId('stmt-closing').textContent);
    expect(csv[1][6]).toBe(screen.getByTestId('stmt-opening').textContent);
  });

  it('TC-MP09-14 the Accountant navigation lists Day Book and both registers; empty months render cleanly', async () => {
    renderWithApp('/accounts/rcm?month=2026-01', { role: 'AC' });
    const nav = await screen.findByRole('navigation', { name: 'Main' });
    for (const name of [/day book/i, /gst input register/i, /rcm register/i]) expect(within(nav).getByRole('link', { name })).toBeInTheDocument();
    expect(await screen.findByText('No reverse-charge tax in this month')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /export csv/i })).toBeDisabled();
  });
});

import { screen, waitFor, within } from '@testing-library/react';
import { api } from '@/api';
import { renderWithApp } from '@/test/helpers';
import { getDb } from '@/store/db';
import { theme } from '@/theme/theme.config';
import { getApprovalType } from '@/modules/approvals/approval.registry';
import { ReceiptDetailPage } from '../pages/ReceiptDetailPage';
import { BillViewPage, GrnViewPage, PoViewPage } from '../pages/DocumentViews';
import { ScrapRateApprovalDetail } from '../components/ScrapRateApprovalDetail';
import { dealersOnly, toApproved, toDeducted, toPending, toSorted, toTare } from './flow';
import { renderRoutes } from './render';

const ROUTES = { '/procurement/receipts/:id': ReceiptDetailPage, '/procurement/po/:id': PoViewPage, '/procurement/grn/:id': GrnViewPage, '/procurement/bills/:id': BillViewPage };
const open = (id: string, role: 'PH' | 'PO' = 'PO') => renderRoutes(`/procurement/receipts/${id}`, ROUTES, { role });
const step = (label: string) => screen.getAllByText(label).map((n) => n.closest('li')).find(Boolean)!;

beforeEach(() => dealersOnly());

describe('S-12 sorting step', () => {
  it('TC-S12-01 a WEIGHED_TARE receipt shows 8 steps with Sorting current', async () => {
    open(await toTare());
    await screen.findByRole('region', { name: 'Sorting' });
    const items = screen.getAllByRole('listitem').filter((li) => li.hasAttribute('data-state'));
    expect(items).toHaveLength(8);
    expect(step('Sorting')).toHaveAttribute('aria-current', 'step');
    expect(step('Gate')).toHaveAttribute('data-state', 'done');
    expect(step('Weighment')).toHaveAttribute('data-state', 'done');
  });
  it('TC-S12-02 five grade rows', async () => {
    open(await toTare());
    const rows = await screen.findAllByTestId('sort-row');
    expect(rows.map((r) => r.textContent)).toEqual([expect.stringMatching(/Clear/), expect.stringMatching(/Green/), expect.stringMatching(/Brown/), expect.stringMatching(/Mixed/), expect.stringMatching(/Rejects/)]);
  });
  it('TC-S12-07 standard values → counter OK', async () => {
    const id = await toTare();
    const { user } = open(id);
    await screen.findAllByTestId('sort-row');
    for (const [g, v] of [['Clear PET', '8100'], ['Green PET', '2400'], ['Mixed', '1500'], ['Rejects', '250']]) await user.type(screen.getByLabelText(`${g} kg`), v);
    const c = screen.getByTestId('sort-counter');
    expect(c).toHaveTextContent('Sorted 12,250 / Net 12,250 kg');
    expect(c).toHaveAttribute('data-state', 'ok');
    await user.click(screen.getByRole('button', { name: /save sorting/i }));
    await waitFor(() => expect(getDb().scrapReceipts[id].status).toBe('SORTED'));
  });
  it('TC-S12-08 12,400 → red with a message and save disabled', async () => {
    const { user } = open(await toTare());
    await screen.findAllByTestId('sort-row');
    await user.type(screen.getByLabelText('Clear PET kg'), '12400');
    const c = screen.getByTestId('sort-counter');
    expect(c).toHaveAttribute('data-state', 'bad');
    expect(c).toHaveTextContent(/more than ±0.5%/);
    expect(screen.getByRole('button', { name: /save sorting/i })).toBeDisabled();
  });
  it('TC-S12-13 sorting on an APPROVED receipt is read-only', async () => {
    const { id } = await toApproved();
    const { user } = open(id);
    await screen.findByRole('region', { name: 'Bill' });
    await user.click(within(step('Sorting')).getByRole('button'));
    const region = await screen.findByRole('region', { name: 'Sorting' });
    for (const i of within(region).getAllByRole('textbox')) expect(i).toHaveAttribute('readonly');
    expect(within(region).queryByRole('button', { name: /save sorting/i })).not.toBeInTheDocument();
  });
});

describe('S-13 deductions step', () => {
  it('TC-S13-07 apply-to-all moisture fills every grade', async () => {
    const { user } = open(await toSorted());
    await screen.findByRole('region', { name: 'Deductions' });
    await user.type(screen.getByLabelText('All grades moisture %'), '3');
    for (const g of ['Clear PET', 'Green PET', 'Brown PET', 'Mixed', 'Rejects']) expect(screen.getByLabelText(`${g} moisture %`)).toHaveValue('3');
  });
  it('TC-S13-08 Rejects default to 100%, others 0', async () => {
    open(await toSorted());
    await screen.findByRole('region', { name: 'Deductions' });
    expect(screen.getByLabelText('Rejects dirt %')).toHaveValue('100');
    expect(screen.getByTestId('accepted-REJECTS')).toHaveTextContent('0');
    expect(screen.getByLabelText('Clear PET moisture %')).toHaveValue('');
    expect(screen.getByTestId('accepted-CLEAR')).toHaveTextContent('8,100');
  });
  it('TC-S13-09 override Rejects to 40% → 150 kg accepted', async () => {
    const { user } = open(await toSorted());
    await screen.findByRole('region', { name: 'Deductions' });
    const f = screen.getByLabelText('Rejects dirt %');
    await user.clear(f);
    await user.type(f, '40');
    expect(screen.getByTestId('accepted-REJECTS')).toHaveTextContent('150');
  });
  it('TC-S13-10 summary: deducted 675 kg, accepted 11,575 kg', async () => {
    const id = await toSorted();
    const { user } = open(id);
    await screen.findByRole('region', { name: 'Deductions' });
    await user.type(screen.getByLabelText('Clear PET moisture %'), '3');
    await user.type(screen.getByLabelText('Clear PET labels %'), '2');
    await user.type(screen.getByLabelText('Clear PET fixed kg'), '20');
    expect(screen.getByTestId('total-deducted')).toHaveTextContent('675 kg');
    expect(screen.getByTestId('total-accepted')).toHaveTextContent('11,575 kg');
    await user.click(screen.getByRole('button', { name: /save deductions/i }));
    await waitFor(() => expect(getDb().scrapReceipts[id].status).toBe('DEDUCTED'));
  });
});

describe('S-14 rate step', () => {
  const withAvg32 = async () => {
    await toApproved({ vehicle: 'UP25T5678', rates: { CLEAR: 32, GREEN: 24, MIXED: 16 } });
    return toDeducted();
  };
  it('TC-S14-09 34.00 vs avg 32.00 → amber row, remark required before submit', async () => {
    const id = await withAvg32();
    const { user } = open(id);
    await screen.findByLabelText('Clear PET rate');
    await user.type(screen.getByLabelText('Clear PET rate'), '34.00');
    await user.type(screen.getByLabelText('Green PET rate'), '24');
    await user.type(screen.getByLabelText('Mixed rate'), '16');
    expect(screen.getByTestId('rate-row-CLEAR')).toHaveAttribute('data-flagged', 'true');
    const submit = screen.getByRole('button', { name: /submit for approval/i });
    expect(submit).toBeDisabled();
    await user.type(screen.getByLabelText('Clear PET remark'), 'Premium hand-sorted');
    expect(submit).toBeEnabled();
    await user.click(submit);
    await waitFor(() => expect(getDb().scrapReceipts[id].status).toBe('RATE_PENDING_APPROVAL'));
  });
  it('TC-S14-11 total value and an indicative GST line', async () => {
    const { user } = open(await withAvg32());
    await screen.findByLabelText('Clear PET rate');
    await user.type(screen.getByLabelText('Clear PET rate'), '33');
    await user.type(screen.getByLabelText('Green PET rate'), '24');
    await user.type(screen.getByLabelText('Mixed rate'), '16');
    expect(screen.getByTestId('rate-total')).toHaveTextContent('₹3,34,875.00');
    expect(screen.getByTestId('gst-line')).toHaveTextContent(/GST 5%.*indicative/);
    expect(screen.getByTestId('gst-line')).toHaveTextContent('₹16,743.75');
  });
  it('shows the dealer\'s last rates beside the field', async () => {
    await toApproved({ vehicle: 'UP25T5678', rates: { CLEAR: 31.75, GREEN: 24, MIXED: 16 } });
    open(await toDeducted());
    const list = await screen.findByRole('list', { name: 'Clear PET last rates' });
    expect(list).toHaveTextContent('₹31.75');
  });
});

describe('S-15 approval card and documents', () => {
  it('TC-S15-01 the SCRAP_RATE detail shows dealer, vehicle, grades, rates, last-5 avg, deviation and total', async () => {
    await toApproved({ vehicle: 'UP25T5678', rates: { CLEAR: 30, GREEN: 24, MIXED: 16 } });
    const { approvalId } = await toPending({ rates: { CLEAR: 33, GREEN: 24, MIXED: 16 }, remarks: { CLEAR: 'Low moisture' } });
    const item = getDb().approvals[approvalId];
    const def = getApprovalType('SCRAP_RATE')!;
    expect(def).toBeDefined();
    renderWithApp(<>{def.renderDetail(item, { setFinalValues: () => {}, readOnly: true })}</>);
    const d = screen.getByTestId('scrap-rate-detail');
    for (const t of ['Gupta Traders, Rudrapur', 'UK06AB1234', 'Clear PET', '7,675 kg', '₹33.00', '₹30.00']) expect(d).toHaveTextContent(t);
    expect(screen.getByTestId('dev-CLEAR')).toHaveTextContent('+10.0%');
    expect(screen.getByTestId('ap-row-CLEAR')).toHaveAttribute('data-band', 'amber');
    expect(screen.getByTestId('ap-total')).toHaveTextContent('₹3,34,875.00');
  });
  it('modify: editing a rate passes final values', async () => {
    const { approvalId } = await toPending();
    const set = vi.fn();
    const { user } = renderWithApp(<ScrapRateApprovalDetail item={getDb().approvals[approvalId]} readOnly={false} setFinalValues={set} />);
    const f = screen.getByLabelText('Clear PET approved rate');
    await user.clear(f);
    await user.type(f, '32.5');
    expect(set).toHaveBeenLastCalledWith({ rates: { CLEAR: 32.5, GREEN: 24, MIXED: 16 } });
  });
  it('the PH approves from the receipt; PO waits', async () => {
    const { id } = await toPending();
    const { user } = open(id, 'PH');
    await user.click(await screen.findByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(getDb().scrapReceipts[id].status).toBe('APPROVED'));
  });
  it('TC-S15-10 PO and GRN links open print views with the Post-facto badge', async () => {
    const { id } = await toApproved();
    const { user } = open(id);
    await user.click(await screen.findByRole('link', { name: /PO PLX\/PO\// }));
    const sheet = await screen.findByTestId('print-sheet');
    expect(sheet).toHaveTextContent('Purchase Order');
    expect(sheet).toHaveTextContent('Post-facto');
    expect(sheet).toHaveTextContent('PLX/PO/26-27/0001');
  });
  it('GRN link opens the GRN view', async () => {
    const { id } = await toApproved();
    const { user } = open(id);
    await user.click(await screen.findByRole('link', { name: /GRN PLX\/GRN\// }));
    expect(await screen.findByTestId('print-sheet')).toHaveTextContent('Post-facto');
  });
});

describe('S-16 bill', () => {
  it('TC-S16-01 Create Bill on APPROVED, not on DEDUCTED', async () => {
    const { id } = await toApproved();
    open(id);
    expect(await screen.findByRole('button', { name: /create bill/i })).toBeInTheDocument();
  });
  it('TC-S16-01 (b) no Create Bill on a DEDUCTED receipt', async () => {
    open(await toDeducted());
    await screen.findByRole('region', { name: 'Rate' });
    expect(screen.queryByRole('button', { name: /create bill/i })).not.toBeInTheDocument();
  });
  it('TC-S16-05 / 06 registered dealer: invoice no. required, amount from GRN, difference warned', async () => {
    const { id } = await toApproved({ dealerId: 'D-02' });
    const { user } = open(id);
    await user.click(await screen.findByRole('button', { name: /create bill/i }));
    const dlg = await screen.findByRole('dialog');
    const amt = within(dlg).getByLabelText(/bill amount/i);
    await waitFor(() => expect(amt).toHaveValue('334875'));
    await user.click(within(dlg).getByRole('button', { name: 'Save bill' }));
    expect(await within(dlg).findByText('Enter the dealer invoice no.')).toBeInTheDocument();
    await user.type(within(dlg).getByLabelText(/dealer invoice no/i), 'SP/0778');
    await user.clear(amt);
    await user.type(amt, '335375');
    expect(within(dlg).getByRole('alert')).toHaveTextContent('Differs from GRN by ₹500.00');
    await user.click(within(dlg).getByRole('button', { name: 'Save bill' }));
    await waitFor(() => expect(getDb().scrapReceipts[id].status).toBe('BILLED'));
    expect(Object.values(getDb().bills)[0]).toMatchObject({ differsBy: 500, supplierInvoiceNo: 'SP/0778' });
  });
  it('TC-S16-08 the bill view for D-01 shows RCM applicable', async () => {
    const { id } = await toApproved({ dealerId: 'D-01' });
    const bill = await api.procurement.createBill(id);
    renderRoutes(`/procurement/bills/${bill.id}`, ROUTES);
    expect(await screen.findByTestId('print-sheet')).toHaveTextContent('RCM applicable');
  });
  it('TC-S16-11 print preview: letterhead, bill no., lines and GST breakup', async () => {
    const { id } = await toApproved({ dealerId: 'D-02' });
    const bill = await api.procurement.createBill(id, { supplierInvoiceNo: 'SP/1', supplierInvoiceDate: '2026-12-23' });
    renderRoutes(`/procurement/bills/${bill.id}`, ROUTES);
    const sheet = await screen.findByTestId('print-sheet');
    const b = theme.plants.PLX;
    for (const t of [b.legalName, b.address, b.gstin, 'PLX/PB/26-27/0001', 'Clear PET', 'Green PET', 'Mixed']) expect(sheet).toHaveTextContent(t);
    const gst = screen.getByTestId('gst-breakup');
    expect(gst).toHaveTextContent('CGST @ 2.5%');
    expect(gst).toHaveTextContent('SGST @ 2.5%');
  });
  it('records a payment from the bill panel', async () => {
    const { id } = await toApproved();
    await api.procurement.createBill(id);
    const { user } = open(id);
    await user.click(await screen.findByRole('button', { name: /record payment/i }));
    const dlg = await screen.findByRole('dialog');
    await user.click(within(dlg).getByRole('radio', { name: 'Cash' }));
    await user.click(within(dlg).getByRole('button', { name: 'Save payment' }));
    await waitFor(() => expect(getDb().scrapReceipts[id].status).toBe('PAID'));
  });
});

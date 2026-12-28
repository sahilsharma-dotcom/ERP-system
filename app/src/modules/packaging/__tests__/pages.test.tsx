import type { ReactElement } from 'react';
import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AppProviders } from '@/app/AppProviders';
import { asRole, loadFixture, renderWithApp } from '@/test/helpers';
import { transact } from '@/store/db';
import { setSession } from '@/store/session';
import { createParty } from '@/modules/masters/parties.service';
import { DashboardPage } from '@/modules/dashboard/DashboardPage';
import { ShiftLogFormPage } from '@/modules/production/pages/ShiftLogFormPage';
import type { RoleCode } from '@/types';
import { convertPRtoPO, createGrn, createPR } from '../purchasing.service';
import { listProductionOrders } from '../pro.service';
import { PurchasingPage } from '../pages/PurchasingPage';
import { PoViewPage } from '../pages/PoViewPage';
import { GateInPoPage } from '../pages/GateInPoPage';
import { ProductionOrderPage } from '../pages/ProductionOrderPage';
import { FgGodownPage } from '../pages/FgGodownPage';
import { RmQcPage } from '../pages/RmQcPage';
import { ProOrderField } from '../components/ProOrderField';
import { logShift, opening, standardSo } from './proFixtures';

function renderAt(url: string, pattern: string, el: ReactElement, role: RoleCode = 'PH') {
  setSession({ plant: 'PLM', role });
  return render(<AppProviders><MemoryRouter initialEntries={[url]}><Routes><Route path={pattern} element={el} /></Routes></MemoryRouter></AppProviders>);
}

function po(qty = 10000, status?: 'PARTLY_RECEIVED' | 'CLOSED') {
  asRole('PO', 'PLM');
  const s = createParty({ type: 'supplier', kind: 'RM_SUPPLIER', name: 'Kumaon Polymers', town: 'Rudrapur', gstRegistered: true, gstin: '05AAKCK4821M1Z3' });
  const pr = createPR({ itemId: 'PP_RAFFIA', qty, requiredBy: '2026-12-30' });
  const p = convertPRtoPO(pr.id, { supplierId: s.id, rate: 98.5, gstRate: 18, deliveryDate: '2026-12-29', terms: 'Delivery at Kashipur works, freight included' });
  if (status) {
    asRole('SK', 'PLM');
    createGrn({ poId: p.id, lines: [{ itemId: 'PP_RAFFIA', qty: status === 'CLOSED' ? qty : qty / 2 }] });
  }
  return p;
}

describe('S-60 PLM screens', () => {
  it('TC-S60-10 PLM dashboard shows PLM stages; the shift-log machine list is PLM machines only', async () => {
    loadFixture('laminators', { plant: 'PLM' });
    const { unmount } = renderWithApp(<DashboardPage />, { plant: 'PLM', role: 'PH' });
    const flow = await screen.findByTestId('stage-flow');
    for (const n of ['Mixing', 'Tape Extrusion', 'Circular Looms', 'Printing', 'Cutting & Stitching', 'Baling']) expect(within(flow).getByText(n)).toBeInTheDocument();
    expect(within(flow).queryByText('Hot Wash')).toBeNull();
    unmount();
    renderWithApp(<ShiftLogFormPage />, { plant: 'PLM', role: 'SS' });
    const sel = await screen.findByLabelText('Machine');
    await waitFor(() => expect(within(sel).getAllByRole('option').length).toBeGreaterThan(50));
    const labels = within(sel).getAllByRole('option').map((o) => o.textContent ?? '');
    expect(labels.some((l) => /Tape Line 1/.test(l))).toBe(true);
    expect(labels.some((l) => /Wash Line/.test(l))).toBe(false);
  });
});

describe('S-61 PO list and print', () => {
  it('TC-S61-05 the PO list shows Open / Partly received / Closed chips', async () => {
    po(10000);
    po(10000, 'PARTLY_RECEIVED');
    po(10000, 'CLOSED');
    renderWithApp(<PurchasingPage />, { plant: 'PLM', role: 'PO' });
    expect(await screen.findAllByText('Open')).not.toHaveLength(0);
    expect(screen.getByText(/^Partly received$/i, { selector: 'span' })).toBeInTheDocument();
    expect(screen.getAllByText('Closed').length).toBeGreaterThan(0);
  });

  it('TC-S61-06 PO print preview: supplier, lines, GST, delivery date and terms', async () => {
    const p = po(20000);
    renderAt(`/purchasing/po/${p.id}`, '/purchasing/po/:id', <PoViewPage />);
    const sheet = await screen.findByTestId('print-sheet');
    expect(within(sheet).getByTestId('po-supplier')).toHaveTextContent('Kumaon Polymers');
    expect(sheet).toHaveTextContent('PP raffia granules PPRF02LA');
    expect(sheet).toHaveTextContent('20,000 kg');
    expect(sheet).toHaveTextContent('₹19,70,000.00');
    expect(sheet).toHaveTextContent('CGST');
    expect(sheet).toHaveTextContent('₹23,24,600.00');
    expect(sheet).toHaveTextContent('29-Dec-2026');
    expect(within(sheet).getByTestId('po-terms')).toHaveTextContent('Delivery at Kashipur works');
  });

  it('TC-S61-07 (C) no Post-facto badge on a normal PO; a scrap PO keeps its badge in the list', async () => {
    const p = po(20000);
    const { unmount } = renderAt(`/purchasing/po/${p.id}`, '/purchasing/po/:id', <PoViewPage />);
    const sheet = await screen.findByTestId('print-sheet');
    expect(sheet).not.toHaveTextContent('Post-facto');
    unmount();
    transact((db) => { db.purchaseOrders.scrap = { ...p, id: 'scrap', poNo: 'PLM/PO/26-27/0099', postFacto: true, status: 'CLOSED' }; });
    renderWithApp(<PurchasingPage />, { plant: 'PLM', role: 'PO' });
    const row = (await screen.findByText('PLM/PO/26-27/0099')).closest('tr')!;
    expect(within(row).getByText('Post-facto')).toBeInTheDocument();
    const normal = screen.getByText(p.poNo).closest('tr')!;
    expect(within(normal).queryByText('Post-facto')).toBeNull();
  });
});

describe('S-62 gate IN against PO', () => {
  it('TC-S62-01 Against PO mode lists only OPEN / PARTLY_RECEIVED POs of this plant', async () => {
    const a = po(10000);
    const b = po(10000, 'PARTLY_RECEIVED');
    const c = po(10000, 'CLOSED');
    renderWithApp(<GateInPoPage />, { plant: 'PLM', role: 'GS' });
    expect(await screen.findByRole('radio', { name: 'Against PO' })).toBeInTheDocument();
    const opts = await screen.findAllByTestId('gate-po-option');
    const text = opts.map((o) => o.textContent).join(' ');
    expect(opts).toHaveLength(2);
    expect(text).toContain(a.poNo);
    expect(text).toContain(b.poNo);
    expect(text).not.toContain(c.poNo);
  });

  it('gate in creates the pass for the picked PO', async () => {
    const a = po(10000);
    const { user } = renderWithApp(<GateInPoPage />, { plant: 'PLM', role: 'GS' });
    await user.click(await screen.findByTestId('gate-po-option'));
    await user.type(screen.getByLabelText(/Vehicle no/), 'UK06AB1234');
    await user.click(screen.getByRole('button', { name: 'Truck in against PO' }));
    expect(await screen.findByRole('status')).toHaveTextContent('UK06AB1234 is inside');
    expect(a.id).toBeTruthy();
  });
});

describe('S-63 production order screen', () => {
  const open = () => {
    asRole('PH', 'PLM');
    standardSo();
    const pro = listProductionOrders()[0];
    return { pro, r: renderAt(`/packaging/orders/${pro.id}`, '/packaging/orders/:id', <ProductionOrderPage />) };
  };

  it('TC-S63-04 shows size, GSM, colour, laminated, colours, artwork and "10,000 bags = 20 bales"', async () => {
    open();
    const spec = await screen.findByTestId('bag-spec');
    expect(spec).toHaveTextContent('600×740 mm');
    expect(spec).toHaveTextContent('70 GSM');
    expect(spec).toHaveTextContent('White');
    expect(spec).toHaveTextContent(/Laminated\s*Yes/);
    expect(spec).toHaveTextContent('2 colours');
    expect(screen.getByTestId('artwork')).toHaveTextContent('ART-HCW-01');
    expect(screen.getByTestId('pro-qty')).toHaveTextContent('10,000 bags = 20 bales');
  });

  it('TC-S63-06 plain fabric 400 kg → shortfall 221.6 kg in red with "Plan on looms"', async () => {
    asRole('PH', 'PLM');
    opening('FABRIC', 400, 'WIP', 'FAB_24_70_NAT');
    open();
    const mc = await screen.findByTestId('material-check');
    expect(mc).toHaveAttribute('data-state', 'short');
    const sf = within(mc).getByTestId('shortfall');
    expect(sf).toHaveTextContent('221.6 kg');
    expect(sf).toHaveTextContent('Plan on looms');
    expect(sf.className).toMatch(/text-bad/);
  });

  it('TC-S63-07 plain fabric 700 kg → material check OK (green)', async () => {
    asRole('PH', 'PLM');
    opening('FABRIC', 700, 'WIP', 'FAB_24_70_NAT');
    open();
    const mc = await screen.findByTestId('material-check');
    expect(mc).toHaveAttribute('data-state', 'ok');
    expect(mc).toHaveTextContent('OK');
    expect(within(mc).queryByTestId('shortfall')).toBeNull();
  });

  it('TC-S63-08 progress bar: Fabric → Lamination → Printing → Stitching → Baled, each done / required', async () => {
    asRole('PH', 'PLM');
    standardSo();
    const pro = listProductionOrders()[0];
    opening('LAM_FABRIC', 2000);
    logShift('PR-01', { itemId: 'LAM_FABRIC', kg: 260 }, { itemId: 'PRINTED_FABRIC', kg: 250, pieces: 4000 }, pro.id);
    renderAt(`/packaging/orders/${pro.id}`, '/packaging/orders/:id', <ProductionOrderPage />);
    const bar = await screen.findByTestId('pro-progress');
    const items = within(bar).getAllByRole('listitem');
    expect(items.map((li) => li.getAttribute('data-testid'))).toEqual(['progress-FABRIC', 'progress-LAMINATION', 'progress-PRINTING', 'progress-STITCHING', 'progress-BALED']);
    expect(screen.getByTestId('progress-PRINTING-text')).toHaveTextContent('4,000 / 10,000 bags');
    expect(screen.getByTestId('progress-FABRIC-text')).toHaveTextContent('0.0 / 621.6 kg');
  });

  it('TC-S63-10 the "Against production order" field lists open PROs for Printing 1, hidden for a Tape Line', async () => {
    asRole('PH', 'PLM');
    standardSo();
    const { unmount } = renderWithApp(<ProOrderField machineId="PLM-PR-01" value="" onChange={() => {}} />, { plant: 'PLM', role: 'SS' });
    const sel = await screen.findByLabelText('Against production order');
    expect(within(sel).getByRole('option', { name: /PLM\/PRO\/26-27\/0001/ })).toBeInTheDocument();
    unmount();
    renderWithApp(<ProOrderField machineId="PLM-TL-01" value="" onChange={() => {}} />, { plant: 'PLM', role: 'SS' });
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByLabelText('Against production order')).toBeNull();
  });
});

describe('S-64 FG Godown', () => {
  it('TC-S64-03 reserved stock shows "Reserved: SO no."; free and reserved totals are separate', async () => {
    asRole('PH', 'PLM');
    const so = standardSo();
    const pro = listProductionOrders()[0];
    opening('BAGS_LOOSE', 1000);
    opening('CEMENT_BAG_50_PRINTED', 1500, 'FG_GODOWN');
    opening('SUGAR_BAG_50', 2500, 'FG_GODOWN');
    logShift('BL-01', { itemId: 'BAGS_LOOSE', kg: 260 }, { itemId: 'CEMENT_BAG_50_PRINTED', kg: 248.8, pieces: 4000 }, pro.id);
    renderWithApp(<FgGodownPage />, { plant: 'PLM', role: 'SK' });
    const card = await screen.findByTestId('fg-CEMENT_BAG_50_PRINTED');
    expect(within(card).getByText(`Reserved: ${so.soNo}`)).toBeInTheDocument();
    expect(screen.getByTestId('total-free')).toHaveTextContent('4,000 bags free');
    expect(screen.getByTestId('total-reserved')).toHaveTextContent('4,000 bags reserved');
    expect(within(screen.getByTestId('fg-SUGAR_BAG_50')).queryByText(/Reserved:/)).toBeNull();
  });
});

describe('S-31 raw material QC screen', () => {
  it('TC-S31-01 a QC-pending GRN is under the "Raw material" tab, not under "Lots"', async () => {
    po(10000, 'PARTLY_RECEIVED');
    const user = userEvent.setup();
    renderAt('/quality/rm-checks', '/quality/rm-checks', <RmQcPage />, 'QC');
    const rm = await screen.findByTestId('tab-rm');
    expect(await within(rm).findByText('PP raffia granules PPRF02LA')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: /Lots/ }));
    const lots = await screen.findByTestId('tab-lots');
    expect(lots).toHaveTextContent('0 production lots pending');
    expect(lots).not.toHaveTextContent('PP raffia');
  });

  it('Pass from the raw material tab releases the GRN', async () => {
    po(10000, 'PARTLY_RECEIVED');
    const user = userEvent.setup();
    renderAt('/quality/rm-checks', '/quality/rm-checks', <RmQcPage />, 'QC');
    await user.click(await screen.findByRole('button', { name: /Pass/ }));
    await waitFor(() => expect(screen.queryByTestId('rm-qc-card')).toBeNull());
  });
});

import { api } from '@/api';
import { asRole, loadFixture } from '@/test/helpers';
import { loadFreshStart } from '@/data/fixtures';
import { setSession } from '@/store/session';
import { ROLES } from '@/app/roles';
import { STORAGE_KEY, useAppStore } from '@/store/db';

const party = (name: string, type: 'supplier' | 'customer', kind: 'SERVICE' | 'CUSTOMER' | 'SCRAP_BUYER' | 'SCRAP_DEALER') =>
  api.parties.create({ name, type, kind, town: 'Rudrapur', gstRegistered: false });

describe('Accounts foundation (api.accounts)', () => {
  it('TC-MP01-01 Accountant role (AC, desktop) exists', () => {
    expect(ROLES.find((r) => r.code === 'AC')).toMatchObject({ name: 'Accountant', device: 'desktop' });
  });

  it('TC-MP01-02 chart of accounts lists every head with the seeded standard accounts', async () => {
    const heads = await api.accounts.heads();
    expect(heads.map((h) => h.label)).toEqual([
      'Expenses', 'Income', 'Assets', 'Liabilities', 'Bank & Cash', 'Duties & Taxes', 'Sundry Debtors', 'Sundry Creditors',
    ]);
    const names = (await api.accounts.list()).map((a) => a.name);
    for (const n of ['Cash', 'Bank', 'CGST Input', 'SGST Input', 'IGST Input', 'CGST Output', 'SGST Output', 'IGST Output', 'RCM Payable', 'Purchases', 'Sales', 'Scrap Sales']) {
      expect(names).toContain(n);
    }
    const cash = (await api.accounts.list({ q: 'cash' })).find((a) => a.name === 'Cash');
    expect(cash?.head).toBe('BANK_CASH');
  });

  it('TC-MP01-03 every Party shows as a Sundry Creditor or Debtor and follows renames', async () => {
    const sup = await party('Kumaon Transport', 'supplier', 'SERVICE');
    const cus = await party('Doon Fibres', 'customer', 'CUSTOMER');
    const buyer = await party('Haldwani Kabadi', 'customer', 'SCRAP_BUYER');
    const creditors = await api.accounts.list({ head: 'SUNDRY_CREDITORS' });
    const debtors = await api.accounts.list({ head: 'SUNDRY_DEBTORS' });
    expect(creditors.map((a) => a.name)).toContain('Kumaon Transport');
    expect(debtors.map((a) => a.name)).toEqual(expect.arrayContaining(['Doon Fibres', 'Haldwani Kabadi']));
    expect(debtors.find((a) => a.partyId === buyer.id)).toBeTruthy();

    await api.parties.update(sup.id, { name: 'Kumaon Roadways' });
    const acc = await api.accounts.get(api.accounts.partyAccountId(sup.id));
    expect(acc.name).toBe('Kumaon Roadways');
    expect(acc.head).toBe('SUNDRY_CREDITORS');
    expect(cus).toBeTruthy();
  });

  it('TC-MP01-04 an expense account can be added, searched by name or head, and deactivated', async () => {
    asRole('AC');
    const hotel = await api.accounts.create({ name: 'Hotel Boarding & Lodging', head: 'EXPENSES' });
    expect((await api.accounts.list({ q: 'hotel' })).map((a) => a.id)).toEqual([hotel.id]);
    expect((await api.accounts.list({ q: 'expenses' })).map((a) => a.id)).toContain(hotel.id);
    await expect(api.accounts.create({ name: 'hotel boarding & lodging', head: 'EXPENSES' })).rejects.toMatchObject({ code: 'VALIDATION' });

    await api.accounts.deactivate(hotel.id);
    expect((await api.accounts.list({ q: 'hotel' }))).toHaveLength(0);
    expect((await api.accounts.list({ q: 'hotel', includeInactive: true }))[0]).toMatchObject({ id: hotel.id, active: false });
    expect((await api.accounts.get(hotel.id)).name).toBe('Hotel Boarding & Lodging');
    await expect(api.accounts.createJournal({
      date: '2026-12-20', lines: [{ accountId: hotel.id, debit: 100 }, { accountId: api.accounts.std('PLX', 'CASH'), credit: 100 }],
    })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('TC-MP01-05 a role outside Accounts cannot add accounts', async () => {
    asRole('GS');
    await expect(api.accounts.create({ name: 'Freight Inward', head: 'EXPENSES' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('TC-MP01-06 a Journal voucher refuses to save unless debits equal credits', async () => {
    asRole('AC');
    const cash = api.accounts.std('PLX', 'CASH');
    const bank = api.accounts.std('PLX', 'BANK');
    await expect(api.accounts.createJournal({ date: '2026-12-20', lines: [{ accountId: cash, debit: 500 }, { accountId: bank, credit: 400 }] }))
      .rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/debits.*credits/i) });
    await expect(api.accounts.createJournal({ date: '2026-12-20', lines: [{ accountId: cash, debit: 500 }] })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(api.accounts.createJournal({ date: '2026-12-20', lines: [{ accountId: cash, debit: 500, credit: 500 }, { accountId: bank, credit: 0 }] })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await api.accounts.vouchers()).toHaveLength(0);

    const jv = await api.accounts.createJournal({
      date: '2026-12-20', narration: 'Cash deposited and petty cash split',
      lines: [{ accountId: bank, debit: 300 }, { accountId: api.accounts.std('PLX', 'PURCHASES'), debit: 200.5 }, { accountId: cash, credit: 500.5 }],
    });
    expect(jv.status).toBe('POSTED');
    expect(jv.lines).toHaveLength(3);
  });

  it('TC-MP01-07 posted Journal vouchers are numbered per plant, type and financial year', async () => {
    asRole('AC');
    const lines = (p: 'PLX' | 'PLM') => [{ accountId: api.accounts.std(p, 'BANK'), debit: 10 }, { accountId: api.accounts.std(p, 'CASH'), credit: 10 }];
    expect((await api.accounts.createJournal({ date: '2026-12-20', lines: lines('PLX') })).no).toBe('PLX/JV/26-27/0001');
    expect((await api.accounts.createJournal({ date: '2026-12-21', lines: lines('PLX') })).no).toBe('PLX/JV/26-27/0002');
    expect((await api.accounts.createJournal({ date: '2027-04-02', lines: lines('PLX') })).no).toBe('PLX/JV/27-28/0001');
    asRole('AC', 'PLM');
    expect((await api.accounts.createJournal({ date: '2026-12-20', lines: lines('PLM') })).no).toBe('PLM/JV/26-27/0001');
  });

  it('TC-MP01-08 Account statement shows opening, running and closing balance with voucher links', async () => {
    asRole('AC');
    const cash = api.accounts.std('PLX', 'CASH');
    const bank = api.accounts.std('PLX', 'BANK');
    const jv = (date: string, amt: number, dr = bank, cr = cash) => api.accounts.createJournal({ date, lines: [{ accountId: dr, debit: amt }, { accountId: cr, credit: amt }] });
    await jv('2026-12-01', 1000);
    await jv('2026-12-05', 250, cash, bank);
    const third = await jv('2026-12-10', 400);
    await jv('2026-12-20', 50);

    const s = await api.accounts.statement({ accountId: bank, from: '2026-12-05', to: '2026-12-15' });
    expect(s.account.name).toBe('Bank');
    expect(s.opening).toBe(1000);
    expect(s.rows.map((r) => [r.debit, r.credit, r.balance])).toEqual([[0, 250, 750], [400, 0, 1150]]);
    expect(s.closing).toBe(1150);
    expect(s.rows[1]).toMatchObject({ voucherNo: third.no, href: `/accounts/vouchers/${third.id}` });

    const all = await api.accounts.statement({ accountId: cash });
    expect(all.opening).toBe(0);
    expect(all.closing).toBe(-1200);
  });

  it('TC-MP01-09 a party account statement picks up journal lines against that party', async () => {
    asRole('AC');
    const sup = await party('Kumaon Transport', 'supplier', 'SERVICE');
    const acc = api.accounts.partyAccountId(sup.id);
    await api.accounts.createJournal({ date: '2026-12-10', lines: [{ accountId: api.accounts.std('PLX', 'PURCHASES'), debit: 900 }, { accountId: acc, credit: 900 }] });
    const s = await api.accounts.statement({ accountId: acc });
    expect(s.account.name).toBe('Kumaon Transport');
    expect(s.closing).toBe(-900);
  });

  it('TC-MP01-10 accounts data is per plant: PLM never sees PLX accounts or vouchers', async () => {
    asRole('AC');
    const hotel = await api.accounts.create({ name: 'Hotel Boarding & Lodging', head: 'EXPENSES' });
    const jv = await api.accounts.createJournal({ date: '2026-12-20', lines: [{ accountId: hotel.id, debit: 10 }, { accountId: api.accounts.std('PLX', 'CASH'), credit: 10 }] });
    asRole('AC', 'PLM');
    expect((await api.accounts.list({ q: 'hotel' }))).toHaveLength(0);
    await expect(api.accounts.get(hotel.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(api.accounts.voucher(jv.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(await api.accounts.vouchers()).toHaveLength(0);
    await expect(api.accounts.createJournal({ date: '2026-12-20', lines: [{ accountId: hotel.id, debit: 10 }, { accountId: api.accounts.std('PLM', 'CASH'), credit: 10 }] }))
      .rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await api.accounts.statement({ accountId: api.accounts.std('PLM', 'CASH') })).rows).toHaveLength(0);
  });

  it('TC-MP01-11 Fresh start keeps the Account master but clears vouchers and postings', async () => {
    loadFixture('demo', { role: 'AC' });
    const cash = api.accounts.std('PLX', 'CASH');
    const bank = api.accounts.std('PLX', 'BANK');
    await api.accounts.createJournal({ date: '2026-12-20', lines: [{ accountId: bank, debit: 10 }, { accountId: cash, credit: 10 }] });
    const chart = (await api.accounts.list({ includeInactive: true })).map((a) => a.id);
    loadFreshStart();
    setSession({ plant: 'PLX', role: 'AC' });
    expect((await api.accounts.list({ includeInactive: true })).map((a) => a.id)).toEqual(chart);
    expect(await api.accounts.vouchers()).toHaveLength(0);
    expect((await api.accounts.statement({ accountId: cash })).rows).toHaveLength(0);
    const jv = await api.accounts.createJournal({ date: '2026-12-20', lines: [{ accountId: bank, debit: 10 }, { accountId: cash, credit: 10 }] });
    expect(jv.no).toBe('PLX/JV/26-27/0001');
  });

  it('TC-MP01-16 a browser saved before Accounts existed still opens Accounts', async () => {
    const db = { ...useAppStore.getState().db } as Record<string, unknown>;
    for (const c of ['accounts', 'costCentres', 'vouchers', 'postings']) delete db[c];
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ state: { db, session: { plant: 'PLX', role: 'AC' } }, version: 1 }));
    await useAppStore.persist.rehydrate();
    expect(await api.accounts.vouchers()).toHaveLength(0);
    expect((await api.accounts.statement({ accountId: api.accounts.partyAccountId('none') }).catch((e) => e)).code).toBe('NOT_FOUND');
    expect((await api.accounts.list()).filter((a) => a.kind === 'LEDGER')).toHaveLength(0);
  });
});

describe('MP-RV Source links', () => {
  it('TC-MPRV-16 api.accounts.sourceLink gives the screen of every posting source type, and nothing for an unknown one', () => {
    for (const t of ['JV', 'DE', 'PV', 'RV', 'DBN', 'CRN']) expect(api.accounts.sourceLink(t, 'v1')).toBe('/accounts/vouchers/v1');
    expect(api.accounts.sourceLink('PB', 'b1')).toBe('/procurement/bills/b1');
    expect(api.accounts.sourceLink('SIV', 'b1')).toBe('/procurement/bills/b1');
    expect(api.accounts.sourceLink('INV', 'i1')).toBe('/sales/invoices/i1');
    expect(api.accounts.sourceLink('SINV', 'i1')).toBe('/sales/invoices/i1');
    expect(api.accounts.sourceLink('XYZ', 'x')).toBeUndefined();
  });
});

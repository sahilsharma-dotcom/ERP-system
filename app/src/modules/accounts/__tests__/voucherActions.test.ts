import { api } from '@/api';
import { asRole } from '@/test/helpers';
import type { ExpenseLineInput } from '../types';

const line = (over: Partial<ExpenseLineInput> = {}): ExpenseLineInput =>
  ({ item: 'Room charges', hsnSac: '996311', unit: 'NOS', nos: 1, billQty: 2, rate: 500, gstRate: 12, rcm: false, input: true, ...over });

const vendor = (name: string, gstin: string) =>
  api.parties.create({ name, type: 'supplier', kind: 'SERVICE', town: 'Rudrapur', gstRegistered: true, gstin,
    billingAddress: { line1: '12 Civil Lines', city: 'Rudrapur', stateCode: gstin.slice(0, 2) } });

const stmt = (accountId: string) => api.accounts.statement({ accountId });
const std = (code: Parameters<typeof api.accounts.std>[1]) => api.accounts.std('PLX', code);

async function setup() {
  const hotel = await api.accounts.create({ name: 'Hotel Boarding & Lodging', head: 'EXPENSES', hsnSac: '996311', gstRate: 12 });
  const party = await vendor('Hill View Hotel', '05ABCDE1234F1Z5');
  const draft = (over: Record<string, unknown> = {}) => ({
    date: '2026-12-20', billNo: 'HV/101', billDate: '2026-12-18', partyId: party.id, debitAccountId: hotel.id,
    inputType: 'GST_INPUT' as const, lines: [line()], ...over,
  });
  /** Dr Hotel 1000, Dr CGST 60, Dr SGST 60, Cr party 1120. */
  const posted = async (over: Record<string, unknown> = {}) => api.accounts.postExpense((await api.accounts.saveExpense(draft(over))).id);
  return { hotel, party, partyAcc: api.accounts.partyAccountId(party.id), draft, posted };
}

describe('MP-05 Voucher actions', () => {
  beforeEach(() => asRole('AC'));

  describe('cancel', () => {
    it('TC-MP05-01 cancelling a posted voucher needs a reason and writes reversing postings; both entries stay visible and net to zero', async () => {
      const { hotel, partyAcc, posted } = await setup();
      const v = await posted();
      await expect(api.accounts.cancelVoucher(v.id, '  ')).rejects.toMatchObject({ code: 'VALIDATION' });

      const c = await api.accounts.cancelVoucher(v.id, 'Booked against the wrong vendor');
      expect(c).toMatchObject({ status: 'CANCELLED', no: 'PLX/DE/26-27/0001', cancelled: { reason: 'Booked against the wrong vendor', by: 'AC' } });

      for (const acc of [hotel.id, partyAcc, std('CGST_IN')]) {
        const s = await stmt(acc);
        expect(s.closing).toBe(0);
        expect(s.rows).toHaveLength(2);
        expect(s.rows.every((r) => r.voucherNo === 'PLX/DE/26-27/0001')).toBe(true);
      }
      const party = await stmt(partyAcc);
      expect(party.rows[0]).toMatchObject({ credit: 1120, debit: 0 });
      expect(party.rows[1]).toMatchObject({ debit: 1120, credit: 0, narration: 'Cancelled: Booked against the wrong vendor' });
    });

    it('TC-MP05-02 only a posted voucher can be cancelled, and only once', async () => {
      const { draft, posted } = await setup();
      const open = await api.accounts.saveExpense(draft({ billNo: 'HV/200' }));
      await expect(api.accounts.cancelVoucher(open.id, 'x')).rejects.toMatchObject({ code: 'INVALID_TRANSITION' });
      const v = await posted();
      await api.accounts.cancelVoucher(v.id, 'Duplicate');
      await expect(api.accounts.cancelVoucher(v.id, 'Again')).rejects.toMatchObject({ code: 'INVALID_TRANSITION' });
    });

    it('TC-MP05-03 a cancelled bill no longer blocks re-booking the same Bill No', async () => {
      const { posted } = await setup();
      const v = await posted();
      await api.accounts.cancelVoucher(v.id, 'Wrong rate');
      await expect(posted()).resolves.toMatchObject({ status: 'POSTED', no: 'PLX/DE/26-27/0002' });
    });

    it('TC-MP05-04 a Journal voucher can be cancelled too', async () => {
      const jv = await api.accounts.createJournal({ date: '2026-12-21', lines: [
        { accountId: std('BANK'), debit: 500 }, { accountId: std('CASH'), credit: 500 },
      ] });
      await api.accounts.cancelVoucher(jv.id, 'Entered twice');
      expect((await stmt(std('BANK'))).closing).toBe(0);
      expect((await stmt(std('CASH'))).rows).toHaveLength(2);
    });

    it('TC-MP05-05 cancelling needs the Accountant or Plant Head', async () => {
      const { posted } = await setup();
      const v = await posted();
      asRole('GS');
      await expect(api.accounts.cancelVoucher(v.id, 'x')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    });
  });

  describe('debit and credit notes', () => {
    it('TC-MP05-07 a Debit note against a posted voucher is numbered DBN, references the original and posts the reverse direction', async () => {
      const { hotel, partyAcc, posted } = await setup();
      const v = await posted();
      const dn = await api.accounts.raiseNote(v.id, { type: 'DBN', date: '2026-12-22', amount: 112, narration: 'Short supply: 1 room night' });
      expect(dn).toMatchObject({ type: 'DBN', status: 'POSTED', no: 'PLX/DBN/26-27/0001', origin: { type: 'DE', id: v.id, no: 'PLX/DE/26-27/0001' } });
      expect((await stmt(partyAcc)).closing).toBe(-1008);
      expect((await stmt(hotel.id)).closing).toBe(900);
      expect((await stmt(std('CGST_IN'))).closing).toBe(54);
      expect((await stmt(std('SGST_IN'))).closing).toBe(54);
      const row = (await stmt(partyAcc)).rows[1];
      expect(row).toMatchObject({ voucherNo: 'PLX/DBN/26-27/0001', debit: 112, href: `/accounts/vouchers/${dn.id}` });
    });

    it('TC-MP05-08 a Credit note is numbered CRN; notes together cannot exceed the original amount', async () => {
      const { posted } = await setup();
      const v = await posted();
      const cn = await api.accounts.raiseNote(v.id, { type: 'CRN', date: '2026-12-22', amount: 1000 });
      expect(cn.no).toBe('PLX/CRN/26-27/0001');
      await expect(api.accounts.raiseNote(v.id, { type: 'DBN', date: '2026-12-22', amount: 120.01 })).rejects.toMatchObject({ code: 'VALIDATION', details: { field: 'amount' } });
      await expect(api.accounts.raiseNote(v.id, { type: 'DBN', date: '2026-12-22', amount: 0 })).rejects.toMatchObject({ code: 'VALIDATION' });
      await expect(api.accounts.raiseNote(v.id, { type: 'DBN', date: '2026-12-22', amount: 120 })).resolves.toMatchObject({ no: 'PLX/DBN/26-27/0001' });
    });

    it('TC-MP05-09 notes need a posted original that is not itself a note, dated on or after it', async () => {
      const { draft, posted } = await setup();
      const open = await api.accounts.saveExpense(draft({ billNo: 'HV/400' }));
      await expect(api.accounts.raiseNote(open.id, { type: 'DBN', date: '2026-12-22', amount: 10 })).rejects.toMatchObject({ code: 'INVALID_TRANSITION' });
      const v = await posted();
      await expect(api.accounts.raiseNote(v.id, { type: 'DBN', date: '2026-12-19', amount: 10 })).rejects.toMatchObject({ code: 'VALIDATION', details: { field: 'date' } });
      const dn = await api.accounts.raiseNote(v.id, { type: 'DBN', date: '2026-12-22', amount: 10 });
      await expect(api.accounts.raiseNote(dn.id, { type: 'CRN', date: '2026-12-22', amount: 5 })).rejects.toMatchObject({ code: 'VALIDATION' });
    });

    it('TC-MP05-10 the original lists its notes and its net amount after notes; a cancelled note no longer counts', async () => {
      const { posted } = await setup();
      const v = await posted();
      const a = await api.accounts.raiseNote(v.id, { type: 'DBN', date: '2026-12-22', amount: 112 });
      await api.accounts.raiseNote(v.id, { type: 'CRN', date: '2026-12-23', amount: 8 });
      let s = await api.accounts.notesOf(v.id);
      expect(s).toMatchObject({ amount: 1120, notesTotal: 120, net: 1000 });
      expect(s.notes.map((n) => n.no)).toEqual(['PLX/DBN/26-27/0001', 'PLX/CRN/26-27/0001']);

      await expect(api.accounts.cancelVoucher(v.id, 'x')).rejects.toMatchObject({ code: 'INVALID_TRANSITION', message: expect.stringMatching(/notes first/) });
      await api.accounts.cancelVoucher(a.id, 'Supplier withdrew it');
      s = await api.accounts.notesOf(v.id);
      expect(s).toMatchObject({ notesTotal: 8, net: 1112 });
      expect(s.notes).toHaveLength(2);
    });

    it('TC-MP05-11 a note splits odd amounts to the paisa and stays balanced', async () => {
      const { partyAcc, posted } = await setup();
      const v = await posted();
      await api.accounts.raiseNote(v.id, { type: 'DBN', date: '2026-12-22', amount: 33.33 });
      const s = await stmt(partyAcc);
      expect(s.rows[1].debit).toBe(33.33);
      const sides = await Promise.all(['CGST_IN', 'SGST_IN'].map((c) => stmt(std(c as 'CGST_IN'))));
      const hotel = (await api.accounts.list({ head: 'EXPENSES' })).find((x) => x.name.startsWith('Hotel'))!;
      const credits = [...sides, await stmt(hotel.id)].reduce((t, x) => t + x.rows[1].credit, 0);
      expect(Math.round(credits * 100)).toBe(3333);
    });
  });

  describe('attachments', () => {
    it('TC-MP05-12 attaching a scanned bill records file name, size and uploader; it can be removed only while Open', async () => {
      const { draft, posted } = await setup();
      const v = await posted();
      await expect(api.accounts.addAttachment(v.id, { fileName: ' ', size: 10 })).rejects.toMatchObject({ code: 'VALIDATION' });
      const att = await api.accounts.addAttachment(v.id, { fileName: 'HV-101 bill.pdf', size: 245_760 });
      expect(att).toMatchObject({ fileName: 'HV-101 bill.pdf', size: 245_760, uploadedBy: 'AC', uploadedAt: '2026-12-23T04:30:00.000Z' });
      expect((await api.accounts.voucher(v.id)).attachments).toEqual([att]);
      await expect(api.accounts.removeAttachment(v.id, att.id)).rejects.toMatchObject({ code: 'INVALID_TRANSITION' });

      const open = await api.accounts.saveExpense(draft({ billNo: 'HV/500' }));
      const a2 = await api.accounts.addAttachment(open.id, { fileName: 'scan.jpg', size: 1000 });
      await api.accounts.removeAttachment(open.id, a2.id);
      expect((await api.accounts.voucher(open.id)).attachments ?? []).toEqual([]);
    });
  });

  describe('copy from', () => {
    it('TC-MP05-13 Copy From lists the party\'s earlier vouchers, not other parties\' or cancelled ones', async () => {
      const { party, draft, posted } = await setup();
      const other = await vendor('Lake Side Inn', '05ABCDE1234F2Z4');
      const a = await posted();
      const b = await api.accounts.saveExpense(draft({ billNo: 'HV/102', date: '2026-12-21' }));
      const c = await posted({ billNo: 'HV/103' });
      await api.accounts.cancelVoucher(c.id, 'Wrong');
      await api.accounts.saveExpense(draft({ billNo: 'LS/1', partyId: other.id }));
      const list = await api.accounts.copyCandidates(party.id);
      expect(list.map((v) => v.id)).toEqual([b.id, a.id]);
    });

    it('TC-MP05-14 copying takes lines and accounts (and any other expense details) but not Doc No, Bill No or dates; saved, it is a new Open voucher', async () => {
      const { hotel, party, partyAcc, posted } = await setup();
      const src = await posted({ narration: 'Monthly lodging', shipFromPartyId: undefined, lines: [line(), line({ item: 'Laundry', rate: 50, billQty: 4, gstRate: 18 })] });
      const t = await api.accounts.copyFrom(src.id);
      expect(t).toMatchObject({ partyId: party.id, debitAccountId: hotel.id, creditAccountId: partyAcc, inputType: 'GST_INPUT', narration: 'Monthly lodging' });
      expect(t.lines).toEqual([line(), line({ item: 'Laundry', rate: 50, billQty: 4, gstRate: 18 })]);
      for (const k of ['no', 'date', 'billNo', 'billDate', 'id', 'status']) expect(t).not.toHaveProperty(k);

      const copy = await api.accounts.saveExpense({ ...t, date: '2026-12-23', billNo: 'HV/201', billDate: '2026-12-22' });
      expect(copy).toMatchObject({ status: 'OPEN', expense: { billNo: 'HV/201', debitAccountId: hotel.id } });
      expect(copy.no).toBeUndefined();
      expect(copy.id).not.toBe(src.id);
      expect(copy.expense!.totals).toEqual(src.expense!.totals);
    });

    it('TC-MP05-14b copying also carries the cost allocation (ticket 04) and the employee fields (ticket 03)', async () => {
      const { posted } = await setup();
      const [a, b] = (await api.accounts.costCentres()).slice(0, 2);
      const costAllocation = { mode: 'PCT' as const, lines: [{ costCentreId: a.id, value: 60 }, { costCentreId: b.id, value: 40 }] };
      const src = await posted({ costAllocation, expsOfEmp: 'R. Negi' });
      const t = await api.accounts.copyFrom(src.id);
      expect(t.costAllocation).toEqual(costAllocation);
      expect(t.expsOfEmp).toBe('R. Negi');
      const copy = await api.accounts.saveExpense({ ...t, date: '2026-12-23', billNo: 'HV/202', billDate: '2026-12-22' });
      expect(copy.costAllocation).toEqual(src.costAllocation);
    });
  });

  describe('delete', () => {
    it('TC-MP05-06 an Open voucher can be deleted; a Posted one can only be cancelled', async () => {
      const { draft, posted } = await setup();
      const open = await api.accounts.saveExpense(draft({ billNo: 'HV/300' }));
      await api.accounts.deleteVoucher(open.id);
      await expect(api.accounts.voucher(open.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
      const v = await posted();
      await expect(api.accounts.deleteVoucher(v.id)).rejects.toMatchObject({ code: 'INVALID_TRANSITION', message: expect.stringMatching(/can only be cancelled/) });
      expect((await api.accounts.voucher(v.id)).status).toBe('POSTED');
    });
  });
});

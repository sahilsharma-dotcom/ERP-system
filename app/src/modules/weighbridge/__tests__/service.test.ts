import { api } from '@/api';
import { loadFreshStart } from '@/data/fixtures';
import { asRole, freezeTime, loadFixture } from '@/test/helpers';

describe('api.weighbridge', () => {
  beforeEach(() => asRole('WB'));

  it('TC-MP11-01 starting a weighment numbers the slip WS per plant and FY and lists it as Open', async () => {
    const slip = await api.weighbridge.start({ vehicleNo: 'uk06 ab 1234', purpose: 'SCRAP_INWARD', firstWeight: 18450 });
    expect(slip.slipNo).toBe('PLX/WBS/26-27/0001');
    const rows = await api.weighbridge.register();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ slipNo: 'PLX/WBS/26-27/0001', vehicleNo: 'UK06AB1234', purpose: 'SCRAP_INWARD', status: 'OPEN', firstWeight: 18450 });
    expect(rows[0].net).toBeUndefined();
  });

  it('TC-MP11-02 inward truck: first weight is gross, second is tare', async () => {
    const { id } = await api.weighbridge.start({ vehicleNo: 'UK06AB1234', purpose: 'SCRAP_INWARD', firstWeight: 18450 });
    const done = await api.weighbridge.recordSecond(id, 6200);
    expect(done).toMatchObject({ gross: 18450, tare: 6200, net: 12250, status: 'COMPLETE' });
  });

  it('TC-MP11-03 outward truck: first weight is tare, second is gross', async () => {
    const { id } = await api.weighbridge.start({ vehicleNo: 'UK06AB1234', purpose: 'SALES_DISPATCH', firstWeight: 7100 });
    vi.setSystemTime(new Date('2026-12-23T10:40:00+05:30'));
    const done = await api.weighbridge.recordSecond(id, 21350);
    expect(done).toMatchObject({ gross: 21350, tare: 7100, net: 14250, status: 'COMPLETE' });
    expect(done.tareAt).toBe(new Date('2026-12-23T10:00:00+05:30').toISOString());
    expect(done.grossAt).toBe(new Date('2026-12-23T10:40:00+05:30').toISOString());
  });

  it('TC-MP11-04 weights outside 1,000–60,000 kg are refused with the existing message', async () => {
    await expect(api.weighbridge.start({ vehicleNo: 'UK06AB1234', purpose: 'RM_INWARD', firstWeight: 999 }))
      .rejects.toMatchObject({ code: 'VALIDATION', message: 'First weight must be between 1,000 and 60,000 kg' });
    const { id } = await api.weighbridge.start({ vehicleNo: 'UK06AB1234', purpose: 'RM_INWARD', firstWeight: 15000 });
    await expect(api.weighbridge.recordSecond(id, 60001))
      .rejects.toMatchObject({ code: 'VALIDATION', message: 'Second weight must be between 1,000 and 60,000 kg' });
    await expect(api.weighbridge.recordSecond(id, 15000)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await api.weighbridge.register())[0].status).toBe('OPEN');
  });

  it('TC-MP11-05 a completed slip cannot be weighed again', async () => {
    const { id } = await api.weighbridge.start({ vehicleNo: 'UK06AB1234', purpose: 'SCRAP_INWARD', firstWeight: 18450 });
    await api.weighbridge.recordSecond(id, 6200);
    await expect(api.weighbridge.recordSecond(id, 6300)).rejects.toMatchObject({ code: 'INVALID_TRANSITION' });
  });

  it('TC-MP11-06 an Empty/Other slip records a fee and a free-text party; other purposes refuse a fee', async () => {
    const s = await api.weighbridge.start({ vehicleNo: 'UP25T5678', purpose: 'OTHER', firstWeight: 12000, partyName: 'Kisan Agro', fee: 150 });
    expect((await api.weighbridge.register())[0]).toMatchObject({ purpose: 'OTHER', fee: 150, partyName: 'Kisan Agro' });
    await api.weighbridge.setFee(s.id, 200);
    expect((await api.weighbridge.register())[0].fee).toBe(200);
    await expect(api.weighbridge.start({ vehicleNo: 'UK06AB1234', purpose: 'SCRAP_INWARD', firstWeight: 18000, fee: 100 }))
      .rejects.toMatchObject({ code: 'VALIDATION', message: 'A fee applies only to an Empty/Other weighment' });
    await expect(api.weighbridge.setFee(s.id, -1)).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('TC-MP11-07 a master party shows by name and town', async () => {
    loadFixture('procurement', { role: 'WB' });
    const dealer = (await api.parties.list({ type: 'supplier' }))[0];
    await api.weighbridge.start({ vehicleNo: 'UK06AB1234', purpose: 'SCRAP_INWARD', firstWeight: 18000, partyId: dealer.id });
    expect((await api.weighbridge.register())[0].partyName).toBe(`${dealer.name}, ${dealer.town}`);
    await expect(api.weighbridge.start({ vehicleNo: 'UK06AB9999', purpose: 'SCRAP_INWARD', firstWeight: 18000, partyId: 'nope' }))
      .rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('TC-MP11-08 numbering is per plant and restarts each financial year', async () => {
    await api.weighbridge.start({ vehicleNo: 'UK06AB1234', purpose: 'RM_INWARD', firstWeight: 15000 });
    asRole('WB', 'PLM');
    expect((await api.weighbridge.start({ vehicleNo: 'UK06AB1234', purpose: 'RM_INWARD', firstWeight: 15000 })).slipNo).toBe('PLM/WBS/26-27/0001');
    expect(await api.weighbridge.register()).toHaveLength(1);
    freezeTime('2027-04-01T09:00:00+05:30');
    expect((await api.weighbridge.start({ vehicleNo: 'UK06AB5555', purpose: 'RM_INWARD', firstWeight: 15000 })).slipNo).toBe('PLM/WBS/27-28/0001');
  });

  it('TC-MP11-09 the register shows one day; open slips from earlier days carry into today', async () => {
    freezeTime('2026-12-22T15:00:00+05:30');
    const old = await api.weighbridge.start({ vehicleNo: 'UK06AB1111', purpose: 'RM_INWARD', firstWeight: 15000 });
    const done = await api.weighbridge.start({ vehicleNo: 'UK06AB2222', purpose: 'RM_INWARD', firstWeight: 15000 });
    await api.weighbridge.recordSecond(done.id, 6000);
    freezeTime('2026-12-23T10:00:00+05:30');
    await api.weighbridge.start({ vehicleNo: 'UK06AB3333', purpose: 'RM_INWARD', firstWeight: 15000 });
    expect((await api.weighbridge.register()).map((r) => r.vehicleNo)).toEqual(['UK06AB3333', 'UK06AB1111']);
    expect((await api.weighbridge.register({ date: '2026-12-22' })).map((r) => r.vehicleNo).sort()).toEqual(['UK06AB1111', 'UK06AB2222']);
    expect((await api.weighbridge.register({ status: 'OPEN' })).map((r) => r.id)).toContain(old.id);
  });

  it('TC-MP11-10 a vehicle with an open slip cannot start another', async () => {
    await api.weighbridge.start({ vehicleNo: 'UK06AB1234', purpose: 'RM_INWARD', firstWeight: 15000 });
    await expect(api.weighbridge.start({ vehicleNo: 'UK06AB1234', purpose: 'OTHER', firstWeight: 15000 }))
      .rejects.toMatchObject({ code: 'VALIDATION', message: 'UK06AB1234 already has an open weigh slip PLX/WBS/26-27/0001' });
  });

  it('TC-MP11-11 only the Weighbridge Operator and Plant Head can weigh', async () => {
    asRole('SD');
    await expect(api.weighbridge.start({ vehicleNo: 'UK06AB1234', purpose: 'RM_INWARD', firstWeight: 15000 })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    asRole('PH');
    await expect(api.weighbridge.start({ vehicleNo: 'UK06AB1234', purpose: 'RM_INWARD', firstWeight: 15000 })).resolves.toBeTruthy();
  });

  it('TC-MP11-12 the slip view carries what the printed slip needs', async () => {
    const { id } = await api.weighbridge.start({ vehicleNo: 'UK06AB1234', purpose: 'SCRAP_SALE', firstWeight: 7000, partyName: 'Hari Om Plastics' });
    asRole('PH');
    await api.weighbridge.recordSecond(id, 19000);
    expect(await api.weighbridge.slip(id)).toMatchObject({
      slipNo: 'PLX/WBS/26-27/0001', vehicleNo: 'UK06AB1234', partyName: 'Hari Om Plastics', purposeLabel: 'Scrap sale',
      gross: 19000, tare: 7000, net: 12000, operatorName: 'Rajesh Agarwal',
    });
    await expect(api.weighbridge.slip('ws_404')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('TC-MP11-13 Fresh start clears weigh slips and numbering restarts at 0001', async () => {
    await api.weighbridge.start({ vehicleNo: 'UK06AB1234', purpose: 'RM_INWARD', firstWeight: 15000 });
    loadFreshStart();
    asRole('WB');
    expect(await api.weighbridge.register({ status: 'ALL' })).toEqual([]);
    expect((await api.weighbridge.start({ vehicleNo: 'UK06AB1234', purpose: 'RM_INWARD', firstWeight: 15000 })).slipNo).toBe('PLX/WBS/26-27/0001');
  });
});

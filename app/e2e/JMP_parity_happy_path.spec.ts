import { expect, test } from '@playwright/test';
import { m2Dispatch, m2GateOut, m2Invoice, m2SalesOrder, startJourney } from './J_steps';
import {
  booksOf, dispatchOfSo, mpApproveExpense, mpBookHotelExpense, mpReleaseHold, mpSeeHold, mpStatementAndGstInput, mpWeighShort,
} from './JMP_steps';

// J-MP · Maharishi parity happy path (ticket 23): accounts and weighbridge working together on Demo data.
test('J-MP hotel expense over threshold → PH approves → statement + GST input; short dispatch → weight hold → release → gate OUT; books balance', async ({ page }) => {
  test.setTimeout(240_000);
  await startJourney(page);
  const deId = await test.step('TC-MP23-10 AC: hotel bill ₹33,600 → Waiting for Plant Head approval', () => mpBookHotelExpense(page));
  const deNo = await test.step('TC-MP23-11 PH: approve from the inbox → posted DE', () => mpApproveExpense(page, deId));
  await test.step('TC-MP23-12 AC: on the party statement and the GST input register', () => mpStatementAndGstInput(page, deNo));
  const soNo = await test.step('TC-MP23-13 SD: SO, dispatch 5,000 kg and invoice', async () => {
    const so = await m2SalesOrder(page);
    await m2Dispatch(page, so);
    await m2Invoice(page);
    return so;
  });
  const d = await dispatchOfSo(page, soNo);
  await test.step('TC-MP23-14 WB: weigh the truck 100 kg short and link it to the Dispatch', () => mpWeighShort(page, d));
  await test.step('TC-MP23-15 SD/GS: the Dispatch is on weight hold; the gate cannot mark it OUT', () => mpSeeHold(page, d));
  await test.step('TC-MP23-16 PH: release the hold with a reason', () => mpReleaseHold(page, d));
  await test.step('TC-MP23-17 GS: mark the Gate pass OUT', () => m2GateOut(page, soNo));
  await test.step('TC-MP23-18 debits equal credits for PLX and PLM after the journey', async () => {
    for (const plant of ['PLX', 'PLM'] as const) {
      const b = await booksOf(page, plant);
      expect(b.n, plant).toBeGreaterThan(0);
      expect(b.dr, plant).toBe(b.cr);
    }
  });
});

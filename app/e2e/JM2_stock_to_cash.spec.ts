import { expect, test } from '@playwright/test';
import { m2DiscountApproval, m2Dispatch, m2GateOut, m2Invoice, m2SalesOrder, soStatus, startJourney } from './J_steps';

// J-M2 · Stock to Cash (gate for Milestone M2).
test('J-M2 SO → FIFO dispatch → GST invoice → gate OUT; a discounted SO needs the Plant Head', async ({ page }) => {
  test.setTimeout(120_000);
  await startJourney(page);
  const soNo = await test.step('1 SD: SO for C-02, rPSF Solid Black 5,000 kg at list → CONFIRMED', async () => {
    const so = await m2SalesOrder(page);
    expect(await soStatus(page, so)).toBe('CONFIRMED');
    return so;
  });
  await test.step('2 SD: dispatch, FIFO pick, vehicle, weighment → GPO, FG −5,000', () => m2Dispatch(page, soNo));
  await test.step('3 SD: invoice → IGST, amount in words, "Demo — not filed"', () => m2Invoice(page));
  await test.step('4 GS: mark OUT with seal no. → Exited today, SO INVOICED', () => m2GateOut(page, soNo));
  await test.step('5 SD: SO at 5 % below list → PENDING_APPROVAL → PH approves → CONFIRMED', () => m2DiscountApproval(page));
});

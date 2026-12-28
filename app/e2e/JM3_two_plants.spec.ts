import { test } from '@playwright/test';
import { m3ApproveAndOut, m3LogPro, m3OpenPro, m3ScrapSale, m3SwitchToPlm, startJourney } from './J_steps';

// J-M3 · Two Plants (gate for Milestone M3).
test('J-M3 Laminators PRO to completion; a scrap sale needs approval before the gate lets it out', async ({ page }) => {
  test.setTimeout(150_000);
  await startJourney(page);
  await test.step('1 PH switches to PLM: the PLM dashboard stages', () => m3SwitchToPlm(page));
  const pro = await test.step('2 PH opens the seeded printed cement bag PRO: progress bar, fabric check', () => m3OpenPro(page));
  await test.step('3 SS logs Printing, Stitching and Baling against the PRO → COMPLETED, SO READY', () => m3LogPro(page, pro));
  const sale = await test.step('4 SK (PLX) sells labels/caps → gate pass Pending Approval, gate OUT disabled', () => m3ScrapSale(page));
  await test.step('5 PH approves, GS marks OUT → the Scrap Yard decreases', () => m3ApproveAndOut(page, sale));
});

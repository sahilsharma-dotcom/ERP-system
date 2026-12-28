/** Cross-module hooks for order fulfilment (registered once from register.tsx). */
import { on } from '@/lib/events';
import { onScrapPassOut } from './scrapSale.service';

let done = false;

export function registerFulfilmentEvents(): void {
  if (done) return;
  done = true;
  // S-76 AC3: stock leaves the Scrap Yard only when the gate marks the scrap truck OUT.
  on('gate.out', ({ gatePassId }) => onScrapPassOut(gatePassId));
}

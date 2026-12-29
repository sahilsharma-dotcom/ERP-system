import { transact } from '@/store/db';
import type { PlantCode } from '@/types';

/**
 * Switch off the daily morning summary (ticket 21) for tests of other rules: it fires on every sweep
 * after 8:00 and would add itself to their exact log/outbox counts.
 */
export function quietMorningSummary(plants: PlantCode[] = ['PLX', 'PLM']): void {
  transact((db) => {
    for (const p of plants) {
      const s = db.settings[p];
      if (!s) continue;
      s.automations = { ...s.automations, enabled: { ...s.automations?.enabled, 'tasks.morningSummary': false } };
    }
  });
}

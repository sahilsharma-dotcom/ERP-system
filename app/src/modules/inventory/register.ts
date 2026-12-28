// Owned by the inventory lane: routes, nav and seed for S-40..S-44. Auto-loaded by src/app/bootstrap.ts.
import { ArrowLeftRight, BookOpenText, Boxes, PackageMinus, TriangleAlert } from 'lucide-react';
import { registerRoute } from '@/app/routes.registry';
import { registerNav } from '@/app/nav.registry';
import { registerSeed } from '@/data/seed.registry';
import { getSession } from '@/store/session';
import { StockByZonePage } from './pages/StockByZonePage';
import { StockLedgerPage } from './pages/StockLedgerPage';
import { ZoneTransferPage } from './pages/ZoneTransferPage';
import { LowStockPage } from './pages/LowStockPage';
import { MaterialIssuePage } from './pages/MaterialIssuePage';
import { lowStock } from './service';
import { buildInventorySeed } from './seed';

registerRoute({ id: 'inventory.stock', path: '/inventory', element: StockByZonePage, roles: ['SK', 'PH', 'PO'], title: 'Stock by zone' });
registerRoute({ id: 'inventory.ledger', path: '/inventory/ledger', element: StockLedgerPage, roles: ['SK', 'PH'], title: 'Stock ledger' });
registerRoute({ id: 'inventory.ledger.item', path: '/inventory/ledger/:itemId', element: StockLedgerPage, roles: ['SK', 'PH'], title: 'Stock ledger' });
registerRoute({ id: 'inventory.transfers', path: '/inventory/transfers', element: ZoneTransferPage, roles: ['SK', 'PH'], title: 'Zone transfer' });
registerRoute({ id: 'inventory.transfers.detail', path: '/inventory/transfers/:id', element: ZoneTransferPage, roles: ['SK', 'PH'], title: 'Zone transfer' });
registerRoute({ id: 'inventory.lowStock', path: '/inventory/low-stock', element: LowStockPage, roles: ['SK', 'PH', 'PO'], title: 'Low-stock alerts' });
registerRoute({ id: 'inventory.issues', path: '/inventory/issues', element: MaterialIssuePage, roles: ['SK', 'PH'], title: 'Material issue' });
registerRoute({ id: 'inventory.issues.detail', path: '/inventory/issues/:id', element: MaterialIssuePage, roles: ['SK', 'PH'], title: 'Material issue' });

registerNav({ id: 'inventory.stock', path: '/inventory', label: 'Stock by zone', group: 'inventory', icon: Boxes, order: 10, mobile: true });
registerNav({ id: 'inventory.ledger', path: '/inventory/ledger', label: 'Stock ledger', group: 'inventory', icon: BookOpenText, order: 20 });
registerNav({ id: 'inventory.transfers', path: '/inventory/transfers', label: 'Zone transfer', group: 'inventory', icon: ArrowLeftRight, order: 30 });
registerNav({
  id: 'inventory.lowStock', path: '/inventory/low-stock', label: 'Low-stock alerts', group: 'inventory', icon: TriangleAlert, order: 40,
  badge: () => {
    if (!getSession()) return 0;
    try {
      return lowStock().filter((r) => r.band === 'RED').length;
    } catch {
      return 0;
    }
  },
});
registerNav({ id: 'inventory.issues', path: '/inventory/issues', label: 'Material issue', group: 'inventory', icon: PackageMinus, order: 50 });

registerSeed({ id: 'inventory.stores-opening', fixture: 'production', order: 15, build: buildInventorySeed });

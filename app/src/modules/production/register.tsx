// Production lane: routes + nav (S-20 … S-25). Seeds live in register.seed.ts.
import { Boxes, ClipboardList, Factory, LayoutGrid, SquarePen } from 'lucide-react';
import { registerRoute } from '@/app/routes.registry';
import { registerNav } from '@/app/nav.registry';
import { MachinesPage } from './pages/MachinesPage';
import { ShiftLogFormPage } from './pages/ShiftLogFormPage';
import { ShiftLogsPage } from './pages/ShiftLogsPage';
import { ShiftLogDetailPage } from './pages/ShiftLogDetailPage';
import { LotsPage } from './pages/LotsPage';
import { LotDetailPage } from './pages/LotDetailPage';
import { LineBoardPage } from './pages/LineBoardPage';

const LOT_ROLES = ['PH', 'QC', 'SK', 'SS', 'SD'] as const;

registerRoute({ id: 'production.logShift', path: '/production/log-shift', element: ShiftLogFormPage, roles: ['SS', 'PH'], title: 'Log a shift' });
registerRoute({ id: 'production.shiftLogs', path: '/production/shift-logs', element: ShiftLogsPage, roles: ['PH', 'SS', 'QC'], title: 'Shift logs' });
registerRoute({ id: 'production.shiftLogEdit', path: '/production/shift-logs/:id/edit', element: ShiftLogFormPage, roles: ['SS', 'PH'], title: 'Edit shift log' });
registerRoute({ id: 'production.shiftLog', path: '/production/shift-logs/:id', element: ShiftLogDetailPage, roles: ['PH', 'SS', 'QC', 'SK'], title: 'Shift log' });
registerRoute({ id: 'production.board', path: '/production/board', element: LineBoardPage, roles: ['PH', 'SS'], title: 'Line status board' });
registerRoute({ id: 'production.lots', path: '/production/lots', element: LotsPage, roles: [...LOT_ROLES], title: 'Lots' });
registerRoute({ id: 'production.lot', path: '/production/lots/:id', element: LotDetailPage, roles: [...LOT_ROLES], title: 'Lot' });
registerRoute({ id: 'production.machines', path: '/production/machines', element: MachinesPage, roles: ['PH', 'SS'], title: 'Lines & machines' });

registerNav({ id: 'production.logShift', path: '/production/log-shift', label: 'Log a shift', group: 'production', icon: SquarePen, order: 10, mobile: true });
registerNav({ id: 'production.board', path: '/production/board', label: 'Line board', group: 'production', icon: LayoutGrid, order: 20 });
registerNav({ id: 'production.shiftLogs', path: '/production/shift-logs', label: 'Shift logs', group: 'production', icon: ClipboardList, order: 30, mobile: true });
registerNav({ id: 'production.lots', path: '/production/lots', label: 'Lots', group: 'production', icon: Boxes, order: 40 });
registerNav({ id: 'production.machines', path: '/production/machines', label: 'Lines & machines', group: 'production', icon: Factory, order: 50 });

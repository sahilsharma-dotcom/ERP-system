// Search lane (S-B3): the Ctrl/Cmd+K command palette goes into the top bar's search slot.
import { registerShellSlot } from '@/app/shell.registry';
import { SearchLauncher } from './CommandPalette';

registerShellSlot({ id: 'search.palette', slot: 'topbar-search', component: SearchLauncher });

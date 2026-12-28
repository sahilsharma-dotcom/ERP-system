import type { ComponentType } from 'react';
import { createRegistry } from '@/lib/registry';

/**
 * Extension slots in the app shell, so later stories can add chrome without editing layouts:
 * - 'topbar-search'  replaces the search button in the top bar (S-B3 command palette)
 * - 'floating'       floating UI over every page (S-B2 demo guide)
 */
export interface ShellSlot { id: string; slot: 'topbar-search' | 'floating'; component: ComponentType }

const reg = createRegistry<ShellSlot>('shell slot');
export const registerShellSlot = (s: ShellSlot) => reg.register(s);
export const listShellSlots = (slot: ShellSlot['slot']) => reg.list().filter((s) => s.slot === slot);
